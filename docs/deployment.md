# DocuMind AI — Deployment

Target stack: **Vercel** (Next.js) · **Neon** (PostgreSQL + pgvector) · **Cloudflare R2** (private objects) · **Upstash Redis** (rate limits) · **GitHub OAuth** (Auth.js).

## 1. Neon PostgreSQL with pgvector

1. Create a Neon project.
2. Enable the `vector` extension (Neon console or `CREATE EXTENSION IF NOT EXISTS vector;`).
3. Copy the pooled or direct connection string into `DATABASE_URL`.
4. From a clean checkout:

```bash
npm ci
npx prisma generate
npx prisma migrate deploy
```

Migrations live in `prisma/migrations` and are applied with `prisma migrate deploy` (never `db push` in production).

## 2. Cloudflare R2

1. Create a private R2 bucket (no public access).
2. Create an API token with object read/write for that bucket.
3. Set:

| Variable | Example |
| --- | --- |
| `STORAGE_DRIVER` | `s3` |
| `S3_BUCKET` | your-bucket |
| `S3_REGION` | `auto` |
| `S3_ENDPOINT` | `https://<ACCOUNT_ID>.r2.cloudflarestorage.com` |
| `S3_ACCESS_KEY_ID` | token access key |
| `S3_SECRET_ACCESS_KEY` | token secret |

Local `STORAGE_DRIVER=local` is rejected when `NODE_ENV=production`.

## 3. Upstash Redis (rate limits)

1. Create an Upstash Redis database.
2. Copy REST URL + token:

```text
UPSTASH_REDIS_REST_URL=...
UPSTASH_REDIS_REST_TOKEN=...
```

Without these, the app falls back to in-memory limits (acceptable for local single-instance only).

## 4. GitHub OAuth

1. Create a GitHub OAuth App.
2. Homepage URL: `https://your-app.vercel.app`
3. Authorization callback URL: `https://your-app.vercel.app/api/auth/callback/github`
4. Set `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET`, and a strong `AUTH_SECRET` (`openssl rand -base64 32`).
5. Set `AUTH_URL` and `NEXT_PUBLIC_APP_URL` to the same HTTPS origin.

## 5. AI provider

Set `AI_PROVIDER_API_KEY` (and optional `AI_PROVIDER_BASE_URL`) with a funded OpenAI-compatible account. Chat uses `AI_CHAT_MODEL`; embeddings use `AI_EMBEDDING_MODEL` at `AI_EMBEDDING_DIMENSIONS` (must match the Prisma `vector(n)` column).

## 6. Vercel project

1. Import the Git repository into Vercel.
2. Framework preset: Next.js.
3. Add all production environment variables (see README).
4. Deploy. Vercel runs `npm run build`.
5. After the first deploy, ensure migrations were applied against Neon (CI or a one-off `prisma migrate deploy` with production `DATABASE_URL`).

Optional: add a Vercel deploy hook or GitHub Action step that runs migrations before promoting a deployment.

## 7. Post-deploy verification

1. `GET /api/health` → `{ status: "ok" }`
2. Sign in with GitHub
3. Upload a small non-sensitive TXT/PDF
4. Wait until status is `ready`
5. Start a chat, stream an answer, confirm citations
6. Confirm security headers on an HTTPS response
7. Confirm rate-limit headers/behavior under repeated chat requests when Upstash is configured

## Rollback and data

- Application rollback: redeploy the previous Vercel deployment.
- Database: Neon point-in-time restore; test migrations on a branch database first.
- Object storage: R2 versioning is optional; document delete removes the object best-effort before the DB row.
- Backups: enable Neon PITR; export critical metadata if needed. Do not commit user documents to git.

## Local Docker note

`docker-compose.yml` binds Postgres to `127.0.0.1:5433` for development only. Do not use that Compose file as a production database.
