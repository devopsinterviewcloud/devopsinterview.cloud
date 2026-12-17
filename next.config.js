/** @type {import('next').NextConfig} */
// Single source of truth for Next config. (Previously split across
// next.config.js + next.config.ts, which silently dropped settings.)
const nextConfig = {
  compress: true,
  poweredByHeader: false,
  reactStrictMode: true,

  // PostHog's API paths end in a slash, so Next's automatic slash redirect is
  // off. The redirect below puts it back for every path except /relay.
  skipTrailingSlashRedirect: true,


  // Don't ship source maps / stray console.* in production
  productionBrowserSourceMaps: false,
  compiler: {
    removeConsole:
      process.env.NODE_ENV === 'production'
        ? { exclude: ['error', 'warn'] }
        : false,
  },

  experimental: {
    optimizePackageImports: ['lucide-react', '@radix-ui/react-slot'],
  },

  eslint: { ignoreDuringBuilds: false },
  typescript: { ignoreBuildErrors: false },

  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-DNS-Prefetch-Control', value: 'on' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          { key: 'X-XSS-Protection', value: '1; mode=block' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          // strict-origin, not strict-origin-when-cross-origin: same-origin requests
          // (including PostHog's sendBeacon to /relay) would otherwise carry the full
          // page URL, unsubscribe and payment tokens included, in Referer.
          { key: 'Referrer-Policy', value: 'strict-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()' },
        ],
      },
      {
        source: '/_next/static/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      {
        source: '/:path*.{jpg,jpeg,png,gif,webp,avif,svg}',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
    ];
  },

  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '**.supabase.co' },
      { protocol: 'https', hostname: 'images.unsplash.com' },
      { protocol: 'https', hostname: 'cdn.devopsinterview.cloud' },
    ],
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 31536000,
    dangerouslyAllowSVG: true,
    contentDispositionType: 'attachment',
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
  },

  async rewrites() {
    return [
      // The Incident Lab is a static SPA under public/labs/token-cost/; Next
      // doesn't resolve directory indexes in public/, so map the bare paths
      // to its index.html explicitly.
      { source: '/labs/token-cost', destination: '/labs/token-cost/index.html' },
      { source: '/labs/token-cost/', destination: '/labs/token-cost/index.html' },
      // PostHog, served from our own origin (see src/instrumentation-client.ts).
      { source: '/relay/static/:path*', destination: 'https://us-assets.i.posthog.com/static/:path*' },
      { source: '/relay/array/:path*', destination: 'https://us-assets.i.posthog.com/array/:path*' },
      { source: '/relay/:path*', destination: 'https://us.i.posthog.com/:path*' },
    ];
  },

  async redirects() {
    return [
      // Next's built-in trailing-slash redirect (308), minus /relay. Unlike the
      // built-in one it can't cover /_next paths, which Next reserves. One-segment
      // paths need their own rule: an empty :rest* keeps the slash and loops.
      { source: '/:first((?!relay(?:/|$))[^/]+)/', destination: '/:first', permanent: true },
      { source: '/:first((?!relay(?:/|$))[^/]+)/:rest+/', destination: '/:first/:rest+', permanent: true },
      { source: '/home', destination: '/', permanent: true },
      // The Playbook stopped being a standalone product (now a free bonus); Google
      // still has the old URL, so send it to the catalog instead of a 404.
      { source: '/ebooks/interview-day-playbook', destination: '/ebooks', permanent: true },
      // Question pages merged into a fuller page on the same topic.
      ...[
        ['opentofu-vs-terraform-2026-should-you-switch-now', 'opentofu-vs-terraform-should-you-switch'],
        ['api-gateway-vs-service-mesh-different-problems', 'service-mesh-vs-api-gateway-when-to-use-which'],
        ['docker-bridge-vs-host-vs-none-3-network-modes', 'docker-networking-bridge-host-none-overlay'],
        ['buildkit-secrets-stop-baking-keys-into-images', 'docker-build-secrets-don-t-leak-credentials'],
        ['multi-stage-builds-cut-image-size-80', 'multi-stage-builds-shrink-and-secure-your-images'],
        ['drift-detection-when-reality-doesn-t-match-code', 'detecting-infrastructure-drift-before-it-breaks-production'],
        ['software-supply-chain-security-sbom-explained', 'sbom-explained-software-bill-of-materials-in-30s'],
      ].map(([from, to]) => ({ source: `/questions/${from}`, destination: `/questions/${to}`, permanent: true })),
      // Short addresses read out at the end of YouTube Shorts, where links can't be
      // clicked. The tags tell a typed visit from a Short apart from a direct one.
      ...[
        ['ai', '/ai-infrastructure-interview-questions'],
        ['mlops', '/ai-infrastructure-interview-questions'],
        ['finops', '/blog/kubernetes-cost-optimization-200-node-cluster'],
      ].map(([path, page]) => ({
        source: `/${path}`,
        destination: `${page}?utm_source=youtube&utm_medium=spoken&utm_campaign=niche_test&utm_content=${path}`,
        permanent: false,
      })),
      // Shown on the end card of the token-cost terminal clip: /lab on the YouTube
      // file, /drill on the Facebook and Instagram one. /labs is tracked; the lab isn't.
      ...[
        ['lab', 'youtube'],
        ['drill', 'meta'],
      ].map(([path, source]) => ({
        source: `/${path}`,
        destination: `/labs?utm_source=${source}&utm_medium=onscreen&utm_campaign=spot_the_bug&utm_content=${path}`,
        permanent: false,
      })),
      // On the end card of the KV cache video series, on YouTube and Meta alike. Its
      // question 6 is the series' Part 1 question.
      {
        source: '/kv',
        destination: '/blog/llm-inference-optimization?utm_source=video&utm_medium=onscreen&utm_campaign=kv_series&utm_content=kv',
        permanent: false,
      },
      // Spoken at the end of every podcast episode, so podcast listeners show up in
      // analytics. Lands on the free 8-question sample.
      {
        source: '/listen',
        destination: '/?utm_source=podcast&utm_medium=audio&utm_campaign=free_sample&utm_content=listen#free-sample',
        permanent: false,
      },
    ];
  },

  env: {
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_GA_MEASUREMENT_ID: process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID,
  },
};

module.exports = nextConfig;
