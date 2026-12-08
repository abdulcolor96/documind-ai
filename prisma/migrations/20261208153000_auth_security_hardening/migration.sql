-- Ensure at most one shared demo user (partial unique index).
CREATE UNIQUE INDEX IF NOT EXISTS "User_single_demo_uidx"
ON "User" ("isDemo")
WHERE "isDemo" = true;

-- Supporting index for isDemo lookups (non-partial; Prisma-mapped).
CREATE INDEX IF NOT EXISTS "User_isDemo_idx" ON "User"("isDemo");
