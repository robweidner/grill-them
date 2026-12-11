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
};
export default nextConfig;
