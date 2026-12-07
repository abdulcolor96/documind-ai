# DocuMind AI — Phase 3: Document Upload and RAG Ingestion

## Goal
Implement secure document upload and a reliable ingestion pipeline for PDF, DOCX and TXT. Read the architecture, data model and API contracts first.

## Preflight
- Inspect current document model, storage abstraction, auth and database migrations.
- Check the selected parser and embedding provider documentation.
- Confirm runtime compatibility with the deployment target.
- Present a short plan before coding.

## Upload and storage
1. Implement a server-side upload endpoint/action protected by authentication.
2. Validate file extension, MIME type, file signature where practical, file size and user quota. Never trust client-provided MIME type alone.
3. Generate safe random storage keys; do not use user-supplied filenames as paths.
4. Store original files through a storage adapter. Use local storage for development only if appropriate; keep production S3-compatible storage configurable.
5. Persist metadata, original filename, storage key, size, MIME type, owner and status.
6. Prevent path traversal and unauthorized file access.
7. Provide upload progress and clear error messages in the UI.

## Text extraction
- Extract text from PDF, DOCX and TXT using maintained libraries compatible with the target runtime.
- Preserve page numbers or section metadata wherever the parser supports them.
- Normalize whitespace and remove unusable empty content without destroying meaningful structure.
- Detect empty, corrupted, encrypted or unsupported documents and show actionable errors.
- Do not claim OCR support for scanned PDFs unless OCR is actually implemented and tested.

## Chunking and embeddings
1. Implement configurable chunk size and overlap.
2. Preserve document ID, owner ID, chunk index, page/section metadata and useful offsets.
3. Generate embeddings in batches using the configured provider.
4. Validate embedding dimensions against the pgvector column.
5. Store chunks and vectors with parameterized, safe database operations.
6. Handle provider rate limits, transient failures, retry limits and partial failures.
7. Mark the document `ready` only after all required chunks and embeddings are persisted.
8. Mark failed processing accurately and store a safe error code/message for debugging.
9. Make processing idempotent or safely retryable; avoid duplicate chunks on retry.
10. Delete document storage objects, chunks and related records consistently.

## Processing design
For the MVP, choose a reliable synchronous or background-job strategy based on expected file sizes and hosting constraints. Document the trade-off. Do not introduce Redis or a queue unless the architecture requires it. If background processing is required, implement a durable job state and retry behavior rather than an in-memory promise that can disappear on server restart.

## UI
- Document upload dropzone and file picker.
- File type/size guidance.
- Per-file upload/processing status.
- Ready/failed states and retry where safe.
- Document details including page count/chunk count if available.
- Delete confirmation and empty states.

## Tests
Cover valid and invalid file types, size limits, empty/corrupt documents, extraction metadata, chunk overlap, embedding failures, retry/idempotency and ownership isolation.

## Verification
Run migrations if needed, lint, type-check, tests and build. Test with sample documents that contain known text and page references.

## Completion report
Explain parser choices, chunking strategy, embedding model/dimension, storage adapter, processing lifecycle, test results and known limitations. Do not start chat/RAG UI until this phase is stable.
