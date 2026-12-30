import type { NextConfig } from "next";
import withPWA from "@ducanh2912/next-pwa";

const nextConfig: NextConfig = {
  output: "standalone",

  /* config options here */
  typescript: {
    ignoreBuildErrors: false,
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
        "**/data/**",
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
