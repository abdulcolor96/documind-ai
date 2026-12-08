# DocuMind AI

**Live demo:** [https://documind-ai-rouge.vercel.app](https://documind-ai-rouge.vercel.app)

AI-powered document management and chat SaaS. Sign in with GitHub or email/password, try the shared read-only demo workspace, upload documents, organize them into collections, and ask grounded questions with streaming answers and source citations.

Built as a Next.js modular monolith on **Vercel**, **Neon PostgreSQL** (pgvector), and **Backblaze B2**.

## Current availability

Until OpenAI billing is enabled on the live deployment:

- **Document upload and management are operational** — upload files, organize collections, and browse documents.
- **AI embedding and live RAG chat require an active OpenAI API key with available billing** — without a funded key, new documents may not reach `ready`, and live chat will not return model answers. The shared demo still exposes saved example conversations for citation UX review.

## Features

- **Authentication** — Auth.js database sessions with GitHub OAuth, email/password (Argon2id), and a shared read-only demo workspace
- **Dashboard** — workspace overview: document counts, processing status, recent activity
- **Document upload** — PDF, DOCX, and TXT with server-side extraction, chunking, and status lifecycle
- **Collections** — group documents for scoped organization and retrieval
- **Object storage** — private document bytes in Backblaze B2 (S3-compatible API); local filesystem in development
- **Neon PostgreSQL + pgvector** — relational data plus vector embeddings for similarity search
- **RAG chat** — embeddings, scoped retrieval, streaming responses, and citation-backed answers (requires funded OpenAI API access)
- **Hardening** — in-memory rate limiting (per app instance), ownership checks, security headers

## Stack

| Layer | Choices |
| --- | --- |
| App | Next.js 16 · React 19 · TypeScript · Tailwind 4 · shadcn/ui |
| Auth | Auth.js (GitHub + email/password + demo) + Prisma adapter |
| Data | Prisma 7 · `@prisma/adapter-pg` · Neon PostgreSQL · pgvector |
| AI | AI SDK 7 · `@ai-sdk/openai` (OpenAI-compatible chat + embeddings) |
| Storage | Backblaze B2 via S3 API (`STORAGE_DRIVER=s3`) · local disk in dev |
| Limits | In-memory sliding windows (per application instance) |
| Quality | Vitest · Playwright (public-route E2E) |

## Architecture

```mermaid
flowchart TB
  Browser --> Next["Next.js App Router"]
  Next --> Auth["Auth.js + GitHub / Email / Demo"]
  Next --> Dom["Documents · Collections · Chat"]
  Dom --> Neon["Neon Postgres + pgvector"]
  Dom --> B2["Backblaze B2"]
  Dom --> AI["OpenAI-compatible APIs"]
```

**Document processing and chat flow:** Authenticated upload → extraction and chunking → embeddings in pgvector → semantic retrieval → streaming answers with citations.

## Local setup

### Prerequisites

- Node.js 22+
- Docker Desktop (local Postgres with pgvector on `127.0.0.1:5433`)
- GitHub OAuth App (callback `http://localhost:3000/api/auth/callback/github`)
- OpenAI-compatible API key with **available billing / credit balance** (required for embeddings and live RAG chat)

### Steps

```bash
cp .env.example .env
# fill AUTH_*, AI_PROVIDER_API_KEY, and other values from .env.example

npm install
npm run db:up
npm run db:migrate
npm run db:generate
npm run db:seed-demo
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

`npm install` runs `prisma generate` via `postinstall`. Use **Try Demo Workspace** on the sign-in page after seeding.

## Environment variables

Copy [`.env.example`](.env.example) and set values for your environment:

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | yes | Postgres / Neon (pooled URL for app runtime) |
| `DATABASE_URL_UNPOOLED` | Neon | Direct URL for Prisma migrate / schema tooling |
| `AUTH_SECRET` | yes | Auth.js secret |
| `AUTH_GITHUB_ID` / `AUTH_GITHUB_SECRET` | for GitHub | GitHub OAuth (email/password and demo work without these) |
| `AUTH_URL` | prod | Canonical HTTPS origin for Auth.js |
| `NEXT_PUBLIC_APP_URL` | yes | Public app origin (origin checks + OAuth return) |
| `AI_PROVIDER_API_KEY` | for AI | Active OpenAI API key **with billing enabled** for embeddings and live RAG chat; document upload/management work without it |
| `AI_PROVIDER_BASE_URL` | no | OpenAI-compatible base URL |
| `AI_CHAT_MODEL` / `AI_EMBEDDING_MODEL` / `AI_EMBEDDING_DIMENSIONS` | no | Defaults `gpt-4o-mini` / `text-embedding-3-small` / `1536` |
| `STORAGE_DRIVER` | yes | `local` (dev) or `s3` (prod B2) |
| `S3_BUCKET` / `S3_REGION` / `S3_ENDPOINT` / `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` | prod | Backblaze B2 S3-compatible credentials |
| `CHAT_RATE_LIMIT_PER_MINUTE` / `UPLOAD_RATE_LIMIT_PER_MINUTE` | no | Defaults 20 / 10 |
| `AUTH_LOGIN_LIMIT_PER_MINUTE` / `AUTH_REGISTER_LIMIT_PER_MINUTE` / `AUTH_DEMO_LIMIT_PER_MINUTE` | no | Defaults 10 / 5 / 5 (in-memory per instance) |

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `start` | Production build / serve |
| `npm run lint` / `typecheck` / `test` | Quality gates |
| `npm run test:e2e` | Playwright public-route journeys |
| `npm run test:live-ai` | Live provider smoke (set `LIVE_AI_SMOKE=1`) |
| `npm run db:up` / `db:migrate` / `db:generate` / `db:seed-demo` | Local Postgres + Prisma + shared demo workspace |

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
| **GitHub OAuth** | Sign-in (`/api/auth/callback/github`) |

See [docs/deployment.md](docs/deployment.md) for setup details. Rate limits are in-memory per application instance and are not distributed across serverless isolates.
