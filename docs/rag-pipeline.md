# DocuMind AI — RAG pipeline

## Overview

DocuMind answers questions only from documents the signed-in user owns and has attached to the conversation. Retrieval is server-side, parameterized, and scoped before the model ever sees text.

## Sequence

```mermaid
sequenceDiagram
  participant U as User
  participant UI as Chat UI
  participant API as /api/chat
  participant Ret as Retrieval
  participant DB as Postgres+pgvector
  participant AI as Chat model

  U->>UI: Ask question
  UI->>API: Authenticated stream request
  API->>API: requireUser + rate limit
  API->>DB: Persist user message, lock scope
  API->>Ret: Embed question
  Ret->>DB: Similarity search<br/>userId + documentIds
  DB-->>Ret: Top-K chunks
  API->>AI: System + history + delimited context
  AI-->>UI: Token stream
  API->>DB: Persist assistant + citations
```

## Ingestion path

1. Upload validated file → private storage key `users/<userId>/<uuid>.<ext>`
2. `after()` runs extraction → chunking → embeddings
3. Chunks + vectors persist in `DocumentChunk` (`embedding vector(1536)`)
4. Document status becomes `ready` or `failed`

## Retrieval path

1. Embed the latest user question with the same embedding model/dimensions
2. SQL similarity: `1 - (embedding <=> query_vector)` with filters on `userId` and allowed `documentId`s
3. Apply `RETRIEVAL_TOP_K` and `RETRIEVAL_MIN_SCORE`
4. Build citations from retrieved rows (never from model-invented IDs)

## Prompt assembly

- System: grounding rules + untrusted-document warning
- History: last 16 complete user/assistant turns (SQL-bounded)
- User turn: `<document_context>…</document_context>` then `<user_question>…</user_question>`

## Interview-ready summary

“We store owner-scoped chunk embeddings in pgvector. On each chat turn the server re-embeds the question, runs a parameterized cosine similarity query filtered by user and conversation document scope, then streams a grounded answer with citations pointing at those retrieved chunks. Document text is treated as untrusted data in the prompt.”

## Limitations

- Prompt injection mitigations are incomplete by nature.
- `after()` is not a durable worker; long PDF ingestion can fail mid-flight and needs retry.
- Similarity thresholds may miss paraphrases or over-include weakly related chunks.
- No multi-tenant admin/cross-org sharing model.
