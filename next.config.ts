import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pin the project root so a stray package-lock.json in a parent folder
  // (e.g. the home directory) doesn't confuse Next.js.
  outputFileTracingRoot: path.join(__dirname),
};

export default nextConfig;
