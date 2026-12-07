# Cursor Working Rules — DocuMind AI

Apply these rules to every DocuMind AI task.

1. Read relevant files in `docs/` before implementing.
2. Inspect the existing code before proposing or making changes.
3. Work only on the phase/module requested. Do not implement the entire roadmap in one run.
4. First provide a short plan; then implement the approved scope.
5. Preserve working behavior. Do not delete existing logic or rewrite unrelated modules.
6. Use the project's installed package versions. Verify current official documentation for version-sensitive APIs, especially the Vercel AI SDK.
7. Prefer simple, maintainable solutions over unnecessary abstractions and dependencies.
8. Use strict TypeScript. Avoid `any`; explain any unavoidable use.
9. Validate all external input at the server boundary.
10. Enforce authentication and ownership on the server for every private resource.
11. Keep secrets server-side. Never hardcode API keys or commit `.env` files.
12. Use real database/API integration. Never present mock data or fake AI output as a completed feature.
13. Add tests for meaningful behavior and security boundaries.
14. After changes, run relevant lint, type-check, tests and build. Fix issues introduced by the task.
15. Do not silently change database schema or delete data. Use reviewed migrations.
16. Do not push commits, publish repositories or deploy without explicit approval.
17. At the end, report: summary, changed files, dependencies, commands/checks run, failures, known limitations and the recommended next prompt.
18. Keep implementation incremental and token-efficient. Do not repeat large files or dump unrelated code in the response.
