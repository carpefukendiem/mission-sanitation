# Lead capture pipeline

Website forms on missionsanitation.net POST JSON to `/api/lead`. That route validates the payload, posts a **flat** JSON object to the GoHighLevel inbound webhook, and optionally emails a backup copy via Resend.

Chat-widget SMS is handled inside GHL, not this repo.

## Flow

```
LeadForm (every page)  →  POST /api/lead  →  GHL inbound webhook
                                      ↳  Resend email (if RESEND_API_KEY is set)
```

`/api/contact` is a thin alias of the same handler so older callers are not silently discarded.

Success is returned **only** after GHL responds 2xx. The thank-you page is shown only on HTTP 200. A filled honeypot field (`website`) is dropped with 200 and is never forwarded.

## Payload sent to GHL

Flat top-level keys:

`full_name`, `email`, `phone`, `company`, `service_type`, `service_area`, `delivery_address`, `rental_duration`, `message`, `source`, `page_url`

`phone` is normalized to E.164 (`+1XXXXXXXXXX`). `service_type` is a comma-joined string.

## Environment variables

Set these in **Vercel → Settings → Environment Variables → Production** (and Preview if you test deploys). A Production-only variable is not available to Preview deployments.

| Variable | Required | Where |
| --- | --- | --- |
| `GHL_WEBHOOK_URL` | Yes (production) | Vercel Production. Inbound webhook URL from the GHL workflow trigger. |
| `RESEND_API_KEY` | No | Vercel. If set, a backup email is sent. |
| `LEAD_NOTIFY_EMAIL` | No | Defaults to `info@missionsanitation.net`. |

Copy the inbound webhook URL from GHL: **Automation → Workflows → [your inbound-webhook workflow] → trigger → copy URL**. Paste that exact URL into `GHL_WEBHOOK_URL`. Do not point this variable at the LeadConnector REST API.

Local development: put the same keys in `.env.local` (not committed).

## Test

With `npm run dev` running:

```bash
curl -X POST http://localhost:3000/api/lead \
  -H "Content-Type: application/json" \
  -d '{"full_name":"Test Lead","email":"test@example.com","phone":"8055551234","service_type":"Event Portable Restrooms","service_area":"Solvang","source":"curl test"}'
```

Production:

```bash
curl -X POST https://www.missionsanitation.net/api/lead \
  -H "Content-Type: application/json" \
  -d '{"full_name":"Test Lead","email":"test@example.com","phone":"8055551234","service_type":"Event Portable Restrooms","service_area":"Solvang","source":"curl test"}'
```

A 200 response means GHL accepted the lead. A 502 includes `ghl_status` and `ghl_body` from the webhook.

## Manual checklist

1. **Vercel:** `GHL_WEBHOOK_URL` is set for **Production**, not only Preview. Redeploy after adding it.
2. **GHL:** The inbound-webhook workflow is **Published**.
3. **GHL:** Confirm the chat widget ID `69b34f540ec30059b2c5f9e1` belongs to this sub-account (`data-resources-url` is `https://widgets.leadconnectorhq.com/chat-widget/loader.js`).
4. **Resend (optional):** Verify `missionsanitation.net` as a sending domain if you enable `RESEND_API_KEY`.
