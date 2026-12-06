import { withSerwist } from "@serwist/turbopack";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  // Next.js 16 defaults: prerender a static shell, stream dynamic parts.
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // The PDF maker's browser must stay a real package on the server, not be bundled into the page code.
  serverExternalPackages: ["puppeteer-core", "@sparticuz/chromium-min"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        // The service worker must always be checked for a new version (Part F4.4).
        source: "/serwist/:path*",
        headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }],
      },
    ];
  },
};

// Serwist (the service worker builder) bundles the worker with esbuild at build time.
export default withSerwist(withNextIntl(nextConfig));
