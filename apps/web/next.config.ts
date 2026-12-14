import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

const nextConfig: NextConfig = {
  devIndicators: false,
  // The e2e coverage run (pnpm e2e:coverage) maps what the browser ran back to the source files.
  productionBrowserSourceMaps: process.env.E2E_COVERAGE === "1",
  ...(process.env.E2E_COVERAGE === "1" ? { experimental: { turbopackMinify: false } } : {}),
  // Workspace packages ship TypeScript sources (exports point at src/*.ts).
  transpilePackages: [
    "@pylab/agent-kit",
    "@pylab/auth",
    "@pylab/billing",
    "@pylab/config",
    "@pylab/contracts",
    "@pylab/db",
    "@pylab/email-templates",
    "@pylab/services",
  ],
  // Next prints each Server Function call with its arguments in development: the learner's code is personal data, so
  // it never reaches the terminal log.
  logging: { serverFunctions: false },
  async headers() {
    // Baseline security headers on every response. No CSP yet: it comes with the first pages (the code editor and
    // the in-browser Python runtime need their own rules).
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "microphone=(), camera=(), geolocation=(), payment=()" },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
