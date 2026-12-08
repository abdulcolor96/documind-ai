# DocuMind AI — Deployment

Target stack: **Vercel** (Next.js) · **Neon** (PostgreSQL + pgvector) · **Backblaze B2** (private objects via S3 API) · **GitHub OAuth** (Auth.js).

The storage adapter is S3-compatible. This portfolio deployment uses **Backblaze B2**. Cloudflare R2 remains a valid alternative with the same `STORAGE_DRIVER=s3` / `S3_*` variables and a different endpoint.

## 1. Neon PostgreSQL with pgvector

1. Create a Neon project.
2. Enable the `vector` extension (Neon console or `CREATE EXTENSION IF NOT EXISTS vector;`).
3. Set connection strings (see `prisma.config.ts` and `lib/prisma.ts`):
   - `DATABASE_URL` — required for the app runtime (use Neon's pooled / `-pooler` URL in production)
   - `DATABASE_URL_UNPOOLED` — optional direct (non-pooler) URL for Prisma CLI migrate / schema tooling
4. How Prisma CLI picks the datasource URL (`prisma.config.ts`):
   - Prefer `DATABASE_URL_UNPOOLED` when set
   - Otherwise fall back to `DATABASE_URL`
   - `prisma generate` does not need a live database; migrate/studio commands do
5. From a clean checkout (with the env vars above loaded, e.g. via `.env` or your shell):

```bash
npm ci
npx prisma generate
npx prisma migrate deploy
```

Migrations live in `prisma/migrations` and are applied with `prisma migrate deploy` (never `db push` in production). There is no separate migrate flag for pooled vs unpooled — `prisma.config.ts` supplies the URL. `npm install` also runs `prisma generate` via `postinstall`.

## 2. Backblaze B2 (S3-compatible)

1. Create a **private** B2 bucket (no public access).
2. Create an application key with read/write access to that bucket.
3. Map B2 credentials to the existing env vars (names are unchanged):

| B2 console field | Environment variable |
| --- | --- |
| keyID | `S3_ACCESS_KEY_ID` |
| applicationKey | `S3_SECRET_ACCESS_KEY` |
| bucket name | `S3_BUCKET` |

4. Set:

| Variable | Example / notes |
| --- | --- |
| `STORAGE_DRIVER` | `s3` |
| `S3_BUCKET` | `your-private-bucket` |
| `S3_REGION` | B2 region from the endpoint (e.g. `us-east-005`) |
| `S3_ENDPOINT` | `https://s3.<region>.backblazeb2.com` |
| `S3_ACCESS_KEY_ID` | B2 keyID |
| `S3_SECRET_ACCESS_KEY` | B2 applicationKey |

Local `STORAGE_DRIVER=local` is rejected when `NODE_ENV=production`.

## 3. Rate limiting (in-memory)

Chat, upload, login, registration, and demo entry use an in-process sliding-window limiter (`server/rate-limit.ts`). Limits are **per application instance** and do **not** coordinate across Vercel serverless isolates. That is intentional for this portfolio deployment — no Redis/Upstash dependency.

## 4. GitHub OAuth

1. Create a GitHub OAuth App.
2. Homepage URL: `https://your-app.vercel.app`
3. Authorization callback URL: `https://your-app.vercel.app/api/auth/callback/github`
4. Set `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET`, and a strong `AUTH_SECRET` (`openssl rand -base64 32`).
5. Set `AUTH_URL` and `NEXT_PUBLIC_APP_URL` to the same HTTPS origin.

## 5. AI provider

Set `AI_PROVIDER_API_KEY` (and optional `AI_PROVIDER_BASE_URL`) for the existing OpenAI-compatible integration. Chat uses `AI_CHAT_MODEL`; embeddings use `AI_EMBEDDING_MODEL` at `AI_EMBEDDING_DIMENSIONS` (must match the Prisma `vector(n)` column).

**Credits required:** embeddings and chat need an **active OpenAI API credit balance**. Without credits, documents may remain non-`ready` and chat will not return model answers. Do not treat a successful deploy as proof that production AI paths have been verified end-to-end.

## 6. Vercel project

1. Import the Git repository into Vercel.
2. Framework preset: Next.js.
3. Add all production environment variables (see README / `.env.example`).
4. Deploy. Vercel runs `npm install` (`postinstall` → `prisma generate`) then `npm run build`.
5. After the first deploy, ensure migrations were applied against Neon (CI or a one-off `npx prisma migrate deploy`). Prefer setting production `DATABASE_URL_UNPOOLED` so migrate uses the direct URL; if it is unset, Prisma falls back to `DATABASE_URL` per `prisma.config.ts`.

Optional: add a Vercel deploy hook or GitHub Action step that runs migrations before promoting a deployment.

## 7. Post-deploy verification

1. `GET /api/health` → `{ status: "ok" }`
2. Sign in with GitHub
3. Upload a small non-sensitive TXT/PDF (confirms auth + B2 object write)
4. Wait until status is `ready` (**requires funded AI provider credits** for embeddings)
5. Start a chat, stream an answer, confirm citations (**requires funded AI provider credits**)
6. Confirm security headers on an HTTPS response
7. Confirm repeated chat/upload requests eventually return `429 RATE_LIMITED` (per-instance limits)

## Rollback and data

- Application rollback: redeploy the previous Vercel deployment.
- Database: Neon point-in-time restore; test migrations on a branch database first.
- Object storage: B2 versioning is optional; document delete removes the object best-effort before the DB row.
- Backups: enable Neon PITR; export critical metadata if needed. Do not commit user documents to git.

## Local Docker note

`docker-compose.yml` binds Postgres to `127.0.0.1:5433` for development only. Do not use that Compose file as a production database.
