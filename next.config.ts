import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Share cards must expose metadata in the initial head for all social clients.
  // Metadata is catalogue-only and does not make network calls.
  htmlLimitedBots: /.*/,
  allowedDevOrigins: ["192.168.1.106"],
};

export default nextConfig;