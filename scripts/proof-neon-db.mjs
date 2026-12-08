import "dotenv/config";
import { PrismaClient, Prisma } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";

const connectionString = process.env.DATABASE_URL?.trim();

if (!connectionString) {
  console.error("db_ok=false");
  console.error(
    "DATABASE_URL is required. Set it in .env (Neon pooled URL or local Docker).",
  );
  process.exit(1);
}

const pool = new Pool({ connectionString });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

try {
  const users = await prisma.user.count();
  const ext = await prisma.$queryRaw(
    Prisma.sql`SELECT extname FROM pg_extension WHERE extname = 'vector'`,
  );
  console.log(`user_count=${users}`);
  console.log(`pgvector=${ext[0]?.extname ?? "missing"}`);
  console.log(`using_pooler=${connectionString.includes("-pooler")}`);
  console.log("db_ok=true");
} catch (error) {
  console.error("db_ok=false");
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
  await pool.end();
}
