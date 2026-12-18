# Architecture

```
Partner clinic staff ──► /refer ──┐
                                  ▼
                        referrals (Postgres) ◄── audit_logs
                                  │
Coordinator ──► /dashboard ──► /referrals/[id]
                                  │  matching.ts   (rank clinicians)
                                  │  medicare.ts   (in-person rule)
                                  │  notifications.ts (consent-gated SMS)
                                  ▼
                     appointments, notifications
Clinician ──► /dashboard (own caseload only)
```

## Principles

- **Rules live in pure functions** under `src/lib/` with unit tests. Pages and server actions load data, call the rule, and save the result. This keeps the parts a regulator or partner might ask about easy to read and test.
- **Enforce privacy where data leaves**, not in the UI: family texts are blocked inside `composeNotice`; clinicians' access is checked in `loadReferralFor`; every PHI read or write calls `audit()`.
- **Minimum necessary.** The platform coordinates care; it does not store clinical notes. Those belong in an EHR.
- **No PHI in URLs, logs or caches.** IDs are random UUIDs; middleware sets `Cache-Control: no-store` on signed-in pages.

## Code map

| Path | Purpose |
| --- | --- |
| `src/db/schema.ts` | Drizzle schema (source of truth); migrations in `drizzle/` |
| `src/db/seed.ts` | Fictional demo data |
| `src/lib/matching.ts` | Clinician ranking and exclusion reasons |
| `src/lib/medicare.ts` | Medicare in-person requirement for home telehealth |
| `src/lib/notifications.ts` | SMS templates (zh-Hant, zh-Hans, en), consent checks, provider interface |
| `src/lib/validation.ts` | Referral form validation (Zod) |
| `src/lib/audit.ts` | Audit log writer |
| `src/lib/auth/` | Password hashing, JWT session cookie, role checks |
| `src/middleware.ts` | Redirects signed-out users; no-store headers |
| `src/i18n/` | Staff UI strings (zh-Hant, en) and locale switch |
| `src/app/(app)/` | Signed-in pages: dashboard, refer, referrals/[id], clinicians |

## Sessions

Signed JWT in an httpOnly cookie, 8-hour expiry, HS256 with `SESSION_SECRET`. Roles are checked on every page and server action with `requireSession([...roles])`. Before production, add MFA and a server-side session store so sessions can be revoked.
