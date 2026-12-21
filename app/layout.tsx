import type { Metadata } from "next"
import { Inter } from "next/font/google"
import Script from "next/script"
import { Header } from "@/components/shared/Header"
import { Footer } from "@/components/shared/Footer"
import { LocalBusinessJsonLd } from "@/components/shared/JsonLd"
import { AnalyticsEvents } from "@/components/shared/AnalyticsEvents"
import "./globals.css"

const inter = Inter({
  variable: "--font-sans",
  subsets: ["latin"],
})

export const metadata: Metadata = {
  title: {
    default: "Mission Sanitation | Portable Restroom Rentals in Santa Ynez Valley",
    template: "%s | Mission Sanitation",
  },
  description:
    "Clean, reliable portable restroom rentals in Solvang, Santa Ynez, Buellton & Los Olivos. Event, construction & ADA restrooms. Call (805) 688-8999 for a free quote.",
  metadataBase: new URL("https://www.missionsanitation.net"),
  openGraph: {
    type: "website",
    locale: "en_US",
    siteName: "Mission Sanitation",
  },
  verification: {
    google: "3zOUTEzioEyphnzN0RFo71KVMvVS_GOf4paJAjsb3ck",
  },
  robots: {
    index: true,
    follow: true,
  },
  icons: {
    icon: "/images/Mission%20Sanitation%20logo.webp",
    apple: "/images/Mission%20Sanitation%20logo.webp",
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
      <head>
        <LocalBusinessJsonLd />
        <Script
          src="https://www.googletagmanager.com/gtag/js?id=G-G02GJ2BR8R"
          strategy="afterInteractive"
        />
        <Script id="gtag-init" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', 'G-G02GJ2BR8R');
          `}
        </Script>
      </head>
      <body className={`${inter.variable} antialiased font-sans`}>
        <AnalyticsEvents />
        <Header />
        <main>{children}</main>
        <Footer />
        <Script
          src="https://widgets.leadconnectorhq.com/loader.js"
          data-resources-url="https://widgets.leadconnectorhq.com/chat-widget/loader.js"
          data-widget-id="69b34f540ec30059b2c5f9e1"
          strategy="afterInteractive"
        />
      </body>
    </html>
  )
}
