import { withEve } from "eve/next";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

// next start (local production build, self-hosting): the agent runs beside Next on this port (eve default 4274).
const AGENT_ORIGIN = `http://127.0.0.1:${process.env.EVE_NEXT_PRODUCTION_PORT ?? "4274"}`;

const nextConfig: NextConfig = {
  devIndicators: false,
  // The e2e coverage run (pnpm e2e:coverage) maps what the browser ran back to the source files.
  productionBrowserSourceMaps: process.env.E2E_COVERAGE === "1",
  experimental: {
    // forbidden() and forbidden.tsx: the admin area answers 403 with the access-denied page (X5) to a non-admin.
    authInterrupts: true,
    ...(process.env.E2E_COVERAGE === "1" ? { turbopackMinify: false } : {}),
  },
  // Workspace packages ship TypeScript sources (exports point at src/*.ts).
  transpilePackages: [
    "@pylab/agent-kit",
    "@pylab/auth",
    "@pylab/billing",
    "@pylab/config",
    "@pylab/contracts",
    "@pylab/curriculum",
    "@pylab/db",
    "@pylab/email-templates",
    "@pylab/feedback",
    "@pylab/learner-model",
    "@pylab/paths",
    "@pylab/progress-policy",
    "@pylab/sandbox",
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
      {
        // Pyodide's own files (scripts/copy-pyodide.mjs) never change under a version folder: the browser keeps them
        // for a year and never asks again, so only a learner's first lesson downloads ~6 MB, even right after a
        // deploy has emptied the CDN. worker.mjs is PyLab's code and changes without a new folder: not listed.
        source:
          "/pyodide/:version/:file(pyodide\\.asm\\.wasm|pyodide\\.asm\\.mjs|pyodide\\.mjs|pyodide-lock\\.json|python_stdlib\\.zip)",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
  async rewrites() {
    // withEve() forwards /eve/* only. Off Vercel, workflow callbacks (approvals, queued steps) must reach the agent
    // too, or a session stalls at its first durable wait, such as an ask-first approval. WORKFLOW_LOCAL_BASE_URL must
    // be the public origin when self-hosting.
    if (process.env.VERCEL) return [];
    return [{ source: "/.well-known/workflow/:path*", destination: `${AGENT_ORIGIN}/.well-known/workflow/:path*` }];
  },
};

// eve's Next.js integration (eve/next): the agent in ./agent runs as its own service, mounted same-origin at /eve/v1/*,
// so the browser sends the app's session cookie and no CORS or agent host appears in client code.
export default withEve(withNextIntl(nextConfig));
