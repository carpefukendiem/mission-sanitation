"use client"

import { useEffect } from "react"

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void
  }
}

/** Send a GA4 event through the direct gtag tag loaded in the root layout. */
export function trackEvent(name: string, params: Record<string, unknown> = {}) {
  if (typeof window === "undefined") return
  if (typeof window.gtag === "function") {
    window.gtag("event", name, params)
    return
  }
  // gtag.js not ready yet: queue on dataLayer the same way gtag() does.
  const w = window as unknown as { dataLayer?: unknown[] }
  w.dataLayer = w.dataLayer || []
  w.dataLayer.push(["event", name, params])
}

/**
 * Global delegated click listener so every tel: and mailto: link on every page
 * (header, footer, body, mobile CTAs) reports phone_click / email_click.
 */
export function AnalyticsEvents() {
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target
      if (!(target instanceof Element)) return
      const anchor = target.closest<HTMLAnchorElement>('a[href^="tel:"], a[href^="mailto:"]')
      if (!anchor) return
      const href = anchor.getAttribute("href") || ""
      if (href.toLowerCase().startsWith("tel:")) {
        trackEvent("phone_click", { event_category: "contact", link_url: href })
      } else if (href.toLowerCase().startsWith("mailto:")) {
        trackEvent("email_click", { event_category: "contact", link_url: href })
      }
    }
    document.addEventListener("click", onClick, true)
    return () => document.removeEventListener("click", onClick, true)
  }, [])

  return null
}
