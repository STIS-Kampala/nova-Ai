import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // The browser only ever talks to this site; /api is passed on to FastAPI. Same origin means
  // the login cookie works without any cross-site setup.
  async rewrites() {
    const backend = process.env.BACKEND_URL ?? "http://localhost:8000";
    return [{ source: "/api/:path*", destination: `${backend}/api/:path*` }];
  },
  async redirects() {
    return [{ source: "/", destination: "/ar", permanent: false }];
  },
  // AI requests can take a couple of minutes; the default limit is 30 seconds.
  experimental: { proxyTimeout: 200_000 },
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
