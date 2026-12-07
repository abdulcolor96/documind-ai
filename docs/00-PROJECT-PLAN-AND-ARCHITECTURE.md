# DocuMind AI — Project Plan and Architecture

## Objective
Build a production-minded AI document assistant that lets authenticated users upload PDF, DOCX and TXT files, organize them into collections, and ask natural-language questions about their contents. Answers must stream and include verifiable source references. Use retrieval-augmented generation (RAG); do not send entire documents to the model as the primary retrieval strategy.

## Instructions for Cursor
You are acting as a senior full-stack engineer. First inspect the repository and report what exists. Do not start implementation in this phase.

### Required workflow
1. Inspect the current directory, package manager, Node version, Git status, existing app structure and installed dependencies.
2. Identify whether this is a new project or an existing one. Preserve existing working code and conventions.
3. Check the current official documentation for the installed versions of Next.js, the Vercel AI SDK, Prisma and the chosen database driver. AI SDK APIs change; do not copy examples for a different major version.
4. Produce the architecture and implementation plan listed below.
5. Call out decisions that need confirmation, risks, and any feature that should be deferred.
6. Do not install packages, modify files, or generate application code until the plan is reviewed.

## Product scope

### MVP features
- User authentication and isolated user-owned data.
- Upload PDF, DOCX and TXT documents with file validation and upload progress.
- Document library with status: uploaded, processing, ready, failed.
- Collections/folders for organizing documents.
- Text extraction, normalization, chunking and embedding generation.
- Persist document chunks and vectors in PostgreSQL with pgvector.
- Chat with one document or a selected set of documents.
- Stream AI responses in the UI.
- Show source citations for retrieved chunks, including document name and page number where available.
- Conversation history, rename/delete conversation, and follow-up questions.
- Delete documents and their associated chunks/vectors.
- Clear empty, loading, processing, error and retry states.

### Explicitly out of scope for the first release
- Public sharing links.
- Team workspaces and collaborative permissions.
- OCR for scanned PDFs unless the selected parser supports it reliably; identify this as a later enhancement.
- Billing/subscriptions.
- Fine-tuning or training a model.
- Autonomous agents or web search.

## Proposed stack
- Next.js App Router, React and TypeScript.
- Vercel AI SDK (`ai`, `@ai-sdk/react`, and the appropriate provider package).
- OpenAI-compatible LLM and embedding provider, accessed only server-side. Keep provider configuration isolated so it can be changed later.
- PostgreSQL with pgvector.
- Prisma for relational data access; use documented, parameterized SQL where vector operations require it.
- Tailwind CSS and shadcn/ui.
- Zod for request and environment validation.
- A maintained PDF, DOCX and TXT parsing approach. Compare options and select one compatible with the deployment runtime.
- Local filesystem storage only for development if needed; define a storage adapter so production can use S3-compatible object storage. Do not store uploaded file bytes in database rows.

## Architecture requirements
Design a modular monolith. Keep UI, server actions/API routes, domain logic, persistence and provider integrations separated.

Suggested modules:
- auth
- users
- documents
- collections
- ingestion
- embeddings
- retrieval
- chat
- conversations
- storage
- observability

### RAG flow
1. Validate authenticated user, file type, size and quota.
2. Store the original file through a storage adapter.
3. Create a document record with `processing` status.
4. Extract text and retain page/section metadata where available.
5. Normalize text and split it into bounded, overlapping chunks.
6. Generate embeddings in batches with retry and provider error handling.
7. Persist chunks, metadata and vectors.
8. Mark document `ready`; record actionable failure details if processing fails.
9. At chat time, embed the user's question and retrieve only chunks belonging to documents the user is authorized to access.
10. Build a bounded context prompt and stream the answer using the Vercel AI SDK.
11. Return structured source metadata and render citations that map to retrieved chunks.
12. If retrieval finds insufficient evidence, the assistant must say it cannot find the answer in the selected documents.

## Security and reliability requirements
- Enforce ownership and authorization on the server for every document, collection and conversation operation.
- Never rely on hidden UI controls or client-side checks for access control.
- Never expose model, embedding, database or storage secrets to the browser.
- Validate MIME type and file extension; do not trust browser-provided content type alone.
- Set configurable file-size and per-user upload limits.
- Use parameterized SQL for vector search.
- Prevent cross-user retrieval even if IDs are guessed or manipulated.
- Avoid logging document contents, secrets or full prompts by default.
- Handle duplicate uploads, partial ingestion, retries and cleanup.
- Do not claim a document is ready until extraction, chunking and embedding persistence succeed.
- Use safe Markdown rendering; do not render arbitrary HTML from model output.
- Add rate limits to expensive upload, embedding and chat endpoints.

## Data model proposal
Design and justify relational models for:
- User
- Account/session models required by the selected auth approach
- Collection
- Document
- DocumentChunk (including embedding, chunk index, page/section metadata)
- Conversation
- Message
- MessageSource / citation association if appropriate

Include ownership fields, indexes, deletion behavior and status enums. Avoid premature abstraction.

## UI direction
Premium modern SaaS, compact but readable. Responsive desktop-first workspace:
- Left sidebar: brand, collections, documents, conversations.
- Main panel: chat messages, composer, upload entry point.
- Optional source panel: citations and selected document context.
- Clear document-processing states.
- Light and dark themes if feasible without delaying the MVP.
- Accessible keyboard navigation, focus states and semantic controls.

## Deliverables for this phase
Create only documentation:
- `docs/architecture.md`
- `docs/data-model.md`
- `docs/api-contracts.md`
- `docs/implementation-roadmap.md`
- `docs/decisions.md`

Each document must contain concrete decisions, not generic boilerplate. Include a Mermaid architecture diagram and a RAG sequence diagram. List environment variables by name, but never include real secrets.

## Completion report
Summarize the proposed architecture, important trade-offs, unresolved decisions, risks, and the exact next prompt to run. Wait for approval before coding.
