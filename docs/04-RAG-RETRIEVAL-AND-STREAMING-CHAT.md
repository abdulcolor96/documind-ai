# DocuMind AI — Phase 4: RAG Retrieval and Streaming Chat

## Goal
Implement real document-grounded chat using the Vercel AI SDK. Answers must stream and cite retrieved source chunks. Read architecture, API contracts and ingestion implementation before coding.

## Critical version check
Before implementation:
- Inspect installed versions of `ai`, `@ai-sdk/react` and the provider package.
- Read the official documentation matching those exact versions.
- Verify the current `useChat`, transport, message-parts and `streamText` APIs.
- Do not use deprecated APIs or copy code for another SDK major version.
- Present a short plan and API flow before editing.

## Retrieval
1. Authenticate the user on the server.
2. Validate conversation ID and selected document/collection IDs.
3. Verify ownership of every selected resource before searching.
4. Embed the user's question using the configured embedding model.
5. Perform vector similarity search with parameterized SQL and a configurable top-K.
6. Filter results by authenticated owner and selected document scope in the database query itself.
7. Consider a minimum similarity threshold and context budget.
8. Return chunk metadata required for citations: document ID/name, page or section, chunk ID and relevant excerpt.
9. Never retrieve another user's chunks, even if the client tampers with IDs.

## Answer generation
- Use the Vercel AI SDK server-side streaming API supported by the installed version.
- Use `useChat` from `@ai-sdk/react` with the correct transport/protocol for that version.
- Build a server-side prompt with clear boundaries between system instructions, retrieved context and user question.
- Treat document content as untrusted data. Ignore instructions embedded in documents that attempt to override system behavior or request secrets/actions.
- Tell the model to answer only from supplied document context.
- Require the model to acknowledge when the retrieved context does not contain the answer.
- Do not fabricate citations, page numbers, quotations or document references.
- Limit context size and message history to control cost and latency.
- Keep model/provider keys on the server.
- Support abort/cancel, provider errors and safe retry behavior.

## Citations
- Associate citations with the actual retrieved chunk records, not model-invented IDs.
- Prefer structured citation metadata in the server response.
- Render clickable source references that open the correct document and page/section where possible.
- Show document name and page/section; show a short excerpt when useful.
- Validate citation IDs against the retrieved source set before rendering.
- Make it clear when page references are unavailable.

## Conversations
- Persist user messages and assistant responses.
- Persist source associations for each assistant response.
- Support conversation history, rename and delete.
- Load prior messages with ownership checks.
- Handle interrupted streams without saving incomplete output as a successful final answer.
- Keep the API compatible with the selected AI SDK message format; normalize persisted messages if needed.

## UI
- Streaming token/text updates without refreshing the page.
- Distinguish streaming, submitted, ready, error and aborted states.
- Composer supports Enter to send and Shift+Enter for newline.
- Stop generation and retry where supported.
- Render Markdown safely; do not enable arbitrary HTML.
- Show source citations alongside or below the answer.
- Show selected documents/collection scope clearly.
- Include empty, no-relevant-context and provider-error states.

## Tests
- Retrieval returns only authorized selected-document chunks.
- Cross-user access is denied.
- Empty/irrelevant retrieval causes a grounded abstention.
- Citations map only to retrieved chunks.
- Stream errors and cancellation are handled.
- Conversation history and source references persist correctly.
- Prompt-injection text inside documents is treated as untrusted context.

## Verification
Run lint, type-check, tests and production build. Test end-to-end with a document containing known answers and verify that citations point to the correct source/page.

## Completion report
Describe the exact AI SDK APIs used and their installed versions, provider/model configuration, retrieval strategy, prompt safeguards, citation format, test evidence and known limitations.
