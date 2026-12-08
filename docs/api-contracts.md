# DocuMind AI — API Contracts

**Status:** Implemented (Phases 1–6)  
**Style:** REST-ish App Router handlers + a few server actions for simple mutations. All private endpoints require an authenticated Auth.js database session unless noted.

## Conventions

- **Auth:** Auth.js session cookie (GitHub OAuth + database sessions). Missing/invalid → `401`. Session JSON is a public DTO only (no `sessionToken`).
- **Ownership:** Every ID is resolved in a query scoped by `userId`. Cross-user IDs → `404` (not `403`) to avoid existence leaks.
- **Origin:** Mutating browser routes check `Origin`/`Referer` against `NEXT_PUBLIC_APP_URL` (production requires one of them).
- **Rate limits:** `POST /api/chat`, `POST /api/documents/upload`, and `POST /api/documents/[id]/retry` are limited per user with an in-memory sliding window (per application instance) → `429 RATE_LIMITED`.
- **Validation:** Zod at the boundary. Invalid body/query → `400` with `{ error: { code, message } }`.
- **Errors:** Stable `code` strings for UI; no stack traces or secrets in responses.
- **IDs:** `cuid` / `uuid` strings.
- **Streaming:** Chat uses AI SDK 7 UI message stream (`Content-Type` per SDK). Exact request/response helpers must match the **installed** package versions.

### Common error envelope

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "File type not allowed."
  }
}
```

Selected codes: `UNAUTHORIZED`, `NOT_FOUND`, `VALIDATION_ERROR`, `RATE_LIMITED`, `QUOTA_EXCEEDED`, `CONFLICT`, `SCOPE_LOCKED`, `INGESTION_FAILED`, `PROVIDER_ERROR`, `INTERNAL_ERROR`.

---

## Auth

### `GET|POST /api/auth/[...nextauth]`
Auth.js handlers (GitHub sign-in, callback, sign-out, session). No Credentials / email-password endpoints in MVP.

### Session helper (server-only)
`requireUser(): Promise<{ id: string; email?: string | null; name?: string | null }>`  
Throws/returns redirect or `401` when unauthenticated. Used by all domain services.

---

## Collections

### `GET /api/collections`
List collections for the current user.

**Response `200`:**
```json
{
  "collections": [
    {
      "id": "clx...",
      "name": "Contracts",
      "description": null,
      "documentCount": 3,
      "createdAt": "2026-12-04T00:00:00.000Z",
      "updatedAt": "2026-12-04T00:00:00.000Z"
    }
  ]
}
```

### `POST /api/collections`
Body: `{ "name": string, "description"?: string }`  
**Response `201`:** `{ "collection": { ... } }`  
**Errors:** `409` on duplicate name per user.

### `PATCH /api/collections/:id`
Body: `{ "name"?: string, "description"?: string | null }`

### `DELETE /api/collections/:id`
Removes collection; documents keep `collectionId = null`.

---

## Documents

### `GET /api/documents`
Query: `status?`, `collectionId?`, `q?` (filename search), `cursor?`, `limit?`

**Response `200`:**
```json
{
  "documents": [
    {
      "id": "clx...",
      "title": "handbook.pdf",
      "originalFilename": "handbook.pdf",
      "mimeType": "application/pdf",
      "byteSize": 204800,
      "status": "ready",
      "collectionId": null,
      "pageCount": 12,
      "chunkCount": 48,
      "failureCode": null,
      "failureMessage": null,
      "createdAt": "...",
      "updatedAt": "...",
      "processedAt": "..."
    }
  ],
  "nextCursor": null
}
```

### `GET /api/documents/:id`
Single document metadata (never raw file bytes by default).

### `POST /api/documents/upload`
`multipart/form-data`:
- `file` (required)
- `collectionId` (optional)

**Server checks:** auth, rate limit, extension allowlist (`.pdf|.docx|.txt`), MIME/signature, `MAX_UPLOAD_BYTES` (10 MB), `MAX_DOCUMENTS_PER_USER` (50), `MAX_STORAGE_BYTES_PER_USER` (sum of existing `byteSize` + new file).

**Response `201`:**
```json
{
  "document": {
    "id": "clx...",
    "status": "processing",
    "originalFilename": "notes.txt",
    "byteSize": 1200
  }
}
```

Ingestion is scheduled with Next.js `after()` (not a durable job queue). Client polls `GET /api/documents/:id` or refreshes the list until `ready` / `failed`. Durable status, failure codes and idempotent retry remain the recovery path if the invocation is cut short.

**Errors:** `QUOTA_EXCEEDED` when document count or total storage would be exceeded; `VALIDATION_ERROR` for type/size.

### `POST /api/documents/:id/retry`
Allowed only when `status === failed`. Resets to `processing`, deletes prior chunks, re-runs the pipeline via `after()` with the same limitations as initial ingest.

### `DELETE /api/documents/:id`
Deletes storage object, chunks/vectors, scope joins, and related citation rows as defined in the data model. Frees quota.

### `PATCH /api/documents/:id`
Body: `{ "title"?: string, "collectionId"?: string | null }`  
Does not re-ingest.

---

## Conversations

### `GET /api/conversations`
List recent conversations (`id`, `title`, `updatedAt`, scoped document count, `scopeLocked`).

### `POST /api/conversations`
Body:
```json
{
  "title"?: "string",
  "documentIds": ["clx..."]
}
```
Validates ownership of every document. At least one `ready` document is required before the first chat message (creation may allow setting the intended scope up front).

**Response `201`:** `{ "conversation": { "id", "title", "documentIds", "scopeLocked": false, "createdAt" } }`

### `GET /api/conversations/:id`
Includes messages (ordered) and attached `documentIds`. Sources embedded on assistant messages:

```json
{
  "conversation": {
    "id": "clx...",
    "title": "Q3 policy questions",
    "documentIds": ["..."],
    "scopeLocked": true,
    "messages": [
      {
        "id": "...",
        "role": "user",
        "content": "What is the refund window?",
        "createdAt": "..."
      },
      {
        "id": "...",
        "role": "assistant",
        "content": "According to the handbook...",
        "status": "complete",
        "sources": [
          {
            "id": "...",
            "documentId": "...",
            "documentTitle": "handbook.pdf",
            "chunkId": "...",
            "pageNumber": 4,
            "excerpt": "Refunds are available within 30 days...",
            "rank": 1,
            "score": 0.82
          }
        ],
        "createdAt": "..."
      }
    ]
  }
}
```

`score` is similarity = `1 - cosine_distance`.

### `PATCH /api/conversations/:id`
Body: `{ "title"?: string }`

**Document scope cannot be changed via PATCH after creation once messages exist / scope is locked.** To chat over a different document set, the client must `POST /api/conversations` with the new `documentIds`.

If the API allows updating `documentIds` only while unlocked and with zero messages, that is the sole exception; after the first message, attempts to change scope return `409` with `SCOPE_LOCKED`.

### `DELETE /api/conversations/:id`
Cascade delete messages and sources.

---

## Chat (streaming)

### `POST /api/chat`
AI SDK 7 compatible transport body (exact field names follow **installed** SDK docs). Conceptual contract:

```json
{
  "id": "conversation-id",
  "message": {
    "role": "user",
    "parts": [{ "type": "text", "text": "What is the refund window?" }]
  }
}
```

**Security rules (mandatory):**
- Authenticate the user.
- Identify the conversation by `id` and verify ownership.
- Accept and validate **only the latest user message** from the client (text length, role).
- **Do not trust** arbitrary client-supplied conversation history for prompting.
- Load previous messages from the database for that conversation and owner.
- Use persisted `ConversationDocument` scope only. Reject client attempts to pass alternate `documentIds` for an existing locked conversation (`400` / `SCOPE_LOCKED`).
- Lock scope on the first accepted message if not already locked.

**Server pipeline:**
1. `requireUser`
2. Rate limit
3. Load conversation + scope; verify ownership
4. Verify every scoped document is still `ready` and owned
5. Validate latest user message; persist it; load prior DB messages
6. Embed question → vector search with SQL ownership filters → compute `similarity = 1 - cosine_distance` → apply `RETRIEVAL_MIN_SCORE` / top-K → build context
7. `streamText` with grounded instructions + **DB-sourced** history
8. Return UI message stream
9. On finish: persist assistant message + `MessageSource` rows from the retrieval set (scores as similarity)
10. On abort/error: mark message status accordingly; do not store incomplete text as `complete`

**Response:** AI SDK UI message stream. Citation metadata attached via message metadata documented against the installed SDK (prefer server-validated `metadata.sources`).

**Non-stream error responses:** standard JSON envelope before the stream starts.

**Grounding rule:** If no chunk passes the similarity threshold, stream an abstention answer and persist empty/no sources — do not claim certainty from empty evidence. Calling the model with an explicit “no evidence” instruction is allowed.

---

## Health

### `GET /api/health`
Public. `{ "ok": true, "version": "..." }` — no dependency secrets. Optional DB ping behind auth for ops later.

---

## Server actions (optional thin wrappers)

Allowed for non-streaming mutations if preferred by UI patterns:
- `createCollection`, `renameCollection`, `deleteCollection`
- `renameDocument`, `moveDocument`, `deleteDocument`
- `renameConversation`, `deleteConversation`
- `createConversation` (with initial `documentIds`)

Each action must call the same domain services as the HTTP APIs (no duplicate auth logic). No action may mutate locked conversation scope.

---

## Client expectations

| Flow | Contract |
| --- | --- |
| Sign-in | GitHub OAuth via Auth.js |
| Upload | `POST /api/documents/upload` → poll until `ready`/`failed` |
| Chat | `@ai-sdk/react` `useChat` → `POST /api/chat` (server loads history) |
| Change docs mid-chat | Start a **new** conversation with new `documentIds` |
| Library | `GET /api/documents` with filters |
| Citations | Render only `sources` returned/persisted for that message |

No client-side embedding, vector search, or provider API keys.
