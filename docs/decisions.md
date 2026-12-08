# DocuMind AI — Architecture Decisions

**Status:** Approved  
**Date:** 2026-12-04  
**Last updated:** 2026-12-04 (post-review approvals applied)

## Inspection summary

| Check | Result |
| --- | --- |
| Project type | **New / greenfield** |
| Existing app | No — only `README.md` and `docs/*` prompt pack |
| Package manager | **npm** (available); no lockfile yet |
| Node | **v22.23.1** (compatible with AI SDK 7’s Node 22+ requirement) |
| Git | **Not a repository yet** |
| Working code to preserve | None |

Official docs consulted at planning time: Next.js 16.x release notes, AI SDK App Router / `useChat` / `streamText` references (v5 migration + v7 guidance), Prisma pgvector extension guidance, Auth.js v5 + Prisma adapter, unpdf vs pdf-parse comparison.

---

## Approved decisions

### D1 — Application shape
**Decision:** Modular monolith on Next.js App Router.  
**Why:** Matches portfolio scope, deploy simplicity, and the prompt pack.

### D2 — Framework and UI
**Decision:** Next.js **16.x**, React 19, TypeScript, Tailwind CSS, shadcn/ui.  
**Why:** Current stable Next line; App Router-first Auth.js and AI SDK examples; shadcn fits compact SaaS UI.

### D3 — AI SDK major version
**Decision:** Vercel AI SDK **7** — packages `ai@^7` and `@ai-sdk/react@^4`.  
**Implementation gate:** Before writing chat code, record installed versions and verify current official APIs for `streamText`, UI message streams, and `useChat` / transports / `message.parts`. Do not copy SDK 4 or mismatched major examples.  
**Why:** Latest major; Node 22 aligns with the environment.

### D4 — Model provider
**Decision:** OpenAI-compatible provider via `@ai-sdk/openai`, isolated behind `server/chat/provider` and `server/embeddings`.  
**Defaults:** chat `gpt-4o-mini`; embeddings `text-embedding-3-small` at **1536** dimensions.  
**Why:** Cheap enough for demos, well supported, easy to swap base URL later.

### D5 — Auth (approved)
**Decision:** Auth.js (`next-auth` v5) with `@auth/prisma-adapter`, **database sessions**, HttpOnly cookies, **GitHub OAuth only**.  
**Rejected for MVP:** Credentials / email-password provider — Auth.js Credentials typically requires JWT sessions, which conflicts with the database-session + Prisma adapter approach.  
**Deferred:** Email/password authentication (tracked under deferred features).  
**Authorization:** Route gating alone is insufficient — every service uses `requireUser` + ownership filters.

### D6 — Database and vectors (approved + recorded)
**Decision:** Neon PostgreSQL + pgvector (local Docker: `pgvector/pgvector:pg16` on host port **5433**). Prisma **ORM 7.10** with `@prisma/adapter-pg`.  
**Vector implementation (chosen):** Traditional `Unsupported("vector(1536)")` + parameterized SQL + HNSW index in SQL migration.  
**Why not Prisma 8 pgvector extension yet:** Official Auth.js Prisma guide still targets Prisma ORM 7; `@auth/prisma-adapter` requires Prisma Client, which Prisma ORM 8 replaces with `@prisma/orm-postgres`. Revisit when the Auth.js adapter documents Prisma 8 support.  
**Retrieval math (fixed):** compute `similarity = 1 - cosine_distance`, then apply `RETRIEVAL_MIN_SCORE`. Enforce `user_id` and scoped `document_id` filters **in SQL**.

### D7 — File parsers
**Decision:**
- PDF: **unpdf** (per-page text, no native addons, Node runtime)
- DOCX: **mammoth**
- TXT: native UTF-8 with validation  
**OCR:** Out of scope; scanned PDFs fail with an actionable “no extractable text” error.

### D8 — Object storage and hosting (approved)
**Decision:**
- **App:** Vercel (Node.js runtime for parse/ingest; not Edge for PDF/DOCX)
- **Database:** Neon PostgreSQL with pgvector
- **Files:** `StorageAdapter` — local FS in development; **S3-compatible** object storage in production  
**Original reference option:** Cloudflare R2 (same `STORAGE_DRIVER=s3` / `S3_*` contract).  
**Current portfolio deployment:** **Backblaze B2** (keyID → `S3_ACCESS_KEY_ID`, applicationKey → `S3_SECRET_ACCESS_KEY`).  
File bytes never in Postgres.

### D9 — Ingestion execution (approved)
**Decision:** After upload returns `201` with durable `processing` status, schedule work with Next.js **`after()`**. Idempotent retry clears chunks then re-embeds. Failures persist `failed` + safe error codes.  
**Explicit limitation:** `after()` is **not** a durable job queue. It does not survive crashes, redeploys mid-run, or hosts that stop work when the invocation ends; duration is capped by platform limits.  
**Mitigations:** file-size / quota caps; persistent status; clear UI failure/retry. Introduce a real queue only if measured failures require it.

### D10 — Retrieval (approved)
**Decision:** Embed query → SQL cosine distance search filtered by owner + scoped document IDs → `similarity = 1 - cosine_distance` → min similarity + top-K / context budget → grounded `streamText`. Citations from the retrieval set only.  
**Abstention:** If no chunk passes the threshold, state that the selected documents lack enough evidence.

### D11 — Conversation document scope (approved)
**Decision:** Persist scope in `ConversationDocument`. Scope may be set at creation; it **locks after the first message**. Changing documents requires a **new conversation**.  
**Why:** Prevents mid-thread grounding drift and simplifies authorization.

### D12 — Chat history security (approved)
**Decision:** Never trust arbitrary client-supplied conversation history. Validate only the latest user message; load prior turns from the authenticated user’s database conversation.  
**Why:** Prevents prompt tampering and forged context.

### D13 — Chunking (approved)
**Decision:** Token-aware chunking. Defaults: **800** tokens size, **120** tokens overlap. Both configurable via `CHUNK_SIZE_TOKENS` / `CHUNK_OVERLAP_TOKENS`.

### D14 — Upload limits (approved)
**Decision:**
- **10 MB** per file (`MAX_UPLOAD_BYTES`)
- **50** documents per user (`MAX_DOCUMENTS_PER_USER`)
- Configurable **total storage quota** (`MAX_STORAGE_BYTES_PER_USER`) enforced as sum of owned document `byteSize`

### D15 — Rate limiting
**Decision:** Application-level limiter on upload, retry/ingest, and chat (per user). DB counters or small helper first; Upstash optional if multi-instance production needs it.

### D16 — Themes
**Decision:** Light + dark via next-themes / shadcn tokens if it does not delay phase 1. Default light for screenshots.

### D17 — Package manager and repo
**Decision:** npm. Initialize Git when phase 1 starts unless the user directs otherwise.

### D18 — Duplicate uploads
**Decision:** Allow duplicates; store `checksumSha256` for integrity. No MVP dedup block.

### D19 — Production rate limiting
**Decision:** Upstash Redis REST (`@upstash/ratelimit` + `@upstash/redis`) with sliding windows keyed by authenticated user (and optionally IP). In-process Map fallback when Upstash env vars are unset for local development.  
**Why:** Vercel serverless isolates do not share memory; Phase 4’s in-memory limiter was insufficient for production.

### D20 — Session JSON allowlist
**Decision:** Auth.js `session` callback returns only `{ expires, user: { id, name, email, image } }`.  
**Why:** Prisma adapter sessions include `sessionToken`; exposing it in `/api/auth/session` would give JavaScript a reusable bearer credential.

---

## Open items (non-blocking)

1. **Git remote:** Local `git init` in phase 1 is fine; create GitHub/Cursor remote when the user asks.
2. **Exact `MAX_STORAGE_BYTES_PER_USER` default:** Propose **250 MB** (50 × 10 MB worst case ceiling is higher; 250 MB keeps demos bounded) — confirm at env scaffold time if a different number is preferred.
3. ~~**Prisma vector path**~~ — recorded in D6 (Prisma 7 + `Unsupported("vector")`).

---

## Risks

| Risk | Impact | Mitigation |
| --- | --- | --- |
| AI SDK API drift | Broken chat phase | Pin versions; re-read installed docs before phase 4 |
| `after()` duration / interruption | Stuck `processing` or incomplete ingest | Quotas; durable status; idempotent retry; optional future queue |
| Scanned PDFs | Empty extraction | Clear failure; OCR deferred |
| Prompt injection via documents | Misleading answers | Untrusted-context instructions; no tooling; honest limitation docs |
| Client history tampering | Prompt injection / forged context | DB-only history (D12) |
| Vector SQL mistakes | Cross-user leakage | Ownership predicates in SQL; similarity formula tests |
| Auth.js upgrade churn | Adapter/session breaks | Pin version; follow Auth.js Next.js + Prisma guide |
| Cost of embeddings/chat | Surprise bills | Small models; rate limits; quotas |

## Deferred features

- Email/password (Credentials) authentication  
- Public sharing links  
- Team workspaces / RBAC  
- OCR  
- Billing  
- Fine-tuning  
- Agents / web search  
- Hybrid lexical + vector retrieval  
- Durable background job queue (Redis/BullMQ or equivalent)  

---

## Exact next prompt

Planning is approved. Next:

**`docs/01-FOUNDATION-AND-APP-SCAFFOLD.md`**

Do not install packages or generate application code until that phase is started deliberately.
