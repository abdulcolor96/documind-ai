# DocuMind AI — Phase 2: Database, Authentication and Ownership

## Goal
Implement real persistence and secure user authentication using the approved architecture. Read the architecture, data model and API contract docs first.

## Preflight
- Inspect existing schema, migrations, auth implementation and environment variables.
- Verify current Prisma and authentication-library documentation for installed versions.
- Present a concise plan before modifying files.
- Preserve existing data and migrations. Never reset or drop a database to make development easier.

## Database
1. Configure PostgreSQL connection through server-only environment variables.
2. Enable pgvector through a versioned migration or documented database setup step.
3. Implement the approved Prisma models for users, auth accounts/sessions if required, collections, documents, chunks, conversations, messages and source references.
4. Add ownership relations, foreign keys, indexes, status enums and deliberate cascade/restrict behavior.
5. Use parameterized SQL for vector-specific operations if Prisma's supported abstractions do not cover them.
6. Add a safe development seed only if useful; never seed real user data or secrets.

## Authentication
- Implement the selected authentication approach from `docs/decisions.md`.
- Support sign-up/sign-in/sign-out and session validation.
- Protect private routes and server endpoints.
- Use secure, HttpOnly, SameSite cookies where applicable.
- Do not store long-lived access or refresh tokens in localStorage.
- Keep authorization checks in server-side services, not only middleware or UI.
- Add a reusable server-side `requireUser`/equivalent helper.

## Authorization rules
- A user can access only their own documents, collections and conversations.
- Every query that reads or mutates user-owned records must scope by authenticated user ID.
- Never trust a user ID supplied by the browser.
- Verify ownership before retrieving chunks or generating a document answer.
- Return safe, consistent unauthorized/not-found responses without leaking whether another user's resource exists.

## API/service foundation
Implement typed service functions and validated request boundaries for:
- Authentication/session lookup.
- Collection create/list/update/delete.
- Document metadata list/read/delete.
- Conversation create/list/read/delete.

Do not implement document parsing, embeddings or AI chat in this phase unless a small interface stub is required by the architecture.

## Verification
- Add tests for authentication and ownership boundaries.
- Include a test proving User A cannot read, update, delete or retrieve User B's records.
- Run migrations against a development database, lint, type-check and tests.
- Never print credentials or connection strings in logs.

## Completion report
List migrations, models, routes/services, tests and verification results. Mention any manual database setup. Wait before moving to ingestion.
