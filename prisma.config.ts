import "dotenv/config";
import { defineConfig } from "prisma/config";

/**
 * Prefer Neon's direct (unpooled) URL for migrations / schema ops.
 * Runtime app traffic continues to use pooled DATABASE_URL via lib/prisma.ts.
 *
 * Do not hard-require the URL here: `prisma generate` loads this config but
 * does not need a database connection. A hard throw breaks Vercel/CI
 * postinstall generation when env is temporarily unavailable.
 * Commands that actually connect (migrate, db push, studio) still fail
 * clearly if the URL is empty.
 */
const migrationUrl =
  process.env.DATABASE_URL_UNPOOLED?.trim() ||
  process.env.DATABASE_URL?.trim() ||
  "";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: migrationUrl,
  },
});
