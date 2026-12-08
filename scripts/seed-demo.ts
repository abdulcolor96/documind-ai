import "dotenv/config";

import { ensureDemoWorkspaceSeeded } from "../server/demo/seed";

async function main() {
  const result = await ensureDemoWorkspaceSeeded();
  console.log(
    JSON.stringify({
      ok: true,
      demoUserId: result.userId,
      message: "Demo workspace seeded (idempotent).",
    }),
  );
}

main().catch((error) => {
  console.error(
    JSON.stringify({
      ok: false,
      error: error instanceof Error ? error.message : "Unknown seed error",
    }),
  );
  process.exit(1);
});
