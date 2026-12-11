import type { NextConfig } from "next";

// API runs as Supabase Edge Functions; proxy /api/<name> to them.
const FN = "https://zllvbbqyylomeqqpyllu.supabase.co/functions/v1";

const nextConfig: NextConfig = {
  async rewrites() {
    return ["grill", "answer", "status", "mcp"].map((name) => ({
      source: `/api/${name}`,
      destination: `${FN}/${name}`,
    }));
  },
  async headers() {
    return [
      { source: "/:path*", headers: [{ key: "X-Content-Type-Options", value: "nosniff" }] },
      {
        // Answer links carry a secret token in the query string: never leak it via Referer, caches or search engines.
        source: "/a/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Cache-Control", value: "no-store" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
    ];
  },
};
export default nextConfig;
