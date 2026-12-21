import type { Metadata } from "next"

// The FAQ page is a client component, so its canonical lives in this layout.
export const metadata: Metadata = {
  alternates: { canonical: "/faq" },
}

export default function FaqLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return children
}
