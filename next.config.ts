import type { NextConfig } from "next";

// Allow product photos stored in this project's Supabase Storage bucket.
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const remotePatterns = supabaseUrl
  ? [new URL(`${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/public/**`)]
  : [];

const nextConfig: NextConfig = {
  // U7 pages depend on the signed-in user and search filters, so they render
  // on each request. Cache Components is left off to keep data flow simple.
  cacheComponents: false,
  images: { remotePatterns },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
