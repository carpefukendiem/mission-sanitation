import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  // Bundle npm deps into Pages Router API routes so they run on Cloudflare Workers.
  bundlePagesRouterDependencies: true,
  experimental: {
    optimizeCss: true,
  },
}

export default nextConfig
