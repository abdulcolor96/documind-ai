# DocuMind AI — Phase 5: Product UI and User Experience

## Goal
Polish the working application into a coherent premium SaaS product. Do not replace real backend functionality with mock data. Read the design and architecture docs and inspect the implemented routes before editing.

## Before coding
- Review all existing screens and reusable components.
- Identify functional gaps and visual inconsistencies.
- Present a short screen-by-screen plan.
- Preserve working flows and avoid a full rewrite.

## Core experience
### App shell
- Responsive sidebar with DocuMind AI branding.
- Navigation for Chat, Documents and Collections.
- Recent conversations.
- User/account menu.
- Compact top bar and responsive mobile navigation.

### Dashboard
- Useful overview: document count, processing/ready status and recent activity.
- Quick upload and recent documents.
- Use real API/database data only. Do not invent metrics.

### Documents
- Upload PDF, DOCX and TXT.
- Search, sort and filter by status/collection.
- Display filename, file type, size, upload date and processing status.
- View document details and processing errors.
- Retry failed processing only when supported.
- Delete with confirmation.

### Collections
- Create, rename and delete collections.
- Add/remove documents.
- Filter the library and chat scope by collection.
- Prevent actions on resources the user does not own.

### Chat workspace
- Conversation list and new chat action.
- Selected document/collection scope.
- Streaming message view and composer.
- Stop generation, retry and error recovery.
- Source citation panel or inline source cards.
- Empty state guiding the user to upload a document.
- Clear indication that answers are grounded in selected documents.

## Design direction
- Premium modern enterprise SaaS.
- Compact, purposeful layouts with strong information hierarchy.
- Consistent spacing, typography, border radius and design tokens.
- Subtle borders and shadows; restrained use of gradients.
- Avoid giant cards, excessive whitespace, decorative charts and unnecessary animations.
- Responsive behavior must be deliberate, not merely scaled down.
- Support keyboard navigation, visible focus, semantic HTML and accessible contrast.
- Use skeletons for loading and helpful empty/error states.

## Quality constraints
- Reuse existing components when appropriate.
- Avoid one giant page component; keep feature components cohesive.
- Keep server/client component boundaries intentional.
- Do not fetch private data from the browser if it can be safely loaded server-side.
- Do not add UI-only features that imply backend behavior that does not exist.
- No placeholder links or dead buttons.

## Verification
Test desktop, tablet and mobile layouts. Verify upload, processing, collection management, chat streaming, citations, conversation history, errors and sign-out. Run lint, type-check, tests and build.

## Completion report
List screens/components changed, functional flows tested, accessibility/responsive checks and any remaining product gaps.
