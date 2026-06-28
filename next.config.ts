import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  // Pin the workspace root so Next doesn't pick up a stray parent lockfile.
  turbopack: {
    root: path.resolve(__dirname),
  },
  // When packaging for Tauri later: set `output: "export"` (spec §3, Step 6).
};

export default nextConfig;
