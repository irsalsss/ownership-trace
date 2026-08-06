import type { NextConfig } from "next";

/**
 * Security headers, applied to every route.
 *
 * These are the cheap half of hardening a public read-only app: nothing here
 * costs a dependency, a request or a render, and they close the frame-embedding,
 * MIME-sniffing and referrer-leak holes that an empty config leaves open.
 *
 * **Why `script-src` carries `'unsafe-inline'`.** Next injects an inline
 * bootstrap script into every document — the flight payload and the hydration
 * kick-off — and under Turbopack in development it also needs `'unsafe-eval'`
 * for HMR. The strict alternative is a per-request nonce, which means middleware
 * that stamps one on the response and a layout that reads it back, and it makes
 * every page dynamic because a nonce cannot be cached. That is a real
 * architectural change to a static, read-only app whose only script is its own
 * bundle. Wiring it here would either blank the page or quietly opt the whole
 * site out of static rendering, so it is deliberately not wired, and this
 * comment is the record of that being a decision rather than an oversight.
 *
 * `style-src` needs `'unsafe-inline'` for the same category of reason: Next
 * inlines critical CSS, and React Flow writes inline `style` attributes onto
 * every node and edge it positions.
 *
 * `font-src 'self'` is enough because `next/font/google` downloads the IBM Plex
 * files at build time and serves them from this origin. No request reaches
 * fonts.gstatic.com at runtime, which is the whole point of that API.
 */
const isDev = process.env.NODE_ENV === "development";

const csp = [
  "default-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  // Belt and braces with the X-Frame-Options header below: this is the
  // directive modern browsers honour, that header is what older ones read.
  "frame-ancestors 'none'",
  "object-src 'none'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  // The app talks to its own route handlers and nothing else. In development
  // Turbopack's HMR channel is a websocket to the dev server.
  `connect-src 'self'${isDev ? " ws: wss:" : ""}`,
].join("; ");

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ];
  },
};

export default nextConfig;
