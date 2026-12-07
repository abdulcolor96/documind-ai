# DocuMind AI — Data Model

**Status:** Approved  
**Store:** Neon PostgreSQL with `pgvector`  
**Access:** Prisma for relational models; vector write/search via the approach chosen at implementation (stable Prisma pgvector extension **or** `Unsupported("vector")` + parameterized SQL). Ownership filters always belong in SQL for retrieval.

## Design principles

- Every user-owned row includes `userId` (or derives ownership through a parent that is always checked).
- Prefer explicit enums over free-form status strings.
- Cascade deletes for owned trees (document → chunks; conversation → messages → sources). Restrict deletes that would orphan auth integrity incorrectly.
- Store embeddings on `DocumentChunk`, not on `Document`.
- Never store file bytes in the database.
- Conversation document scope is immutable after the first message; changing scope means a new conversation.
- Avoid premature polymorphic abstractions; keep citation links as a simple join table.

## Entity relationship overview

```mermaid
erDiagram
  User ||--o{ Account : has
  User ||--o{ Session : has
  User ||--o{ Collection : owns
  User ||--o{ Document : owns
  User ||--o{ Conversation : owns
  Collection ||--o{ Document : contains
  Document ||--o{ DocumentChunk : has
  Conversation ||--o{ Message : has
  Conversation }o--o{ Document : scopes
  Message ||--o{ MessageSource : cites
  DocumentChunk ||--o{ MessageSource : referenced
```

## Enums

### `DocumentStatus`
| Value | Meaning |
| --- | --- |
| `uploaded` | Metadata + storage object exist; pipeline not started |
| `processing` | Extraction / chunking / embedding in progress |
| `ready` | Chunks + embeddings persisted; eligible for chat |
| `failed` | Pipeline failed; `failureCode` / `failureMessage` set |

A document must not be treated as chat-eligible until `ready`. Status is durable in Postgres and drives UI polling/retry; it is not a substitute for a job queue.

### `MessageRole`
`user` | `assistant` | `system` (system messages usually not shown; rarely persisted)

## Models

### Auth.js required models

Use the official Auth.js Prisma schema shapes (`User`, `Account`, `Session`, `VerificationToken`). Extend `User` with app fields only as needed.

#### `User`
| Field | Type | Notes |
| --- | --- | --- |
| `id` | `cuid` / `uuid` PK | Auth subject |
| `name` | string? | From GitHub profile |
| `email` | string? unique | |
| `emailVerified` | DateTime? | |
| `image` | string? | |
| `createdAt` / `updatedAt` | DateTime | |

No `passwordHash` in MVP — email/password auth is deferred. Auth.js **database sessions** via `Session` + Prisma adapter (not JWT sessions).

#### `Account` / `Session` / `VerificationToken`
Standard Auth.js fields for GitHub OAuth + database sessions. HttpOnly cookies via Auth.js. Do not store long-lived tokens in `localStorage`.

### `Collection`
| Field | Type | Notes |
| --- | --- | --- |
| `id` | cuid PK | |
| `userId` | FK → User | **Owner; indexed** |
| `name` | string | Unique per user (`@@unique([userId, name])`) |
| `description` | string? | Optional |
| `createdAt` / `updatedAt` | DateTime | |

**Delete:** `ON DELETE SET NULL` on `Document.collectionId` so deleting a collection does not delete documents. Documents remain owned by the user.

**Indexes:** `(userId)`, `(userId, name)`.

### `Document`
| Field | Type | Notes |
| --- | --- | --- |
| `id` | cuid PK | |
| `userId` | FK → User | **Owner; indexed** |
| `collectionId` | FK → Collection? | Optional folder |
| `title` | string | Default from sanitized original filename |
| `originalFilename` | string | Display only |
| `mimeType` | string | Server-validated |
| `byteSize` | int | Counts toward `MAX_STORAGE_BYTES_PER_USER` |
| `storageKey` | string unique | Adapter key; never user path |
| `checksumSha256` | string? | Integrity; duplicates allowed in MVP |
| `status` | DocumentStatus | Durable processing state |
| `pageCount` | int? | When parser provides it |
| `chunkCount` | int? | Set when ready |
| `failureCode` | string? | Stable machine code |
| `failureMessage` | string? | Safe user-facing detail |
| `processedAt` | DateTime? | |
| `createdAt` / `updatedAt` | DateTime | |

**Quotas (enforced in services):** max **10 MB** per file (`MAX_UPLOAD_BYTES`), max **50** documents per user (`MAX_DOCUMENTS_PER_USER`), and configurable total storage bytes (`MAX_STORAGE_BYTES_PER_USER` = sum of `byteSize` for the user).

**Delete:** Cascade delete `DocumentChunk` rows; delete storage object; remove conversation scope join rows; delete `MessageSource` rows that reference removed chunks.

**Indexes:** `(userId, createdAt DESC)`, `(userId, status)`, `(userId, collectionId)`, unique `(storageKey)`.

### `DocumentChunk`
| Field | Type | Notes |
| --- | --- | --- |
| `id` | cuid PK | |
| `documentId` | FK → Document | Cascade delete |
| `userId` | FK → User | **Denormalized owner for SQL filters** |
| `chunkIndex` | int | Order within document |
| `content` | text | Normalized chunk text |
| `tokenCount` | int? | Token-aware chunk size used at ingest |
| `pageNumber` | int? | When available |
| `sectionTitle` | string? | When available |
| `charStart` / `charEnd` | int? | Offsets in extracted text |
| `embedding` | `vector(N)` | N = `AI_EMBEDDING_DIMENSIONS` (default 1536) |
| `createdAt` | DateTime | |

**Chunking defaults:** target **800** tokens, overlap **120** tokens (`CHUNK_SIZE_TOKENS`, `CHUNK_OVERLAP_TOKENS`).

**Prisma / vector note:** At implementation, compare the stable Prisma pgvector extension with traditional `Unsupported("vector")` + parameterized SQL; pick based on current official documentation and Auth.js adapter compatibility. Similarity for thresholding is always computed as **`1 - cosine_distance`**.

**Indexes:**
- Unique `(documentId, chunkIndex)`
- `(userId, documentId)`
- IVFFlat or HNSW on `embedding` (cosine) — created in a SQL migration after extension enablement

**Delete:** Cascade with document; on reprocess, delete all chunks for `documentId` then reinsert (idempotent retry).

### `Conversation`
| Field | Type | Notes |
| --- | --- | --- |
| `id` | cuid PK | |
| `userId` | FK → User | Owner |
| `title` | string | Default “New chat”; user-renamable |
| `scopeLockedAt` | DateTime? | Set when the first message is accepted; null until then |
| `createdAt` / `updatedAt` | DateTime | `updatedAt` bumps on new message |

**Indexes:** `(userId, updatedAt DESC)`.

**Delete:** Cascade messages and sources; remove scope join rows.

**Scope rule:** Document IDs are set at conversation creation (and may be adjusted only while `scopeLockedAt` is null and there are no messages). After the first message, scope is **immutable**. Changing documents requires creating a **new** conversation.

### `ConversationDocument` (scope join)
| Field | Type | Notes |
| --- | --- | --- |
| `conversationId` | FK | |
| `documentId` | FK | |
| PK | `(conversationId, documentId)` | |

Only documents owned by the conversation owner may be attached (enforced in the service layer). Chat retrieval always uses this persisted scope, never client-supplied ad hoc document lists after lock.

### `Message`
| Field | Type | Notes |
| --- | --- | --- |
| `id` | cuid PK | Align with AI SDK UI message ids when practical |
| `conversationId` | FK → Conversation | Cascade |
| `userId` | FK → User | Denormalized owner |
| `role` | MessageRole | |
| `content` | text | Flattened text for search/display fallback |
| `partsJson` | jsonb? | Optional AI SDK parts snapshot |
| `status` | `complete` \| `aborted` \| `error` | Assistant only |
| `createdAt` | DateTime | |

**Indexes:** `(conversationId, createdAt)`.

**Chat security:** Prior turns used for generation are loaded from these rows for the authenticated owner. Client-supplied message arrays are not trusted as conversation history.

### `MessageSource`
| Field | Type | Notes |
| --- | --- | --- |
| `id` | cuid PK | |
| `messageId` | FK → Message | Cascade |
| `chunkId` | FK → DocumentChunk | Restrict or cascade |
| `documentId` | FK → Document | Denormalized for display |
| `documentTitle` | string | Snapshot at answer time |
| `pageNumber` | int? | Snapshot |
| `excerpt` | string | Short snippet shown in UI |
| `score` | float? | Similarity (`1 - cosine_distance`) |
| `rank` | int | Display order |

Citations always originate from the retrieval set stored here — never from unconstrained model output IDs.

## Ownership and authorization rules

| Resource | Rule |
| --- | --- |
| Collection | `userId = session.user.id` |
| Document | `userId = session.user.id` |
| DocumentChunk | `userId = session.user.id` **and** parent document owned |
| Conversation / Message | conversation `userId = session.user.id` |
| Retrieval | SQL `WHERE user_id = $owner AND document_id = ANY($scoped_ids)` then filter `similarity = 1 - cosine_distance >= $min` |
| Storage object | Resolve document by id + owner before generating download/read |

Unauthorized access returns the same not-found response as missing resources (no existence leak across users).

## Migration notes

1. Enable `CREATE EXTENSION IF NOT EXISTS vector;` (Neon supports pgvector).
2. Create relational tables via Prisma Migrate.
3. Add vector column + index using the chosen Prisma/pgvector approach.
4. Never reset production/dev data casually; use additive migrations.

## Seed (optional)

Development sign-in via GitHub OAuth is enough. Avoid seeding fake documents presented as real RAG content.
