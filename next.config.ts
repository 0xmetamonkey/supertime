import type { NextConfig } from "next";

// Baseline response hardening. Deliberately narrow: nothing here may break the
// core product, which is camera + microphone + WebSockets in a browser tab (and
// in the Expo WebView, where the site is the top-level document).
//
// Notably absent is a Content-Security-Policy and COOP/COEP. The page loads
// Clerk, Ably, Razorpay, Groq/Google TTS audio and Google Fonts, and a strict
// CSP has to be built against the real set of origins (ideally in
// report-only mode first) rather than guessed at, or sign-in and payments break
// silently in production.
const SECURITY_HEADERS = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
  // Vercel terminates TLS, so HSTS is safe on the apex domain.
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  // Same-origin only: the app has no iframes, and this stops a third-party
  // page from framing a profile or a checkout page.
  { key: 'Content-Security-Policy', value: "frame-ancestors 'self'" },
  // Grants media capture to our own document (and same-origin frames) while
  // denying it to anything embedded. Autoplay is needed for remote call audio;
  // display-capture for screen sharing. Geolocation is unused.
  {
    key: 'Permissions-Policy',
    value: [
      'camera=(self)',
      'microphone=(self)',
      'display-capture=(self)',
      'autoplay=(self)',
      'fullscreen=(self)',
      'geolocation=()',
      'payment=(self)',
    ].join(', '),
  },
];

const nextConfig: NextConfig = {
  reactStrictMode: false,
  devIndicators: false,
  skipTrailingSlashRedirect: true,
  allowedDevOrigins: [
    "nongerminating-amir-unextravasated.ngrok-free.dev",
    "*.ngrok-free.dev",
    "*.ngrok.io",
    "192.168.0.102",
    "192.168.0.103",
    "192.168.*",
    "localhost:3000",
  ],
  async headers() {
    return [
      // Serve the APK with the correct MIME type so browsers download it
      // rather than routing it through the [username] catch-all.
      {
        source: '/Supertime.apk',
        headers: [
          { key: 'Content-Type', value: 'application/vnd.android.package-archive' },
          { key: 'Content-Disposition', value: 'attachment; filename="Supertime.apk"' },
        ],
      },
      { source: '/:path*', headers: SECURITY_HEADERS },
    ];
  },
  async rewrites() {
    // Only a local convenience: dev runs the signaling server on 3001 and this
    // lets same-origin socket traffic reach it. Production clients connect to
    // the deployed Railway host directly (see useRouletteSocket), so shipping
    // the rule would just point Vercel at its own localhost.
    if (process.env.NODE_ENV === 'production') return [];
    return [
      {
        source: '/socket.io',
        destination: 'http://localhost:3001/socket.io/',
      },
      {
        source: '/socket.io/:path*',
        destination: 'http://localhost:3001/socket.io/:path*',
      },
    ];
  },
};

export default nextConfig;
