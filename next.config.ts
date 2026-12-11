import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      // The 5 MB photo cap is enforced in the action with a friendly message.
      // This extra headroom absorbs the multipart wrapper, so an oversized
      // photo gets our error instead of a framework body-limit error.
      bodySizeLimit: "8mb",
    },
  },
};

export default nextConfig;
