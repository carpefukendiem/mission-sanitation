#!/usr/bin/env node
/**
 * Verify that a website lead landed in GoHighLevel with the right data.
 *
 *   node scripts/verify-ghl-lead.mjs --send            # submit a fresh test lead, then check it
 *   node scripts/verify-ghl-lead.mjs --email you@x.com # check an existing contact by email
 *
 * Reads GHL_API_KEY (Private Integration token, pit-...) and GHL_LOCATION_ID from .env.local.
 * Needs scopes: contacts.readonly, opportunities.readonly (Settings → Private Integrations).
 */
import { readFileSync } from "node:fs"
import { resolve } from "node:path"

// ---- load .env.local without dotenv ----
try {
  const env = readFileSync(resolve(process.cwd(), ".env.local"), "utf8")
  for (const line of env.split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"\n]*)"?\s*$/)
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2]
  }
} catch {}

const API_KEY = process.env.GHL_API_KEY?.trim()
const LOCATION_ID = process.env.GHL_LOCATION_ID?.trim()
const SITE = process.env.SITE_URL?.trim() || "https://www.missionsanitation.net"

if (!API_KEY || !LOCATION_ID) {
  console.error("Missing GHL_API_KEY or GHL_LOCATION_ID in .env.local")
  process.exit(1)
}

const args = process.argv.slice(2)
const SEND = args.includes("--send")
const emailArg = args[args.indexOf("--email") + 1]

const ghl = async (path) => {
  const res = await fetch(`https://services.leadconnectorhq.com${path}`, {
    headers: { Authorization: `Bearer ${API_KEY}`, Version: "2021-07-28", Accept: "application/json" },
  })
  const text = await res.text()
  let json
  try { json = JSON.parse(text) } catch { json = { raw: text } }
  if (!res.ok) throw new Error(`GHL ${res.status} ${path}\n${text.slice(0, 400)}`)
  return json
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// ---- 1. optionally send a test lead through the live site ----
const stamp = Date.now().toString().slice(-6)
const test = {
  full_name: `Verify Test ${stamp}`,
  email: `verify+${stamp}@example.com`,
  phone: "8055550199",
  company: "Verify Co",
  service_type: "Event Portable Restrooms, Handwashing Stations",
  service_area: "Solvang",
  delivery_address: "1234 Mission Dr, Solvang, CA 93463",
  rental_duration: "Weekend",
  message: "Verification run.\n\nRental type: Deluxe Unit\nEvent / delivery date: 2026-10-17\nQuantity needed: 3 units",
  source: "verify-script",
  page_url: `${SITE}/request-a-quote`,
}

let email = emailArg
if (SEND) {
  console.log(`→ POST ${SITE}/api/lead as ${test.email}`)
  const res = await fetch(`${SITE}/api/lead`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(test),
  })
  const body = await res.text()
  console.log(`  site responded ${res.status}: ${body.slice(0, 200)}`)
  if (!res.ok) process.exit(1)
  email = test.email
  console.log("  waiting 10s for the GHL workflow to run…")
  await sleep(10_000)
}

if (!email) {
  console.error("Pass --send or --email <address>")
  process.exit(1)
}

// ---- 2. find the contact ----
const search = await ghl(`/contacts/?locationId=${LOCATION_ID}&query=${encodeURIComponent(email)}&limit=5`)
const contact = (search.contacts || []).find((c) => (c.email || "").toLowerCase() === email.toLowerCase())
if (!contact) {
  console.log(`\n❌ No contact found in GHL with email ${email}`)
  console.log("   → Workflow did not run or Create/Update Contact is not mapping Email. Check Execution Logs.")
  process.exit(1)
}

const full = (await ghl(`/contacts/${contact.id}`)).contact || contact
const notes = (await ghl(`/contacts/${contact.id}/notes`)).notes || []
let opps = []
try {
  opps = (await ghl(`/opportunities/search?location_id=${LOCATION_ID}&contact_id=${contact.id}`)).opportunities || []
} catch (e) {
  console.log("  (could not read opportunities — add opportunities.readonly scope)", e.message.split("\n")[0])
}

// ---- 3. report ----
const expect = SEND ? test : null
const check = (label, ok, got) => console.log(`${ok ? "✅" : "❌"} ${label}${got !== undefined ? `  →  ${JSON.stringify(got)}` : ""}`)
const noteText = notes.map((n) => n.body || "").join("\n")

console.log(`\nContact ${full.id}`)
check("Name", !!(full.firstName || full.name), full.name || `${full.firstName || ""} ${full.lastName || ""}`.trim())
check("Phone", !!full.phone, full.phone)
check("Company", !!full.companyName, full.companyName)
check("Tag website-lead", (full.tags || []).includes("website-lead"), full.tags)
check("Note exists", notes.length > 0, notes.length)
check("Note has Service Area", /Service Area:\s*\S/.test(noteText))
check("Note has Delivery Address", /Delivery Address:\s*\S/.test(noteText))
check("Note has Rental Duration", /Rental Duration:\s*\S/.test(noteText))
check("Note not raw {{ }}", !/\{\{/.test(noteText))
check("Opportunity created", opps.length > 0, opps.map((o) => `${o.name} [${o.pipelineStageId ? "staged" : "no stage"}]`))
if (opps.length) check("Opportunity name has contact name", opps.some((o) => (o.name || "").includes(full.firstName || full.name || "")), opps[0].name)

if (expect) {
  console.log("\nExpected vs got:")
  check("full_name", (full.name || "").includes("Verify Test"), full.name)
  check("phone", full.phone === "+18055550199", full.phone)
  check("company", full.companyName === expect.company, full.companyName)
}

if (notes.length) {
  console.log("\n--- Note body ---")
  console.log(noteText)
}
console.log(`\nClean up: delete contact "${full.name || full.email}" in GHL when done.`)
