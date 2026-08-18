import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // sharp needs to run in the Node.js runtime (not the Edge runtime),
  // which is the default for both Vercel and Netlify's Next.js runtime.
  serverExternalPackages: ["sharp"],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
