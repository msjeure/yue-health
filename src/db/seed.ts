// Demo data for local development. Every person and organization here is
// fictional. Run with: npm run db:seed  (wipes and refills the database)

import { sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { hashPassword } from "@/lib/auth/password";

const DEMO_PASSWORD = "demo-password";

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("Refusing to seed a production database");

  await db.execute(sql`TRUNCATE audit_logs, notifications, appointments, referrals, family_contacts,
    patients, clinicians, users, organizations RESTART IDENTITY CASCADE`);

  const passwordHash = await hashPassword(DEMO_PASSWORD);

  const [yue, clinic, pace] = await db
    .insert(schema.organizations)
    .values([
      { name: "Yue Health", nameZh: "粵康", type: "INTERNAL", state: "NY" },
      { name: "Mott Street Family Practice (demo)", nameZh: "勿街家庭診所（示範）", type: "CLINIC", state: "NY" },
      { name: "Eighth Avenue PACE (demo)", nameZh: "八大道長者全包照護（示範）", type: "PACE", state: "NY" },
    ])
    .returning();

  const [, , referrer, paceReferrer] = await db
    .insert(schema.users)
    .values([
      { email: "admin@yue.test", name: "Admin", passwordHash, role: "ADMIN", orgId: yue.id },
      { email: "coordinator@yue.test", name: "Kelly Chan 陳嘉麗", passwordHash, role: "COORDINATOR", orgId: yue.id },
      { email: "referrer@clinic.test", name: "Dr. Henry Lee 李醫生", passwordHash, role: "REFERRER", orgId: clinic.id },
      { email: "social.worker@pace.test", name: "Grace Wong 黃社工", passwordHash, role: "REFERRER", orgId: pace.id },
    ])
    .returning();

  const clinicianSeed = [
    {
      email: "mandy.ho@yue.test",
      name: "Mandy Ho",
      zh: "何敏儀",
      credential: "LCSW",
      licenseStates: ["NY", "NJ"],
      languages: ["CANTONESE", "ENGLISH"],
      payers: ["MEDICARE", "MEDICARE_ADVANTAGE", "MEDICAID"],
      specialties: ["DEPRESSION", "GRIEF", "LONELINESS", "ADJUSTMENT_TO_AGING"],
      modes: ["VIDEO", "PHONE", "IN_PERSON"],
      weeklyCapacity: 25,
      inPersonLocation: "Mott Street Family Practice, Room 3",
    },
    {
      email: "david.lui@yue.test",
      name: "David Lui",
      zh: "雷國偉",
      credential: "LMHC",
      licenseStates: ["NY"],
      languages: ["TAISHANESE", "CANTONESE", "ENGLISH"],
      payers: ["MEDICARE", "MEDICAID", "COMMERCIAL"],
      specialties: ["DEPRESSION", "ANXIETY", "FAMILY_CONFLICT"],
      modes: ["VIDEO", "PHONE"],
      weeklyCapacity: 20,
    },
    {
      email: "joyce.tam@yue.test",
      name: "Joyce Tam",
      zh: "譚曉晴",
      credential: "PsyD",
      licenseStates: ["NY"],
      languages: ["CANTONESE", "MANDARIN", "ENGLISH"],
      payers: ["MEDICARE", "MEDICARE_ADVANTAGE", "COMMERCIAL"],
      specialties: ["DEMENTIA_CAREGIVER", "COGNITIVE_CONCERNS", "ANXIETY"],
      modes: ["VIDEO", "IN_PERSON"],
      weeklyCapacity: 2, // nearly full: shows up as AT_CAPACITY after seeding
      inPersonLocation: "Eighth Avenue PACE day center",
    },
    {
      email: "lin.zhang@yue.test",
      name: "Lin Zhang",
      zh: "張琳",
      credential: "LMFT",
      licenseStates: ["NY"],
      languages: ["MANDARIN", "ENGLISH"],
      payers: ["MEDICARE", "MEDICAID"],
      specialties: ["FAMILY_CONFLICT", "SLEEP", "ANXIETY"],
      modes: ["VIDEO", "PHONE"],
      weeklyCapacity: 20,
    },
    {
      email: "eric.yeung@yue.test",
      name: "Eric Yeung",
      zh: "楊志強",
      credential: "LCSW",
      licenseStates: ["NJ"],
      languages: ["CANTONESE", "ENGLISH"],
      payers: ["MEDICARE", "MEDICAID"],
      specialties: ["DEPRESSION", "TRAUMA"],
      modes: ["VIDEO", "PHONE"],
      weeklyCapacity: 15,
    },
  ] as const;

  const clinicianRows = [];
  for (const c of clinicianSeed) {
    const [u] = await db
      .insert(schema.users)
      .values({ email: c.email, name: `${c.name} ${c.zh}`, passwordHash, role: "CLINICIAN", orgId: yue.id })
      .returning();
    const [row] = await db
      .insert(schema.clinicians)
      .values({
        userId: u.id,
        displayName: c.name,
        displayNameZh: c.zh,
        credential: c.credential,
        licenseStates: [...c.licenseStates],
        languages: [...c.languages],
        payers: [...c.payers],
        specialties: [...c.specialties],
        modes: [...c.modes],
        weeklyCapacity: c.weeklyCapacity,
        inPersonLocation: "inPersonLocation" in c ? c.inPersonLocation : null,
      })
      .returning();
    clinicianRows.push(row);
  }
  const [mandy, , joyce] = clinicianRows;

  const [mrsWong, mrChan, mrsLiu, mrHo, mrsKwok] = await db
    .insert(schema.patients)
    .values([
      {
        firstName: "Mei Ling",
        lastName: "Wong",
        chineseName: "黃美玲",
        dateOfBirth: "1948-04-12",
        state: "NY",
        phone: "2125550101",
        preferredLanguage: "CANTONESE",
        payer: "MEDICARE",
      },
      {
        firstName: "Kwok Keung",
        lastName: "Chan",
        chineseName: "陳國強",
        dateOfBirth: "1951-09-30",
        state: "NY",
        phone: "7185550102",
        preferredLanguage: "TAISHANESE",
        otherLanguages: ["CANTONESE"],
        payer: "MEDICAID",
      },
      {
        firstName: "Shu Fen",
        lastName: "Liu",
        chineseName: "劉淑芬",
        dateOfBirth: "1955-01-20",
        state: "NY",
        phone: "7185550103",
        preferredLanguage: "MANDARIN",
        otherLanguages: ["CANTONESE"],
        payer: "MEDICARE_ADVANTAGE",
      },
      {
        firstName: "Wing",
        lastName: "Ho",
        chineseName: "何永",
        dateOfBirth: "1944-11-02",
        state: "NY",
        phone: "2125550104",
        preferredLanguage: "CANTONESE",
        payer: "MEDICARE",
      },
      {
        firstName: "Yuk Lan",
        lastName: "Kwok",
        chineseName: "郭玉蘭",
        dateOfBirth: "1950-06-18",
        state: "NY",
        phone: "2125550105",
        preferredLanguage: "CANTONESE",
        payer: "MEDICARE",
      },
    ])
    .returning();

  await db.insert(schema.familyContacts).values([
    {
      patientId: mrsWong.id,
      name: "Amy Wong",
      relationship: "Daughter 女兒",
      phone: "9175550111",
      preferredLanguage: "ENGLISH",
      hipaaAuthorization: true,
      authorizationSignedAt: new Date("2026-11-20T15:00:00Z"),
      notifyAppointments: true,
    },
    {
      patientId: mrChan.id,
      name: "Chan Siu Ming",
      relationship: "Son 仔",
      phone: "6465550112",
      preferredLanguage: "CANTONESE",
      hipaaAuthorization: false, // not signed yet: notices to him are blocked
    },
  ]);

  const day = 24 * 3600 * 1000;
  const now = Date.now();

  await db.insert(schema.referrals).values([
    {
      patientId: mrsWong.id,
      sourceOrgId: clinic.id,
      referredById: referrer.id,
      reasons: ["DEPRESSION", "LONELINESS"],
      preferredModes: ["PHONE"],
      urgency: "SOON",
      notes: "Husband passed away in spring. Lives alone, low mood, sleeping poorly. Prefers phone; daughter helps with logistics.",
      status: "SUBMITTED",
      createdAt: new Date(now - 2 * day),
    },
    {
      patientId: mrChan.id,
      sourceOrgId: clinic.id,
      referredById: referrer.id,
      reasons: ["ANXIETY", "FAMILY_CONFLICT"],
      preferredModes: ["PHONE", "VIDEO"],
      urgency: "ROUTINE",
      notes: "Speaks Toisanese best. Worries a lot about money and his son's family.",
      status: "SUBMITTED",
      createdAt: new Date(now - 6 * day),
    },
    {
      patientId: mrsLiu.id,
      sourceOrgId: pace.id,
      referredById: paceReferrer.id,
      reasons: ["DEMENTIA_CAREGIVER", "ANXIETY"],
      preferredModes: ["VIDEO"],
      urgency: "ROUTINE",
      notes: "Primary caregiver for husband with dementia; overwhelmed.",
      status: "TRIAGED",
      createdAt: new Date(now - 9 * day),
    },
  ]);

  const [hoReferral] = await db
    .insert(schema.referrals)
    .values({
      patientId: mrHo.id,
      sourceOrgId: pace.id,
      referredById: paceReferrer.id,
      reasons: ["ADJUSTMENT_TO_AGING", "GRIEF"],
      preferredModes: ["VIDEO", "IN_PERSON"],
      urgency: "ROUTINE",
      status: "ACTIVE",
      assignedClinicianId: mandy.id,
      createdAt: new Date(now - 60 * day),
    })
    .returning();

  const [kwokReferral] = await db
    .insert(schema.referrals)
    .values({
      patientId: mrsKwok.id,
      sourceOrgId: clinic.id,
      referredById: referrer.id,
      reasons: ["COGNITIVE_CONCERNS"],
      preferredModes: ["VIDEO"],
      status: "ACTIVE",
      assignedClinicianId: joyce.id,
      createdAt: new Date(now - 40 * day),
    })
    .returning();
  // Fill Joyce to capacity (2) so the roster shows a full clinician.
  await db.insert(schema.referrals).values({
    patientId: mrsKwok.id,
    sourceOrgId: clinic.id,
    referredById: referrer.id,
    reasons: ["ANXIETY"],
    preferredModes: ["VIDEO"],
    status: "SCHEDULED",
    assignedClinicianId: joyce.id,
    createdAt: new Date(now - 30 * day),
  });

  await db.insert(schema.appointments).values([
    { referralId: hoReferral.id, patientId: mrHo.id, clinicianId: mandy.id, startsAt: new Date(now - 50 * day), mode: "IN_PERSON", status: "COMPLETED" },
    { referralId: hoReferral.id, patientId: mrHo.id, clinicianId: mandy.id, startsAt: new Date(now - 36 * day), mode: "VIDEO", status: "COMPLETED" },
    { referralId: hoReferral.id, patientId: mrHo.id, clinicianId: mandy.id, startsAt: new Date(now - 22 * day), mode: "VIDEO", status: "COMPLETED" },
    { referralId: hoReferral.id, patientId: mrHo.id, clinicianId: mandy.id, startsAt: new Date(now + 6 * day), mode: "VIDEO" },
    { referralId: kwokReferral.id, patientId: mrsKwok.id, clinicianId: joyce.id, startsAt: new Date(now - 20 * day), mode: "VIDEO", status: "COMPLETED" },
  ]);

  console.info(`Seeded demo data. Every demo account uses the password "${DEMO_PASSWORD}":`);
  console.info("  coordinator@yue.test  (care coordinator)");
  console.info("  referrer@clinic.test  (partner clinic)");
  console.info("  mandy.ho@yue.test     (clinician)");
  console.info("  admin@yue.test        (admin)");
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
