# 上線前清單 Launch checklist

分工：**牌照、實體、保險**由創辦人負責；**技術**部分由平台負責。兩邊都完成之前，唔好輸入真實病人資料。

Split of work: the founder owns licensing, entity and payer work; the platform side owns the technical items. Do not enter real patient data until both columns are done.

This is a working checklist, not legal advice. Confirm each item with a healthcare attorney and a billing specialist.

## 1. Entity and licensing (founder)

- [ ] **Clinical entity.** New York restricts lay-owned companies from employing licensed professionals. The usual structure is a professional entity (PLLC or PC) owned by a licensed clinician, plus a management services organization (MSO) that owns the technology and runs operations under a management agreement. Have a healthcare attorney set this up.
- [ ] **Clinicians.** Recruit at least 2–3 NY-licensed clinicians who speak Cantonese (ideally one who speaks Taishanese). Medicare can be billed by psychologists, LCSWs and, since 2024, LMHCs and LMFTs.
- [ ] **Malpractice / professional liability** for the entity and each clinician.
- [ ] **NPIs.** Type 1 for each clinician, Type 2 for the entity (NPPES).

## 2. Payers (founder)

- [ ] **Medicare** enrollment through PECOS: the group (CMS-855B), each clinician (CMS-855I) and reassignment of benefits to the group (CMS-855R). Expect about 60–90 days.
- [ ] **NY Medicaid** (eMedNY) enrollment.
- [ ] **Medicare Advantage plans** popular in the target neighborhoods. Each plan credentials separately; traditional Medicare enrollment does not carry over.
- [ ] Commercial plans as needed. Self-pay can start while credentialing is pending.

## 3. Partners (founder)

- [ ] Signed referral agreements with the first 1–3 partner sites (community clinic, PACE program, senior center).
- [ ] A room at a partner site for in-person visits (needed for the Medicare in-person rule once the waiver ends; set `MEDICARE_INPERSON_WAIVER_ENDS`).
- [ ] Business Associate Agreements with partners where PHI flows both ways.

## 4. Patient-facing documents (founder, with counsel)

- [ ] Notice of Privacy Practices in Traditional Chinese, Simplified Chinese and English.
- [ ] HIPAA authorization form for sharing with family members (Chinese and English). The app requires this before texting family.
- [ ] Telehealth informed consent; consent to receive text messages (TCPA).
- [ ] Crisis protocol: what clinicians and coordinators do when a patient is at risk (the app shows 911/988, but staff need a written procedure).

## 5. HIPAA program (shared)

- [ ] Designate a Privacy Officer and a Security Officer.
- [ ] Security risk assessment; written policies; workforce training; breach notification procedure.
- [ ] BAAs with every vendor that touches PHI: hosting, database, backups, SMS, email, video, EHR, error monitoring.

## 6. Technical before real PHI (platform)

- [ ] Deploy on HIPAA-eligible services under a BAA; encryption at rest and in transit; encrypted backups with tested restore.
- [ ] Separate production database; app DB role cannot UPDATE or DELETE `audit_logs`.
- [ ] MFA for all staff accounts; password reset; account deactivation when staff leave.
- [ ] Replace `consoleSmsProvider` with a BAA-covered SMS vendor; stop logging message bodies.
- [ ] Error monitoring that scrubs PHI.
- [ ] Remove demo accounts and seed data from any shared environment.
