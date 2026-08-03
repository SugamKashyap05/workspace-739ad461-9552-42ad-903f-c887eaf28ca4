import type { NextConfig } from "next";
import withPWA from "@ducanh2912/next-pwa";

const nextConfig: NextConfig = {
  output: "standalone",
  // Trust Caddy reverse proxy for X-Forwarded-* headers so req.ip is accurate.
  // Without this, Next.js trusts any client-supplied X-Fowarded-For header,
  // making IP-based rate limiting trivially bypassable.
  trustedProxies: ['127.0.0.1', '::1'],
  /* config options here */
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  webpack: (config) => {
    // Best practice: Ignore SQLite database files to prevent infinite reload loops
    // caused by Hot Module Replacement (HMR) detecting writes to the DB.
    config.watchOptions = {
      ...config.watchOptions,
      ignored: [
        "**/node_modules/**",
        "**/.next/**",
        "**/prisma/*.db",
        "**/prisma/*.db-journal",
        "dev.db",
        "dev.db-journal",
        "*.db",
        "*.db-journal",
      ],
    };
    return config;
  },
};

export default withPWA({
  dest: "public",
  cacheOnFrontEndNav: true,
  aggressiveFrontEndNavCaching: true,
  reloadOnOnline: false,
  disable: process.env.NODE_ENV === "development",
  workboxOptions: {
    disableDevLogs: true,
  },
})(nextConfig);
