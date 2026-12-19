import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

// Conservative headers for a local demo. Next.js hydration needs inline scripts,
// so script-src keeps 'unsafe-inline' (no third-party origins are allowed).
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'" + (isDev ? " ws: wss:" : ""),
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["better-sqlite3"],
  images: {
    // WebP only: AVIF encoding is slow on first request and gains little for these illustrations.
    formats: ["image/webp"],
    // capped at 1672 px, the widest supplied image (the hero), so nothing is requested beyond source size
    deviceSizes: [360, 640, 828, 1080, 1280, 1672],
    // 90: desktop photography; 65: phone-sized photography (see ResponsiveImage); 75: small thumbnails
    qualities: [65, 75, 90],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          // Fictional demo: keep every page out of search indexes.
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
    ];
  },
};

export default nextConfig;
