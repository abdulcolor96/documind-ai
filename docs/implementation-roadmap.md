# DocuMind AI — Implementation Roadmap

**Status:** Approved  
**Method:** Execute prompt-pack phases `01` → `06` one at a time. Checkpoint after each verified phase. Do not implement later phases early. Follow approved decisions in `docs/decisions.md`.

## Current baseline

| Item | State |
| --- | --- |
| Application code | None |
| `package.json` | Missing |
| Git | Not initialized |
| Docs | Prompt pack `00`–`06` + `CURSOR-RULES.md` + approved planning set |
| Node / npm | `v22.23.1` / `10.9.8` |
| Hosting targets | Vercel + Neon (pgvector) + S3-compatible storage (planned R2; portfolio deploy: Backblaze B2) |

## Phase 0 — Architecture

**Prompt:** `docs/00-PROJECT-PLAN-AND-ARCHITECTURE.md`  
**Deliverables:** `architecture.md`, `data-model.md`, `api-contracts.md`, `implementation-roadmap.md`, `decisions.md`  
**Exit:** Decisions approved (this document set). **No application code.**

---

## Phase 1 — Foundation and app scaffold

**Prompt:** `docs/01-FOUNDATION-AND-APP-SCAFFOLD.md`

1. `git init` (unless user declines) and `create-next-app` with TypeScript, App Router, Tailwind, ESLint.
2. Add shadcn/ui, app shell (sidebar, top bar, content), theme tokens.
3. Routes with empty states: dashboard, documents, collections, chat, GitHub sign-in page.
4. Folder layout: `app/`, `components/`, `features/`, `lib/`, `server/`, `prisma/`.
5. Zod env module + `.env.example` including approved limit/chunk/hosting variable names (no Credentials auth vars).
6. Lint, type-check, format scripts; README setup notes.
7. **Verify:** `npm run lint`, `npm run typecheck`, `npm run build`, `npm run dev` starts.

**Out of scope:** Real auth, DB, upload, AI.

---

## Phase 2 — Database, auth, ownership

**Prompt:** `docs/02-DATABASE-AUTH-AND-OWNERSHIP.md`

1. Provision **Neon** Postgres with pgvector; configure `DATABASE_URL`.
2. Compare stable Prisma pgvector extension vs `Unsupported("vector")` + parameterized SQL; record the choice in `decisions.md`.
3. Prisma schema for Auth.js models + collections/documents/chunks/conversations/messages/sources (`scopeLockedAt`, no `passwordHash`).
4. Auth.js v5 + Prisma adapter + **GitHub OAuth** + **database sessions** only (no Credentials).
5. `requireUser`; protect `(app)` routes.
6. CRUD services/APIs for collections, document metadata, conversations with **immutable scope after first message**.
7. Tests: User A cannot read/mutate User B resources; scope lock behavior.
8. **Verify:** migrate, lint, type-check, tests.

**Out of scope:** Parsing, embeddings, chat streaming.

---

## Phase 3 — Upload and ingestion

**Prompt:** `docs/03-DOCUMENT-UPLOAD-AND-INGESTION.md`

1. Storage adapter: local FS (dev) + S3-compatible (prod; planned against R2, portfolio uses Backblaze B2).
2. Upload API with validation; enforce **10 MB** / file, **50** docs / user, **`MAX_STORAGE_BYTES_PER_USER`**.
3. Extractors: unpdf / mammoth / TXT.
4. **Token-aware** chunking (default **800** / overlap **120**) + embeddings + pgvector persistence.
5. Schedule processing with `after()`; document duration limits; durable `processing`/`ready`/`failed`; idempotent retry — **do not treat `after()` as a job queue**.
6. Tests for validation, quotas, empty/corrupt files, idempotent retry, ownership.
7. **Verify:** sample PDF/DOCX/TXT reach `ready` with chunk counts.

**Out of scope:** Chat UI grounding (stub interfaces only if needed).

---

## Phase 4 — RAG retrieval and streaming chat

**Prompt:** `docs/04-RAG-RETRIEVAL-AND-STREAMING-CHAT.md`

1. Record installed `ai` / `@ai-sdk/react` / provider versions; re-read matching official docs for `streamText`, UI streams, `useChat`.
2. Retrieval: SQL ownership + document scope filters; `similarity = 1 - cosine_distance`; then min score / top-K.
3. Chat route: validate latest user message only; load history from DB; locked conversation scope; grounded stream + citation persistence.
4. UI: changing documents requires a new conversation; abort/error handling; safe Markdown.
5. Tests: cross-user denial, history not client-trusted, abstention, citation mapping, injection-as-untrusted-context, scope lock.
6. **Verify:** E2E question against a known sample document with correct page citation when available.

---

## Phase 5 — Product UI / UX

**Prompt:** `docs/05-PRODUCT-UI-AND-USER-EXPERIENCE.md`

1. Polish shell, dashboard (real counts/quota hints), documents, collections, chat workspace.
2. Source panel, processing states, empty/error/retry flows; clear “new chat to change documents” UX.
3. Responsive + keyboard/focus accessibility.
4. **Verify:** full user journey on desktop and mobile widths. No mock backend data.

---

## Phase 6 — Security, testing, deployment docs

**Prompt:** `docs/06-SECURITY-TESTING-AND-DEPLOYMENT.md`  
**Status:** Implemented in-repo (2026-12-07). Deploy only with explicit user approval.

1. Security pass (authz, DB history trust boundary, uploads/quotas, rate limits, secrets, Markdown, prompt-injection limits, `after()` failure modes).
2. Expand automated tests + CI workflow.
3. Deployment docs for **Vercel + Neon + S3-compatible storage** (portfolio: **Backblaze B2**; R2 remains a reference option).
4. Update README, architecture, security, rag-pipeline, deployment docs.
5. Portfolio screenshots and honest limitations (including no durable ingest queue; no email/password).
6. **Verify:** all checks run and reported; deploy only with explicit approval.

---

## Dependency install order (when coding starts)

Phase 1 core → Phase 2 Prisma/Auth (GitHub) → Phase 3 parsers/storage/embeddings → Phase 4 `ai` / `@ai-sdk/react` / provider after version verification.

## Checkpoint discipline

After each phase:
- Run the phase verification commands.
- Summarize changed files, limitations, and the **exact next prompt**.
- Do not start the next prompt until the user confirms.

## Deferred after MVP

- Email/password authentication  
- OCR for scanned PDFs  
- Durable background job queue (Redis/BullMQ or equivalent)  
- Team workspaces / sharing links  
- Billing  
- Hybrid BM25 + vector retrieval  
- Multi-provider model router UI  
