import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Bundle the shared notices at build time. No filesystem access in the deployed app.
  turbopack: {
    rules: {
      "**/docs/legal/*.md": { loaders: [require.resolve("./legal/markdown-loader.cjs")], as: "*.js" },
    },
  },
  // Keep full-size links from the previous walkthrough working.
  redirects() {
    return [{
      source: '/images/walkthrough/:name.png',
      destination: '/images/walkthrough/blue/:name.png',
      permanent: false,
    }];
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
      },
    ],
  },
};

export default nextConfig;
