# Notes for AI coding agents

- This app handles PHI. Never add real patient data, never log message bodies or patient fields, never put PHI in URLs.
- Business rules go in pure functions under `src/lib/` with Vitest tests next to them. Pages and server actions stay thin.
- Every server action and page that reads or writes patient data must call `requireSession([...roles])` and `audit()`.
- Staff UI text goes in `src/i18n/dictionaries.ts` in both `en` and `zh-Hant` (written Cantonese). Patient SMS text goes in `src/lib/notifications.ts` and must not mention therapy or mental health.
- Schema changes: edit `src/db/schema.ts`, then `npm run db:generate`. Client components import enum values from `src/lib/enums.ts`, not from the schema.
- Before finishing: `npm run typecheck && npm run lint && npm test && npm run build`.
