// Public Cloudflare Turnstile site key for the "missionsanitation.net forms"
// widget (Managed mode). Site keys are public by design; the matching secret is
// stored only as the Worker secret TURNSTILE_SECRET_KEY.
// NEXT_PUBLIC_TURNSTILE_SITE_KEY overrides this at build time when set.
export const TURNSTILE_SITE_KEY =
  process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "0x4AAAAAAG6QdqfsFHapLGtf"
