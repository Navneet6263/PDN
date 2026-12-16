import "dotenv/config";
import type { NextConfig } from "next";
const api = process.env.API_URL || "http://127.0.0.1:4000";
export default {
  images: {
    remotePatterns: [{ protocol: "https", hostname: "res.cloudinary.com" }],
    // Our own photos and admin uploads only, never URLs with query strings.
    localPatterns: [
      { pathname: "/images/**", search: "" },
      { pathname: "/media/**", search: "" },
    ],
    formats: ["image/avif", "image/webp"],
    qualities: [75],
    // Uploads get unique file names, so resized copies can be kept a month.
    minimumCacheTTL: 2678400,
  },
  poweredByHeader: false,
  // One address for search engines: www.workari.in/x permanently moves to
  // workari.in/x (or the other way round if SITE_URL uses www).
  async redirects() {
    const site = new URL(process.env.SITE_URL || "http://localhost:3000");
    if (["localhost", "127.0.0.1"].includes(site.hostname)) return [];
    const twin = site.hostname.startsWith("www.")
      ? site.hostname.slice(4)
      : `www.${site.hostname}`;
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: twin }],
        destination: `${site.origin}/:path*`,
        permanent: true,
      },
    ];
  },
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${api}/api/:path*` },
      { source: "/media/:path*", destination: `${api}/media/:path*` },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
} satisfies NextConfig;
