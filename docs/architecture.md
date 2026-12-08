# DocuMind AI — Architecture

**Status:** Implemented (Phases 1–6)  
**Runtime target:** Node.js 22+, npm, Next.js 16 App Router modular monolith.  
**Hosting target:** Vercel + Neon (pgvector) + Backblaze B2 (S3-compatible) + Upstash Redis.  
*(Earlier planning referenced Cloudflare R2; the portfolio deployment uses B2 with the same `StorageAdapter` / `S3_*` env contract.)*

## Product architecture

DocuMind AI is a modular monolith: one Next.js App Router application that owns UI, API routes, domain services, persistence and provider integrations. Modules talk through typed server-side interfaces; the browser never holds secrets or performs authorization.

### Module map

| Module | Responsibility |
| --- | --- |
| `auth` | Auth.js GitHub OAuth, database sessions, `requireUser`, route protection |
| `users` | User profile reads; ownership identity |
| `collections` | Folder CRUD and document membership |
| `documents` | Upload metadata, status, quotas, delete, library queries |
| `storage` | File bytes via adapter (local / S3-compatible; prod: Backblaze B2) |
| `ingestion` | Extract → normalize → chunk → embed → persist |
| `embeddings` | Provider-isolated embedding client + batching |
| `retrieval` | Scoped vector search + similarity threshold + context budget |
| `chat` | Prompt assembly from DB history, streaming generation, citations |
| `conversations` | Immutable document scope after first message; history; rename/delete |
| `observability` | Structured logs, safe error codes (no secrets/content) |

### Suggested repository layout

```text
documind-ai/
├── app/                      # Next.js App Router (UI + route handlers)
│   ├── (auth)/               # sign-in (GitHub OAuth)
│   ├── (app)/                # authenticated workspace shell
│   │   ├── dashboard/
│   │   ├── documents/
│   │   ├── collections/
│   │   └── chat/
│   └── api/                  # HTTP boundaries (auth, upload, chat, health)
├── components/               # shared UI (shadcn + app shell)
├── features/                 # domain UI (documents, chat, collections)
├── server/                   # server-only domain services
│   ├── auth/
│   ├── documents/
│   ├── collections/
│   ├── ingestion/
│   ├── embeddings/
│   ├── retrieval/
│   ├── chat/
│   ├── conversations/
│   └── storage/
├── lib/                      # env, prisma client, validators, utils
├── prisma/                   # schema + migrations
├── docs/
└── public/
```

Adjust only if `create-next-app` conventions or Auth.js placement require a root `auth.ts`; keep server-only code out of client bundles (`import "server-only"`).

## System diagram

```mermaid
flowchart TB
  subgraph Client["Browser"]
    UI["App Router UI<br/>useChat · upload · library"]
  end

  subgraph Next["Next.js modular monolith"]
    API["Route handlers / server actions"]
    Auth["auth · GitHub OAuth · DB sessions"]
    Dom["documents · collections · conversations"]
    Ing["ingestion via after()"]
    Ret["retrieval"]
    Chat["chat · DB history · citations"]
    Store["storage adapter"]
  end

  subgraph Data["Neon PostgreSQL + pgvector"]
    Rel["Users · Docs · Chunks · Conversations"]
    Vec["DocumentChunk.embedding"]
  end

  subgraph Providers["Server-only providers"]
    LLM["OpenAI-compatible chat"]
    Emb["Embedding model"]
    Obj["Local FS / S3-compatible (B2)"]
  end

  UI --> API
  API --> Auth
  API --> Dom
  API --> Chat
  Dom --> Store
  Dom --> Ing
  Ing --> Emb
  Ing --> Rel
  Ing --> Vec
  Chat --> Ret
  Ret --> Emb
  Ret --> Vec
  Chat --> LLM
  Store --> Obj
  Dom --> Rel
  Chat --> Rel
```

## RAG sequence

```mermaid
sequenceDiagram
  actor U as User
  participant UI as Chat UI
  participant API as POST /api/chat
  participant Auth as requireUser
  participant Ret as retrieval
  participant Emb as embeddings
  participant DB as Neon+pgvector
  participant LLM as streamText

  U->>UI: Ask question
  UI->>API: conversationId + latest user message only
  API->>Auth: validate session
  Auth-->>API: userId
  API->>DB: load conversation + locked document scope (owner check)
  API->>DB: validate/persist latest user message; load prior messages from DB
  Note over API: Never trust client-supplied history
  API->>Emb: embed latest question
  Emb-->>API: query vector
  API->>Ret: topK search (userId + scoped documentIds in SQL)
  Ret->>DB: parameterized cosine distance; similarity = 1 - distance
  DB-->>Ret: chunks above min similarity
  Ret-->>API: bounded context + citation set
  API->>LLM: instructions + context + DB history
  LLM-->>UI: UI message stream
  API->>DB: persist assistant message + MessageSource rows
  UI->>U: answer + verified citations
```

## Request boundaries

- **UI / RSC:** load lists and details with ownership filters; never trust client-supplied user IDs.
- **Route handlers:** multipart upload, streaming chat, auth callbacks, health. Prefer route handlers for streaming and file bodies; use server actions for simple mutations when streaming is not required.
- **Domain services (`server/`):** pure business rules, DB access, provider calls. Called only from server code.
- **Persistence:** Prisma for relational CRUD. For vectors, choose at implementation time between the stable Prisma pgvector extension and `Unsupported("vector")` + parameterized SQL — based on current official docs and Auth.js/Prisma compatibility. Either path must keep ownership filters in SQL for retrieval.

## Stack (approved)

Confirm exact package versions at install time; verify AI SDK APIs against the installed versions before writing chat code. Do not copy older AI SDK examples.

| Layer | Choice | Notes |
| --- | --- | --- |
| Framework | Next.js **16.x** (App Router), React 19, TypeScript | Latest stable at planning: `16.5.0`. Node 22 matches AI SDK 7. |
| Package manager | **npm** | Already present on the machine. |
| UI | Tailwind CSS + **shadcn/ui** | Compact enterprise SaaS shell. |
| Validation | Zod | Env + request schemas. |
| Auth | **Auth.js** (`next-auth` v5) + `@auth/prisma-adapter` | **GitHub OAuth only** for MVP; **database sessions**. Email/password deferred. |
| ORM / DB | Prisma **7** + **Neon** PostgreSQL + **pgvector** | `Unsupported("vector(1536)")` + parameterized SQL (see decisions D6). Local Docker on port 5433. |
| AI | Vercel **AI SDK 7** (`ai@^7`, `@ai-sdk/react@^4`) | Re-verify installed versions and APIs before phase 4. Server: `streamText` + UI message stream. Client: `useChat` + `message.parts`. |
| LLM / embeddings | `@ai-sdk/openai` (OpenAI-compatible) | Isolated in `server/embeddings` and `server/chat/provider`. Defaults: `gpt-4o-mini`, `text-embedding-3-small` (1536 dims). |
| PDF | **unpdf** | Per-page text; no native deps; Node runtime. |
| DOCX | **mammoth** | Text + lightweight structure. |
| TXT | Node UTF-8 decode | Reject non-text encodings with a clear error. |
| Object storage | `StorageAdapter` | Local filesystem in development; **S3-compatible** object storage in production (**Backblaze B2** for this portfolio; Cloudflare R2 was an earlier reference option). |
| Markdown | `react-markdown` + strict rehype sanitization | No raw HTML from model output. |
| Rate limits | Simple DB/memory limiter first; Upstash optional for production | Applied to upload, embed/retry, chat. |

## Ingestion design

1. Authenticated upload validates extension, sniffed MIME/signature, per-file size (`MAX_UPLOAD_BYTES` = 10 MB), per-user document count (`MAX_DOCUMENTS_PER_USER` = 50), and configurable total storage quota (`MAX_STORAGE_BYTES_PER_USER`).
2. File written via storage adapter under a random key (`users/{userId}/{uuid}`).
3. Document row created with status `processing` (durable in Postgres).
4. Pipeline is scheduled with Next.js **`after()`** so the upload response can return quickly while work continues on the same invocation when the host allows it.
5. Extract → normalize → **token-aware chunk** (default **800** tokens, **120** overlap; both configurable) → batch embed with retries → persist chunks + vectors in one transactional phase where practical.
6. Status becomes `ready` only after embeddings are persisted; otherwise `failed` with a safe error code/message.
7. Retry deletes existing chunks for that document before re-embedding (**idempotent retry**).

### `after()` limitations (explicit)

`after()` is **not** a durable job queue. It does not survive process crashes, redeploys mid-run, or hosts that cut work when the request/invocation ends. Execution is bounded by the platform’s function duration and memory limits (e.g. Vercel serverless limits).

**MVP mitigations:** keep file-size and page/chunk caps conservative; persist `processing` / `ready` / `failed` in the database; surface failures in the UI; allow idempotent retry from `failed`. Introduce a real durable queue (Redis/BullMQ or equivalent) only if measured timeouts or interrupted runs require it — do not describe `after()` as that queue.

## Retrieval and chat design

1. Accept only `conversationId` plus the **latest user message** from the client. Ignore arbitrary client-supplied conversation history for prompting.
2. Load the conversation (owner-scoped). Document scope is **locked after the first message**; changing scope requires a **new conversation**.
3. Persist the validated latest user message; load prior messages from the database for the model context window.
4. Embed the latest question.
5. Vector search in SQL filtered by `user_id = $owner` and `document_id = ANY($scopedIds)`.
6. Compute **similarity = `1 - cosine_distance`**, then apply `RETRIEVAL_MIN_SCORE` and top-K / token budget. Drop chunks below the threshold.
7. Build instructions that: answer only from context; abstain if evidence is insufficient; treat document text as untrusted; never invent citations.
8. Stream with AI SDK 7 UI message protocol; attach citation metadata from the **retrieved set** only.
9. On successful completion, persist the assistant message and `MessageSource` rows. Do not mark aborted/interrupted streams as `complete`.

## Security posture (architecture-level)

- Ownership checks in every domain service.
- Chat history for generation comes from the authenticated user’s DB rows only.
- Secrets only in server env (never `NEXT_PUBLIC_` for keys).
- Parameterized vector SQL with ownership predicates in the query.
- Upload allowlist: `.pdf`, `.docx`, `.txt` + signature checks; size, count and storage quotas.
- Rate limits on expensive endpoints.
- Prompt-injection hardening in instructions; document residual risk.
- Safe Markdown rendering.

## Environment variables (names only)

```text
# App
NODE_ENV=
NEXT_PUBLIC_APP_URL=

# Database (Neon)
DATABASE_URL=

# Auth.js — GitHub OAuth + database sessions
AUTH_SECRET=
AUTH_GITHUB_ID=
AUTH_GITHUB_SECRET=

# AI (OpenAI-compatible)
AI_PROVIDER_BASE_URL=
AI_PROVIDER_API_KEY=
AI_CHAT_MODEL=
AI_EMBEDDING_MODEL=
AI_EMBEDDING_DIMENSIONS=

# Storage
STORAGE_DRIVER=local|s3
STORAGE_LOCAL_PATH=
S3_BUCKET=
S3_REGION=
S3_ENDPOINT=
S3_ACCESS_KEY_ID=
S3_SECRET_ACCESS_KEY=

# Limits (defaults documented in decisions.md)
MAX_UPLOAD_BYTES=
MAX_DOCUMENTS_PER_USER=
MAX_STORAGE_BYTES_PER_USER=
CHUNK_SIZE_TOKENS=
CHUNK_OVERLAP_TOKENS=
RETRIEVAL_TOP_K=
RETRIEVAL_MIN_SCORE=
CHAT_RATE_LIMIT_PER_MINUTE=
UPLOAD_RATE_LIMIT_PER_MINUTE=
```

Never commit real values. Ship `.env.example` with placeholders only.

## Deployment shape (approved defaults)

- **App:** Vercel (Node.js runtime for parse/ingest routes; not Edge for PDF/DOCX).
- **DB:** Neon PostgreSQL with pgvector.
- **Files:** S3-compatible object storage in production (**Backblaze B2** for this portfolio; R2 remains a compatible alternative). Local disk is development-only.

## Non-goals in this architecture

Public sharing, team workspaces, OCR, billing, fine-tuning, agents/web search, email/password auth, durable job queues — deferred per product scope.
