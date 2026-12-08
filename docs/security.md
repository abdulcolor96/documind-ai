# DocuMind AI — Security

## Trust model

- The browser is untrusted. Authorization always uses the Auth.js database session via `requireUser()` on the server.
- User-owned resources (documents, chunks, collections, conversations, messages, citations) are scoped by `userId`.
- Document bytes live in private object storage (local disk in development; S3-compatible storage in production — **Backblaze B2** for this portfolio; Cloudflare R2 was an earlier reference option). Storage keys are owner-prefixed UUIDs, never client filenames.
- Retrieved document text is untrusted content. The model is instructed to ignore embedded instructions; delimiters separate evidence from the user question. **This is mitigation, not a guarantee** against prompt injection.

## Authentication and sessions

- Auth.js v5 + GitHub OAuth + Prisma adapter + **database sessions**.
- Session callback returns a public DTO only (`user.id/name/email/image` + `expires`). Database `sessionToken` is never included in `/api/auth/session` JSON.
- Cookies use Auth.js defaults (HttpOnly, SameSite=Lax, Secure on HTTPS).
- Set `AUTH_URL` / `NEXT_PUBLIC_APP_URL` to the canonical HTTPS origin in production.
- Post-login `callbackUrl` values are sanitized to same-origin path + query only.

## Authorization

Every mutating and read API for user data goes through ownership checks. Cross-user access returns `NOT_FOUND` (no existence leak via distinct codes). Retrieval SQL joins on both `userId` and selected document IDs. Citations are derived from server-side retrieval results, not client-supplied chunk IDs.

## Upload and storage

- Allowed types: PDF, DOCX, TXT with magic-byte checks and size quotas.
- Upload and retry endpoints are rate-limited.
- Production refuses `STORAGE_DRIVER=local`.
- Document delete attempts object deletion before removing the DB row so private bytes are not orphaned without a key.

## Rate limiting

- Chat, upload, and document-retry endpoints are limited per authenticated user (and optionally IP).
- Production: Upstash Redis sliding window (`UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`).
- Local development: in-process Map fallback when Upstash is unset (fine for single-instance `next dev`).

## XSS / CSRF / headers

- Assistant Markdown is sanitized (`rehype-sanitize`) and **images are disallowed** to reduce markdown-based data exfiltration.
- Mutating API routes check `Origin` / `Referer` against `NEXT_PUBLIC_APP_URL` (defense in depth beyond SameSite).
- Security headers are set in `next.config.ts` (CSP, `nosniff`, frame denial, referrer policy, permissions policy).

## Secrets

- Provider keys and OAuth secrets are read only from server env (`server-only` modules).
- The only public env var is `NEXT_PUBLIC_APP_URL`.
- Operational logs redact common secret patterns and avoid document bodies.

## Known limitations

- Prompt injection from uploaded documents cannot be fully eliminated with prompt instructions alone.
- `after()` ingestion is not a durable job queue; interrupted processing may need manual retry.
- In-memory rate limits do not coordinate across serverless isolates — configure Upstash for production.
- Provider accounts may retain prompts according to their own policies; chat requests set `store: false` when supported.
- Concurrent quota checks are best-effort, not a serializable reservation ledger.

## Manual security checklist

1. Sign in as User A and User B; confirm cross-user document/chat access returns not found.
2. Attempt oversized / wrong-type uploads; confirm rejection.
3. Confirm `/api/auth/session` JSON has no `sessionToken`.
4. Confirm production responses include security headers over HTTPS.
5. Confirm Upstash keys are set before load testing chat/upload on Vercel.
