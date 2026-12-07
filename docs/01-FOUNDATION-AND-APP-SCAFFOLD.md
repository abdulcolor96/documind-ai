# DocuMind AI — Phase 1: Application Foundation

## Goal
Implement the approved project foundation and a clean, runnable Next.js application. Read `docs/architecture.md`, `docs/decisions.md` and `docs/implementation-roadmap.md` first. Follow those decisions; do not redesign the architecture without explaining why.

## Before changing anything
- Inspect the repository and current Git status.
- Confirm package manager and Node version.
- Check current official Next.js and Vercel AI SDK documentation for the installed versions.
- Present a short implementation plan and list packages to add.
- Do not overwrite existing files blindly.

## Implementation
1. Set up or refine Next.js App Router with strict TypeScript.
2. Configure Tailwind CSS and shadcn/ui using the current supported setup.
3. Establish a maintainable structure for:
   - `app/` routes and layouts
   - `components/` shared UI
   - `features/` domain-specific UI and logic
   - `lib/` shared utilities and configuration
   - `server/` server-only services and integrations
   - `prisma/` schema and migrations
   - `docs/` project documentation
4. Add reusable app shell: responsive sidebar, top bar, content area and toast/notification foundation.
5. Create initial routes/pages for dashboard, documents, collections and chat. Use realistic empty states, not fake backend data presented as real.
6. Add a typed environment configuration module with validation. Provide `.env.example` containing variable names and safe placeholders only.
7. Add consistent error handling, loading states and not-found handling.
8. Add formatting, lint and type-check scripts appropriate to the repository.
9. Add a README with setup instructions and current implementation status.

## UI requirements
- Premium enterprise SaaS aesthetic, compact spacing and clear typography.
- Responsive on desktop, tablet and mobile.
- Use a consistent design token approach.
- Avoid excessive gradients, oversized cards and decorative charts.
- Use accessible labels, focus indicators and keyboard-friendly navigation.
- Build reusable components only when there is a genuine reuse case.

## Constraints
- Do not implement fake authentication, fake RAG or hardcoded AI responses.
- Do not add unnecessary dependencies.
- Do not place server secrets in client components or `NEXT_PUBLIC_` variables.
- Keep server-only code out of client bundles.
- Do not implement later-phase features early.

## Verification
Run install only after approval of the plan. Then run lint, type-check and production build. Fix issues introduced by this phase.

## Completion report
List changed files, dependencies and commands run. Explain any warnings. Confirm the app starts locally and identify the exact next phase. Do not claim checks passed unless they were executed.
