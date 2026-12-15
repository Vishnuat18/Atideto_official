import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

export default function createNextConfig(phase: string): NextConfig {
  return {
    distDir: phase === PHASE_DEVELOPMENT_SERVER ? ".next-dev" : ".next",
    images: {
      formats: ["image/avif", "image/webp"],
      deviceSizes: [360, 640, 768, 1024, 1280, 1536, 1920],
    },
    poweredByHeader: false,
    async redirects() {
      return [
        {
          source: "/editors",
          destination: "/about",
          permanent: true,
        },
        {
          source: "/editors/:slug",
          destination: "/work",
          permanent: true,
        },
      ];
    },
  };
}
