import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@firstfifty/brand", "@firstfifty/design-tokens", "@firstfifty/glass-web"],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
