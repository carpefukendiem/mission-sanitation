"use client"

import { useState, useRef } from "react"
import { useRouter } from "next/navigation"
import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { SITE } from "@/lib/constants"
import { TURNSTILE_SITE_KEY } from "@/lib/turnstile-site-key"
import { trackEvent } from "@/components/shared/AnalyticsEvents"
import { ArrowRight, Loader2 } from "lucide-react"


const SUBMIT_ERROR = `We could not submit your request. Please call ${SITE.phone} or try again.`

interface LeadFormProps {
  source: string
  showMessage?: boolean
  showServiceType?: boolean
  showRentalType?: boolean
  showServiceArea?: boolean
  showEventDate?: boolean
  showQuantity?: boolean
  buttonText?: string
  className?: string
}

export function LeadForm({
  source,
  showMessage = true,
  showServiceType = true,
  showRentalType = true,
  showServiceArea = true,
  showEventDate = true,
  showQuantity = true,
  buttonText = "Request a Quote",
  className = "",
}: LeadFormProps) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [turnstileToken, setTurnstileToken] = useState("")
  const turnstileRef = useRef<TurnstileInstance>(null)

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setLoading(true)
    setError(null)

    const formData = new FormData(e.currentTarget)
    const serviceTypes = formData.getAll("service_type").map(String).filter(Boolean)
    const extras: string[] = []
    const rentalType = String(formData.get("rentalType") || "").trim()
    const eventDate = String(formData.get("eventDate") || "").trim()
    const quantityNeeded = String(formData.get("quantityNeeded") || "").trim()
    if (rentalType) extras.push(`Rental type: ${rentalType}`)
    if (eventDate) extras.push(`Event / delivery date: ${eventDate}`)
    if (quantityNeeded) extras.push(`Quantity needed: ${quantityNeeded}`)

    const details = String(formData.get("message") || "").trim()
    const payload = {
      full_name: String(formData.get("full_name") || ""),
      email: String(formData.get("email") || ""),
      phone: String(formData.get("phone") || ""),
      company: String(formData.get("company") || ""),
      service_type: serviceTypes.join(", "),
      service_area: String(formData.get("service_area") || ""),
      delivery_address: String(formData.get("delivery_address") || ""),
      rental_duration: String(formData.get("rental_duration") || ""),
      message: [details, extras.join("\n")].filter(Boolean).join("\n\n"),
      source,
      page_url: window.location.href,
      website: String(formData.get("website") || ""),
      turnstileToken,
      "cf-turnstile-response": turnstileToken,
    }

    try {
      const res = await fetch("/api/lead", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (!res.ok) {
        let detail = ""
        try {
          const data = await res.json()
          if (Array.isArray(data?.issues) && data.issues.length) detail = data.issues.join(" ")
        } catch {}
        setError(detail ? `${detail} ${SUBMIT_ERROR}` : SUBMIT_ERROR)
        setLoading(false)
        turnstileRef.current?.reset()
        setTurnstileToken("")
        return
      }
      // Fire the GA4 lead conversion once, on confirmed success only.
      // The /thank-you page does not fire generate_lead, so there is no double count.
      trackEvent("generate_lead", { event_category: "lead", form_name: source })
      router.push("/thank-you")
    } catch {
      setError(SUBMIT_ERROR)
      setLoading(false)
      turnstileRef.current?.reset()
      setTurnstileToken("")
    }
  }

  const selectClasses =
    "w-full h-12 px-3 border border-input rounded-md bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary"

  return (
    <form onSubmit={handleSubmit} className={`relative space-y-4 ${className}`}>
      <div className="absolute -left-[9999px] h-0 w-0 overflow-hidden" aria-hidden="true">
        <label htmlFor="website">Website</label>
        <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      <div>
        <label className="text-sm font-medium text-slate-700 mb-1 block">Your Name *</label>
        <Input name="full_name" placeholder="John Smith" className="h-12" required />
      </div>

      <div>
        <label className="text-sm font-medium text-slate-700 mb-1 block">Email Address *</label>
        <Input type="email" name="email" placeholder="john@example.com" className="h-12" required />
      </div>

      <div>
        <label className="text-sm font-medium text-slate-700 mb-1 block">Phone Number *</label>
        <Input type="tel" name="phone" placeholder="(805) 555-0123" className="h-12" required />
      </div>

      <div>
        <label className="text-sm font-medium text-slate-700 mb-1 block">Company / Organization</label>
        <Input name="company" placeholder="Event Planner, Contractor, Winery, School, etc." className="h-12" />
      </div>

      {showServiceType && (
        <div>
          <label className="text-sm font-medium text-slate-700 mb-2 block">Service Type * <span className="text-xs font-normal text-slate-500">(select all that apply)</span></label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {[
              { value: "Portable Restroom Rental", label: "Portable Restroom Rental" },
              { value: "Event Portable Restrooms", label: "Event Portable Restrooms" },
              { value: "Construction Portable Toilets", label: "Construction Portable Toilets" },
              { value: "ADA Portable Restrooms", label: "ADA Portable Restrooms" },
              { value: "Restrooms with Sinks", label: "Restrooms with Sinks" },
              { value: "Handwashing Stations", label: "Handwashing Stations" },
              { value: "Existing Customer Service", label: "Existing Customer Service" },
              { value: "Other", label: "Other" },
            ].map((opt) => (
              <label key={opt.value} className="flex items-center gap-2 px-3 py-2.5 border border-input rounded-md bg-white hover:bg-slate-50 cursor-pointer text-sm transition-colors has-[:checked]:border-[#247DA9] has-[:checked]:bg-[#247DA9]/5">
                <input type="checkbox" name="service_type" value={opt.value} className="accent-[#247DA9] w-4 h-4 shrink-0" />
                <span className="text-slate-700">{opt.label}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {showRentalType && (
        <div>
          <label htmlFor="rentalType" className="text-sm font-medium text-slate-700 mb-1 block">Rental Type</label>
          <select id="rentalType" name="rentalType" className={selectClasses} defaultValue="">
            <option value="">Select rental type</option>
            <option value="Standard Unit">Standard Unit</option>
            <option value="Deluxe Unit">Deluxe Unit</option>
            <option value="ADA Unit">ADA Unit</option>
            <option value="Unit With Sink">Unit With Sink</option>
            <option value="Handwash Station">Handwash Station</option>
            <option value="Not Sure Yet">Not Sure Yet</option>
          </select>
        </div>
      )}

      {showServiceArea && (
        <div>
          <label htmlFor="service_area" className="text-sm font-medium text-slate-700 mb-1 block">Service Area *</label>
          <select id="service_area" name="service_area" className={selectClasses} required defaultValue="">
            <option value="" disabled>Select your area</option>
            <option value="Santa Ynez Valley">Santa Ynez Valley</option>
            <option value="Solvang">Solvang</option>
            <option value="Santa Ynez">Santa Ynez</option>
            <option value="Buellton">Buellton</option>
            <option value="Los Olivos">Los Olivos</option>
            <option value="Other Santa Barbara County Area">Other Santa Barbara County Area</option>
          </select>
        </div>
      )}

      {showEventDate && (
        <div>
          <label className="text-sm font-medium text-slate-700 mb-1 block">Event / Delivery Date</label>
          <Input type="date" name="eventDate" className="h-12" />
        </div>
      )}

      <div>
        <label className="text-sm font-medium text-slate-700 mb-1 block">Delivery Address</label>
        <Input name="delivery_address" placeholder="Street address or venue/job site location" className="h-12" />
      </div>

      <div>
        <label htmlFor="rental_duration" className="text-sm font-medium text-slate-700 mb-1 block">Rental Duration</label>
        <select id="rental_duration" name="rental_duration" className={selectClasses} defaultValue="">
          <option value="">Select duration</option>
          <option value="1 Day">1 Day</option>
          <option value="Weekend">Weekend</option>
          <option value="1 Week">1 Week</option>
          <option value="2 Weeks">2 Weeks</option>
          <option value="1 Month+">1 Month+</option>
          <option value="Ongoing / Recurring">Ongoing / Recurring</option>
        </select>
      </div>

      {showQuantity && (
        <div>
          <label className="text-sm font-medium text-slate-700 mb-1 block">Estimated Quantity Needed</label>
          <Input name="quantityNeeded" placeholder="Example: 2 units" className="h-12" />
        </div>
      )}

      {showMessage && (
        <div>
          <label className="text-sm font-medium text-slate-700 mb-1 block">Project Details</label>
          <textarea
            name="message"
            placeholder="Tell us about your event, job site, guest count, location details, or anything else we should know..."
            className="w-full px-3 py-3 border border-input rounded-md bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary resize-none"
            rows={4}
          />
        </div>
      )}

      {TURNSTILE_SITE_KEY && (
        <Turnstile
          ref={turnstileRef}
          siteKey={TURNSTILE_SITE_KEY}
          onSuccess={setTurnstileToken}
          onExpire={() => setTurnstileToken("")}
          onError={() => setTurnstileToken("")}
          options={{ theme: "light" }}
        />
      )}

      {error && (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <Button type="submit" disabled={loading || (!!TURNSTILE_SITE_KEY && !turnstileToken)} className="w-full h-12 text-lg mt-2 cursor-pointer">
        {loading ? (
          <>
            <Loader2 className="w-5 h-5 mr-2 animate-spin" />
            Submitting...
          </>
        ) : (
          <>
            {buttonText}
            <ArrowRight className="w-5 h-5 ml-2" />
          </>
        )}
      </Button>

      <p className="text-xs text-slate-500 text-center">
        No spam, ever. Your information is only used to provide your quote or service response.
      </p>
    </form>
  )
}
