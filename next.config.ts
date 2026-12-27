import { networkInterfaces } from "node:os";

import type { NextConfig } from "next";

// Compiled into the client and sent along with /sw.js, so that a page left open for days can tell that the server has a
// newer build (lib/client/update.ts). Kept in the environment because every build worker evaluates this file again.
const BUILD_ID = (process.env.BUILD_ID ??= Date.now().toString(36));

// The trial pages in app/dev are called page.dev.tsx, a name that a build for players does not know.
const withTrialPages = process.env.NODE_ENV !== "production" || Boolean(process.env.MM_FIXTURE_CASE);

const nextConfig: NextConfig = {
  pageExtensions: withTrialPages ? ["dev.tsx", "tsx", "ts"] : ["tsx", "ts"],
  // Lets several servers run side by side (tests, parallel work) without overwriting each other's build.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // better-sqlite3 is a native module — keep it external so the bundler doesn't try to
  // pack the .node binary (it's required at runtime from node_modules).
  serverExternalPackages: ["better-sqlite3"],
  env: { BUILD_ID },
  // Every picture is sized and compressed before it gets here (scripts/assets). This also switches off /_next/image, which
  // would work for anybody who asks.
  images: { unoptimized: true },
  // Its badge covers the buttons in the corner.
  devIndicators: false,
  // For `next dev` on a tablet: opened by the address of this computer, a page would never come alive.
  allowedDevOrigins: Object.values(networkInterfaces()).flatMap(list => list ?? []).map(({ address }) => address),
  // AGENTS.md is ours: `next dev` would add rules of its own, and reminders to upgrade.
  agentRules: false,
  experimental: { agentUpgrade: false },
  headers: async () => [
    // File names are content hashes. (Next takes this header off again when the file does not exist.)
    ...["/cases/:path*", "/audio/:path*", "/voices/:path*", "/brand/:path*", "/fonts/:path*"].map(source => ({
      source,
      headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
    })),
    // The textures of the kit keep their names. The browser uses what it has and asks behind the scenes, so an update shows
    // up at the second visit.
    { source: "/ui/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=0, stale-while-revalidate=31536000" }] },
    // Chrome asks for the icon again with every change of the address, and a change of screen is one.
    ...["/favicon.ico", "/icons/:path*"].map(source => ({ source, headers: [{ key: "Cache-Control", value: "public, max-age=86400" }] })),
    {
      source: "/sw.js",
      headers: [
        { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        { key: "X-Build", value: BUILD_ID },
      ],
    },
  ],
};

export default nextConfig;
