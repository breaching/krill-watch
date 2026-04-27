import type { NextConfig } from "next";
import path from "node:path";

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Pin Turbopack workspace root to web/ — the parent repo also has a
  // package.json (root launcher), which would otherwise trip auto-detection.
  turbopack: {
    root: path.resolve(__dirname),
  },
};

export default config;
