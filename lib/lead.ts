import { Resend } from "resend"
import { z } from "zod"

export type LeadResult = {
  status: number
  body: Record<string, unknown>
}

const MISSING_WEBHOOK_MSG =
  "Missing required environment variable GHL_WEBHOOK_URL. Set it in Vercel → Settings → Environment Variables for Production."

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

const leadSchema = z.object({
  full_name: z.string().trim().min(1, "Please enter your name."),
  email: z.string().trim().min(1, "Please enter your email.").refine(isValidEmail, "Please enter a valid email address."),
  phone: z.string().trim().min(1, "Please enter your phone number."),
  company: z.string().default(""),
  service_type: z.string().default(""),
  service_area: z.string().default(""),
  delivery_address: z.string().default(""),
  rental_duration: z.string().default(""),
  message: z.string().default(""),
  source: z.string().default("website"),
  page_url: z.string().default(""),
})

function asString(value: unknown): string {
  return typeof value === "string" ? value : value == null ? "" : String(value)
}

function asCommaString(value: unknown): string {
  if (Array.isArray(value)) return value.map(asString).map((s) => s.trim()).filter(Boolean).join(", ")
  return asString(value).trim()
}

/** Normalize a US phone number to E.164 (`+1XXXXXXXXXX`). */
export function toE164(raw: string): string | null {
  const digits = String(raw || "").replace(/\D/g, "")
  if (digits.length === 10) return `+1${digits}`
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`
  return null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function honeypotValue(raw: Record<string, unknown>): string {
  return asString(raw.website ?? raw._hp).trim()
}

function flattenLead(raw: Record<string, unknown>) {
  const extras: string[] = []
  const rentalType = asString(raw.rentalType || raw.rental_type).trim()
  const eventDate = asString(raw.eventDate || raw.event_date).trim()
  const quantityNeeded = asString(raw.quantityNeeded || raw.quantity_needed).trim()
  if (rentalType) extras.push(`Rental type: ${rentalType}`)
  if (eventDate) extras.push(`Event / delivery date: ${eventDate}`)
  if (quantityNeeded) extras.push(`Quantity needed: ${quantityNeeded}`)

  const details = asString(raw.message).trim()
  const message = [details, extras.join("\n")].filter(Boolean).join("\n\n")

  return {
    full_name: asString(raw.full_name ?? raw.name),
    email: asString(raw.email),
    phone: asString(raw.phone),
    company: asString(raw.company),
    service_type: asCommaString(raw.service_type ?? raw.serviceType),
    service_area: asString(raw.service_area ?? raw.serviceArea),
    delivery_address: asString(raw.delivery_address ?? raw.deliveryAddress),
    rental_duration: asString(raw.rental_duration ?? raw.rentalDuration),
    message,
    source: asString(raw.source) || "website",
    page_url: asString(raw.page_url),
  }
}

async function sendBackupEmail(payload: Record<string, string>): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY?.trim()
  if (!apiKey) return

  const to = process.env.LEAD_NOTIFY_EMAIL?.trim() || "info@missionsanitation.net"
  const resend = new Resend(apiKey)
  const lines = Object.entries(payload)
    .map(([key, value]) => `${key}: ${value || "—"}`)
    .join("\n")

  const { error } = await resend.emails.send({
    from: "Mission Sanitation Leads <info@missionsanitation.net>",
    to,
    subject: `New website lead: ${payload.full_name}`,
    text: `A new lead was submitted on missionsanitation.net.\n\n${lines}\n`,
  })

  if (error) {
    console.error("[lead] Resend backup email failed", error)
  }
}

const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify"

function turnstileToken(raw: Record<string, unknown>): string {
  return asString(raw.turnstileToken ?? raw["cf-turnstile-response"] ?? raw.turnstile_token).trim()
}

/** Verify a Cloudflare Turnstile token server-side. Fails closed. */
async function verifyTurnstile(token: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim()
  if (!secret) {
    console.error("[lead] TURNSTILE_SECRET_KEY is not set; rejecting submission")
    return false
  }
  if (!token) return false

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 10_000)
  try {
    const res = await fetch(TURNSTILE_VERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ secret, response: token }).toString(),
      signal: controller.signal,
    })
    const data = (await res.json().catch(() => null)) as { success?: boolean; "error-codes"?: string[] } | null
    if (!data?.success) {
      console.warn("[lead] Turnstile verification failed", data?.["error-codes"] ?? res.status)
      return false
    }
    return true
  } catch (err) {
    console.error("[lead] Turnstile verification error", err)
    return false
  } finally {
    clearTimeout(timeout)
  }
}

export async function handleLead(raw: unknown): Promise<LeadResult> {
  if (!isRecord(raw)) {
    return { status: 400, body: { error: "Invalid JSON body" } }
  }

  if (honeypotValue(raw)) {
    return { status: 200, body: { success: true } }
  }

  // Cloudflare Turnstile: reject missing or invalid tokens before anything is forwarded.
  if (!(await verifyTurnstile(turnstileToken(raw)))) {
    return {
      status: 400,
      body: {
        error: "Captcha verification failed",
        issues: ["Please complete the security check and try again."],
      },
    }
  }

  const parsed = leadSchema.safeParse(flattenLead(raw))
  if (!parsed.success) {
    return {
      status: 400,
      body: {
        error: "Invalid lead",
        issues: parsed.error.issues.map((issue) => issue.message),
      },
    }
  }

  // Normalize to E.164 when it's a US number; otherwise keep what the visitor typed.
  // Never drop a lead over phone formatting — GHL will store it as-is.
  const rawPhone = parsed.data.phone.trim()
  const digits = rawPhone.replace(/\D/g, "")
  if (digits.length < 7) {
    return { status: 400, body: { error: "Invalid lead", issues: ["Please enter a valid phone number."] } }
  }
  const phone = toE164(rawPhone) ?? rawPhone

  const webhookUrl = process.env.GHL_WEBHOOK_URL?.trim()
  if (!webhookUrl) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(MISSING_WEBHOOK_MSG)
    }
    return { status: 500, body: { error: MISSING_WEBHOOK_MSG } }
  }

  const payload = {
    full_name: parsed.data.full_name,
    email: parsed.data.email.toLowerCase(),
    phone,
    company: parsed.data.company.trim(),
    service_type: asCommaString(parsed.data.service_type),
    service_area: parsed.data.service_area.trim(),
    delivery_address: parsed.data.delivery_address.trim(),
    rental_duration: parsed.data.rental_duration.trim(),
    message: parsed.data.message.trim(),
    source: parsed.data.source.trim() || "website",
    page_url: parsed.data.page_url.trim(),
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 10_000)

  let ghlStatus = 0
  let ghlBody = ""

  try {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    })
    ghlStatus = res.status
    ghlBody = await res.text().catch(() => "")
  } catch (err) {
    const timedOut = err instanceof Error && err.name === "AbortError"
    ghlStatus = 0
    ghlBody = timedOut ? "timeout" : String(err)
  } finally {
    clearTimeout(timeout)
  }

  const ghlOk = ghlStatus >= 200 && ghlStatus < 300
  if (!ghlOk) {
    console.error("[GHL webhook failed]", ghlStatus || "network", ghlBody)
  }

  try {
    await sendBackupEmail(payload)
  } catch (err) {
    console.error("[lead] Resend backup email failed", err)
  }

  if (!ghlOk) {
    return {
      status: 502,
      body: {
        error: "Lead delivery failed",
        ghl_status: ghlStatus || null,
        ghl_body: ghlBody,
      },
    }
  }

  return {
    status: 200,
    body: {
      success: true,
      ghl_status: ghlStatus,
      ghl_body: ghlBody,
    },
  }
}
