import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "media.crystallize.com",
      },
    ],
  },
};

export default nextConfig;
