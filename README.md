# DocuMind AI

Authenticated AI document assistant. Upload PDF, DOCX, or TXT files, organize them into collections, and ask grounded questions with streaming answers and source citations.

Built as a Next.js modular monolith for a credible portfolio deployment on Vercel + Neon + Cloudflare R2.

## Status

Phases 1–6 implemented:

- Auth.js GitHub OAuth with database sessions and ownership isolation
- Document upload, extraction, chunking, embeddings into pgvector
- Scoped RAG retrieval + streaming chat with citations
- Product UI (dashboard, documents, collections, chat)
- Security hardening, Upstash-backed rate limits, CI, deployment docs

**Production readiness:** application code and automated checks are in place. A live production URL is not claimed until you deploy and complete the post-deploy verification in `docs/deployment.md`, including a funded AI provider and real OAuth callback.

## Stack

- Next.js 16 · React 19 · TypeScript · Tailwind 4 · shadcn/ui
- Prisma 7 · PostgreSQL / pgvector · Auth.js (GitHub)
- AI SDK 7 · `@ai-sdk/openai`
- Cloudflare R2 (S3 API) · Upstash Redis (rate limits)
- Vitest · Playwright (public-route E2E)

## Architecture

```mermaid
flowchart TB
  Browser --> Next["Next.js App Router"]
  Next --> Auth["Auth.js + GitHub"]
  Next --> Dom["Documents · Collections · Chat"]
  Dom --> Neon["Neon Postgres + pgvector"]
  Dom --> R2["Cloudflare R2"]
  Dom --> AI["OpenAI-compatible APIs"]
  Next --> Upstash["Upstash Redis rate limits"]
```

See `docs/architecture.md` and `docs/rag-pipeline.md` for deeper diagrams.

## Local setup

### Prerequisites

- Node.js 22+
- Docker Desktop (local Postgres with pgvector on `127.0.0.1:5433`)
- GitHub OAuth App (callback `http://localhost:3000/api/auth/callback/github`)
- OpenAI-compatible API key with embedding + chat access

### Steps

```bash
cp .env.example .env
# fill AUTH_*, AI_PROVIDER_API_KEY, etc.

npm install
npm run db:up
npm run db:migrate
npm run db:generate
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | yes | Postgres / Neon connection |
| `AUTH_SECRET` | yes | Auth.js secret |
| `AUTH_GITHUB_ID` / `AUTH_GITHUB_SECRET` | yes | GitHub OAuth |
| `AUTH_URL` | prod | Canonical HTTPS origin for Auth.js |
| `NEXT_PUBLIC_APP_URL` | yes | Public app origin (origin checks + OAuth return) |
| `AI_PROVIDER_API_KEY` | yes | Embeddings + chat |
| `AI_PROVIDER_BASE_URL` | no | OpenAI-compatible base URL |
| `AI_CHAT_MODEL` / `AI_EMBEDDING_MODEL` / `AI_EMBEDDING_DIMENSIONS` | no | Defaults `gpt-4o-mini` / `text-embedding-3-small` / `1536` |
| `STORAGE_DRIVER` | yes | `local` (dev) or `s3` (prod R2) |
| `S3_*` | prod | R2 bucket, endpoint, keys |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | prod | Shared rate limits |
| `CHAT_RATE_LIMIT_PER_MINUTE` / `UPLOAD_RATE_LIMIT_PER_MINUTE` | no | Defaults 20 / 10 |

Full deployment walkthrough: [`docs/deployment.md`](docs/deployment.md). Security notes: [`docs/security.md`](docs/security.md).

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `start` | Production build / serve |
| `npm run lint` / `typecheck` / `test` | Quality gates |
| `npm run test:e2e` | Playwright public-route journeys |
| `npm run test:live-ai` | Live provider smoke (set `LIVE_AI_SMOKE=1`) |
| `npm run db:up` / `db:migrate` / `db:generate` | Local Postgres + Prisma |

## Testing

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

Optional browser E2E (install browsers once with `npx playwright install chromium`):

```bash
npm run test:e2e
```

Optional live AI verification (real provider spend):

```bash
# Windows PowerShell
$env:LIVE_AI_SMOKE="1"; npm run test:live-ai

# macOS / Linux
LIVE_AI_SMOKE=1 npm run test:live-ai
```

## Deployment (summary)

1. Provision Neon with pgvector → set `DATABASE_URL` → `prisma migrate deploy`
2. Provision private R2 bucket → set `STORAGE_DRIVER=s3` and `S3_*`
3. Provision Upstash Redis → set REST URL/token
4. Configure GitHub OAuth callback to `https://<host>/api/auth/callback/github`
5. Set AI provider key with available credits
6. Deploy to Vercel and run the verification checklist in `docs/deployment.md`

## Limitations

- Prompt injection from documents is mitigated, not eliminated
- Ingestion uses Next.js `after()`, not a durable queue
- Live AI tests are opt-in and require provider credits
- Portfolio screenshots / live demo URL are not bundled; add after you deploy

## Docs index

- [`docs/architecture.md`](docs/architecture.md)
- [`docs/data-model.md`](docs/data-model.md)
- [`docs/api-contracts.md`](docs/api-contracts.md)
- [`docs/rag-pipeline.md`](docs/rag-pipeline.md)
- [`docs/security.md`](docs/security.md)
- [`docs/deployment.md`](docs/deployment.md)
- [`docs/decisions.md`](docs/decisions.md)
- [`docs/implementation-roadmap.md`](docs/implementation-roadmap.md)
