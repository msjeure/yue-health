# Yue Health 粵康

為講廣東話、台山話嘅長者提供心理健康服務嘅轉介同護理協調平台。思路參考 Marble Health：唔直接面向消費者，而係同病人本身信任嘅機構（華人社區診所、PACE、Medicare Advantage 計劃）合作，由佢哋轉介，經醫保付費，再配對識講病人語言嘅持牌治療師。

A referral and care-coordination platform for Cantonese- and Taishanese-speaking older adults who need mental health care. Partner clinics refer patients; coordinators match them with licensed clinicians who speak their language and accept their coverage; the platform handles scheduling, family reminders and the compliance details in between.

> **Status: v0.1 MVP, demo data only.** Do not enter real patient information until the items in [docs/compliance-checklist.md](docs/compliance-checklist.md) are done, above all hosting under a signed BAA.

## What it does

| Who | What they can do |
| --- | --- |
| **Partner clinic staff** (`REFERRER`) | Submit a referral in about two minutes: patient, language and dialect, coverage, concerns, preferred visit type, and an optional family contact with HIPAA authorization. |
| **Care coordinator** (`COORDINATOR`) | Work the referral queue (sorted by urgency, then wait time), see ranked clinician matches with reasons, assign, schedule, update status, send texts. |
| **Clinician** (`CLINICIAN`) | See only their own caseload, record visits as done or missed, schedule follow-ups. |
| **Admin** (`ADMIN`) | Everything a coordinator can do. |

Built in from the start:

- **Matching** ([src/lib/matching.ts](src/lib/matching.ts)): hard filters for license state, insurance panel, shared language and capacity; scores for preferred language, exact dialect (Taishanese), specialty, visit type and open slots. Every result explains itself, including why a clinician was excluded.
- **Medicare in-person rule** ([src/lib/medicare.ts](src/lib/medicare.ts)): flags traditional Medicare patients who need an in-person visit before their next home telehealth visit. The waiver end date is configuration (`MEDICARE_INPERSON_WAIVER_ENDS`) because Congress keeps moving it.
- **Family notices with consent enforced in code** ([src/lib/notifications.ts](src/lib/notifications.ts)): texts in written Cantonese, Simplified Chinese or English. Family members are only contacted with a signed HIPAA authorization and opt-in. Message text never says "therapy" or "mental health" (a test checks this), because phones are often shared.
- **Audit log** of every view and change of patient data ([src/lib/audit.ts](src/lib/audit.ts)).
- **Bilingual staff UI**: Traditional Chinese (Cantonese) and English, switchable per user.

## Run it locally

Requirements: Node 20+, PostgreSQL 16 (or Docker).

```bash
docker compose up -d            # or use your own Postgres
cp .env.example .env            # then set SESSION_SECRET
npm install
npm run db:migrate
npm run db:seed                 # fictional demo data
npm run dev                     # http://localhost:3000
```

Demo accounts (all use the password `demo-password`):

| Email | Role |
| --- | --- |
| `coordinator@yue.test` | Care coordinator |
| `referrer@clinic.test` | Partner clinic |
| `mandy.ho@yue.test` | Clinician |
| `admin@yue.test` | Admin |

## Development

```bash
npm test               # unit tests (matching, Medicare rule, notices, validation, time zones)
npm run typecheck
npm run lint
npm run db:generate    # after editing src/db/schema.ts, creates a migration in drizzle/
```

Stack: Next.js 15 (App Router, server actions), TypeScript, PostgreSQL with Drizzle ORM, Zod, JWT session cookies (jose), Vitest. See [docs/architecture.md](docs/architecture.md).

## Roadmap

Next technical steps, roughly in order:

1. Deploy to HIPAA-eligible hosting under a BAA (for example AWS with RDS); encrypted backups.
2. MFA and password reset; invite flow for partner staff instead of seeded accounts.
3. Real SMS through a vendor that signs a BAA; reminder scheduling (24 hours before).
4. Video visits through a HIPAA-compliant vendor, with links in the reminder.
5. EHR integration or export for clinical notes (the platform deliberately does not store notes).
6. Eligibility checks and claims through a clearinghouse.
7. Partner dashboard: what happened to the patients each clinic referred.

The licensing, entity and payer work that has to happen in parallel is in [docs/compliance-checklist.md](docs/compliance-checklist.md).
