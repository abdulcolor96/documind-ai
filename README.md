# DocuMind AI

**Live demo:** [https://documind-ai-rouge.vercel.app](https://documind-ai-rouge.vercel.app)

AI-powered document management and chat SaaS. Sign in with GitHub, upload documents, organize them into collections, and ask grounded questions with streaming answers and source citations.

Built as a Next.js modular monolith on **Vercel**, **Neon PostgreSQL** (pgvector), and **Backblaze B2**.

## Features

- **GitHub authentication** — Auth.js OAuth with database sessions and per-user ownership isolation
- **Dashboard** — workspace overview: document counts, processing status, recent activity
- **Document upload** — PDF, DOCX, and TXT with server-side extraction, chunking, and status lifecycle
- **Collections** — group documents for scoped organization and retrieval
- **Object storage** — private document bytes in Backblaze B2 (S3-compatible API); local filesystem in development
- **Neon PostgreSQL + pgvector** — relational data plus vector embeddings for similarity search
- **RAG chat** — embeddings, scoped retrieval, streaming responses, and citation-backed answers
- **Hardening** — rate limiting (Upstash in production), ownership checks, security headers

## Stack

| Layer | Choices |
| --- | --- |
| App | Next.js 16 · React 19 · TypeScript · Tailwind 4 · shadcn/ui |
| Auth | Auth.js (GitHub OAuth) + Prisma adapter |
| Data | Prisma 7 · `@prisma/adapter-pg` · Neon PostgreSQL · pgvector |
| AI | AI SDK 7 · `@ai-sdk/openai` (OpenAI-compatible chat + embeddings) |
| Storage | Backblaze B2 via S3 API (`STORAGE_DRIVER=s3`) · local disk in dev |
| Limits | Upstash Redis (production) · in-process fallback locally |
| Quality | Vitest · Playwright (public-route E2E) |

## Architecture

```mermaid
flowchart TB
  Browser --> Next["Next.js App Router"]
  Next --> Auth["Auth.js + GitHub"]
  Next --> Dom["Documents · Collections · Chat"]
  Dom --> Neon["Neon Postgres + pgvector"]
  Dom --> B2["Backblaze B2"]
  Dom --> AI["OpenAI-compatible APIs"]
  Next --> Upstash["Upstash Redis rate limits"]
```

**Document processing and chat flow:** Authenticated upload → extraction and chunking → embeddings in pgvector → semantic retrieval → streaming answers with citations.

## Local setup

### Prerequisites

- Node.js 22+
- Docker Desktop (local Postgres with pgvector on `127.0.0.1:5433`)
- GitHub OAuth App (callback `http://localhost:3000/api/auth/callback/github`)
- OpenAI-compatible API key with available credit balance

### Steps

```bash
cp .env.example .env
# fill AUTH_*, AI_PROVIDER_API_KEY, and other values from .env.example

npm install
npm run db:up
npm run db:migrate
npm run db:generate
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

`npm install` runs `prisma generate` via `postinstall`.

## Environment variables

Copy [`.env.example`](.env.example) and set values for your environment:

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | yes | Postgres / Neon (pooled URL for app runtime) |
| `DATABASE_URL_UNPOOLED` | Neon | Direct URL for Prisma migrate / schema tooling |
| `AUTH_SECRET` | yes | Auth.js secret |
| `AUTH_GITHUB_ID` / `AUTH_GITHUB_SECRET` | yes | GitHub OAuth |
| `AUTH_URL` | prod | Canonical HTTPS origin for Auth.js |
| `NEXT_PUBLIC_APP_URL` | yes | Public app origin (origin checks + OAuth return) |
| `AI_PROVIDER_API_KEY` | yes | Requires an active OpenAI API credit balance for embeddings and chat |
| `AI_PROVIDER_BASE_URL` | no | OpenAI-compatible base URL |
| `AI_CHAT_MODEL` / `AI_EMBEDDING_MODEL` / `AI_EMBEDDING_DIMENSIONS` | no | Defaults `gpt-4o-mini` / `text-embedding-3-small` / `1536` |
| `STORAGE_DRIVER` | yes | `local` (dev) or `s3` (prod B2) |
| `S3_BUCKET` / `S3_REGION` / `S3_ENDPOINT` / `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` | prod | Backblaze B2 S3-compatible credentials |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | prod | Shared rate limits |
| `CHAT_RATE_LIMIT_PER_MINUTE` / `UPLOAD_RATE_LIMIT_PER_MINUTE` | no | Defaults 20 / 10 |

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

## Deployment

| Service | Role |
| --- | --- |
| **Vercel** | Next.js hosting and production builds |
| **Neon** | PostgreSQL + pgvector |
| **Backblaze B2** | Private object storage (`STORAGE_DRIVER=s3`) |
| **Upstash Redis** | Shared rate limits |
| **GitHub OAuth** | Sign-in (`/api/auth/callback/github`) |
