// Yue Health data model (Drizzle ORM, PostgreSQL).
//
// Everything in patients, family_contacts, referrals, appointments and
// notifications is PHI. Never load real patient data into an environment that
// is not covered by a signed Business Associate Agreement (BAA).

import { relations } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { LANGUAGES, PAYERS, SPECIALTIES, URGENCIES, VISIT_MODES } from "@/lib/enums";

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const roleEnum = pgEnum("role", [
  "ADMIN",
  "COORDINATOR", // care coordinator: triages referrals, matches clinicians
  "CLINICIAN",
  "REFERRER", // staff at a partner clinic / PACE / health plan
]);

export const orgTypeEnum = pgEnum("org_type", [
  "INTERNAL",
  "CLINIC",
  "PACE",
  "HEALTH_PLAN",
  "SENIOR_LIVING",
  "COMMUNITY_ORG",
]);

export const languageEnum = pgEnum("language", LANGUAGES);

export const payerEnum = pgEnum("payer", PAYERS);

export const specialtyEnum = pgEnum("specialty", SPECIALTIES);

export const visitModeEnum = pgEnum("visit_mode", VISIT_MODES);
export const urgencyEnum = pgEnum("urgency", URGENCIES);

export const referralStatusEnum = pgEnum("referral_status", [
  "SUBMITTED",
  "TRIAGED",
  "MATCHED",
  "SCHEDULED",
  "ACTIVE",
  "CLOSED",
  "DECLINED",
]);

export const appointmentStatusEnum = pgEnum("appointment_status", [
  "SCHEDULED",
  "COMPLETED",
  "NO_SHOW",
  "CANCELLED",
]);

export const notificationStatusEnum = pgEnum("notification_status", [
  "QUEUED",
  "SENT",
  "BLOCKED_NO_CONSENT",
  "FAILED",
]);

export const organizations = pgTable("organizations", {
  id: id(),
  name: text("name").notNull(),
  nameZh: text("name_zh"),
  type: orgTypeEnum("type").notNull(),
  state: text("state").notNull(), // two-letter US state
  createdAt: createdAt(),
});

export const users = pgTable("users", {
  id: id(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  role: roleEnum("role").notNull(),
  orgId: text("org_id").references(() => organizations.id),
  createdAt: createdAt(),
});

export const clinicians = pgTable("clinicians", {
  id: id(),
  userId: text("user_id")
    .notNull()
    .unique()
    .references(() => users.id),
  displayName: text("display_name").notNull(),
  displayNameZh: text("display_name_zh"),
  credential: text("credential").notNull(), // LCSW, LMHC, LMFT, PsyD, PMHNP ...
  licenseStates: text("license_states").array().notNull(),
  languages: languageEnum("languages").array().notNull(),
  payers: payerEnum("payers").array().notNull(),
  specialties: specialtyEnum("specialties").array().notNull(),
  modes: visitModeEnum("modes").array().notNull(),
  weeklyCapacity: integer("weekly_capacity").notNull(), // max active patients
  acceptingNew: boolean("accepting_new").notNull().default(true),
  inPersonLocation: text("in_person_location"),
});

export const patients = pgTable("patients", {
  id: id(),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  chineseName: text("chinese_name"),
  dateOfBirth: date("date_of_birth").notNull(),
  state: text("state").notNull(),
  phone: text("phone").notNull(),
  preferredLanguage: languageEnum("preferred_language").notNull(),
  otherLanguages: languageEnum("other_languages").array().notNull().default([]),
  payer: payerEnum("payer").notNull(),
  insuranceMemberId: text("insurance_member_id"),
  createdAt: createdAt(),
});

/** A family member or caregiver. We only contact them about the patient if the
 *  patient has signed a HIPAA authorization naming them. */
export const familyContacts = pgTable("family_contacts", {
  id: id(),
  patientId: text("patient_id")
    .notNull()
    .references(() => patients.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  relationship: text("relationship").notNull(),
  phone: text("phone").notNull(),
  preferredLanguage: languageEnum("preferred_language").notNull(),
  hipaaAuthorization: boolean("hipaa_authorization").notNull().default(false),
  authorizationSignedAt: timestamp("authorization_signed_at", { withTimezone: true }),
  notifyAppointments: boolean("notify_appointments").notNull().default(false),
});

export const referrals = pgTable(
  "referrals",
  {
    id: id(),
    patientId: text("patient_id")
      .notNull()
      .references(() => patients.id),
    sourceOrgId: text("source_org_id")
      .notNull()
      .references(() => organizations.id),
    referredById: text("referred_by_id")
      .notNull()
      .references(() => users.id),
    reasons: specialtyEnum("reasons").array().notNull(),
    preferredModes: visitModeEnum("preferred_modes").array().notNull(),
    urgency: urgencyEnum("urgency").notNull().default("ROUTINE"),
    notes: text("notes"),
    status: referralStatusEnum("status").notNull().default("SUBMITTED"),
    assignedClinicianId: text("assigned_clinician_id").references(() => clinicians.id),
    declineReason: text("decline_reason"),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [index("referrals_status_idx").on(t.status)],
);

export const appointments = pgTable(
  "appointments",
  {
    id: id(),
    referralId: text("referral_id")
      .notNull()
      .references(() => referrals.id),
    patientId: text("patient_id")
      .notNull()
      .references(() => patients.id),
    clinicianId: text("clinician_id")
      .notNull()
      .references(() => clinicians.id),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    durationMin: integer("duration_min").notNull().default(50),
    mode: visitModeEnum("mode").notNull(),
    status: appointmentStatusEnum("status").notNull().default("SCHEDULED"),
    createdAt: createdAt(),
  },
  (t) => [index("appointments_patient_idx").on(t.patientId, t.startsAt)],
);

export const notifications = pgTable("notifications", {
  id: id(),
  patientId: text("patient_id")
    .notNull()
    .references(() => patients.id),
  familyContactId: text("family_contact_id").references(() => familyContacts.id),
  toPhone: text("to_phone").notNull(),
  template: text("template").notNull(),
  locale: text("locale").notNull(),
  body: text("body").notNull(),
  status: notificationStatusEnum("status").notNull(),
  createdAt: createdAt(),
});

/** Append-only record of who viewed or changed PHI (HIPAA §164.312(b)). */
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: id(),
    userId: text("user_id").references(() => users.id),
    action: text("action").notNull(), // VIEW, CREATE, UPDATE, ASSIGN, NOTIFY, LOGIN ...
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    patientId: text("patient_id"),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_patient_idx").on(t.patientId, t.at)],
);

// ---- relations (for the relational query API) ----

export const organizationsRelations = relations(organizations, ({ many }) => ({
  users: many(users),
  referrals: many(referrals),
}));

export const usersRelations = relations(users, ({ one }) => ({
  org: one(organizations, { fields: [users.orgId], references: [organizations.id] }),
  clinician: one(clinicians, { fields: [users.id], references: [clinicians.userId] }),
}));

export const cliniciansRelations = relations(clinicians, ({ one, many }) => ({
  user: one(users, { fields: [clinicians.userId], references: [users.id] }),
  referrals: many(referrals),
  appointments: many(appointments),
}));

export const patientsRelations = relations(patients, ({ many }) => ({
  familyContacts: many(familyContacts),
  referrals: many(referrals),
  appointments: many(appointments),
  notifications: many(notifications),
}));

export const familyContactsRelations = relations(familyContacts, ({ one }) => ({
  patient: one(patients, { fields: [familyContacts.patientId], references: [patients.id] }),
}));

export const referralsRelations = relations(referrals, ({ one, many }) => ({
  patient: one(patients, { fields: [referrals.patientId], references: [patients.id] }),
  sourceOrg: one(organizations, { fields: [referrals.sourceOrgId], references: [organizations.id] }),
  referredBy: one(users, { fields: [referrals.referredById], references: [users.id] }),
  assignedClinician: one(clinicians, {
    fields: [referrals.assignedClinicianId],
    references: [clinicians.id],
  }),
  appointments: many(appointments),
}));

export const appointmentsRelations = relations(appointments, ({ one }) => ({
  referral: one(referrals, { fields: [appointments.referralId], references: [referrals.id] }),
  patient: one(patients, { fields: [appointments.patientId], references: [patients.id] }),
  clinician: one(clinicians, { fields: [appointments.clinicianId], references: [clinicians.id] }),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  patient: one(patients, { fields: [notifications.patientId], references: [patients.id] }),
  familyContact: one(familyContacts, {
    fields: [notifications.familyContactId],
    references: [familyContacts.id],
  }),
}));

export type Language = (typeof languageEnum.enumValues)[number];
export type Payer = (typeof payerEnum.enumValues)[number];
export type Specialty = (typeof specialtyEnum.enumValues)[number];
export type VisitMode = (typeof visitModeEnum.enumValues)[number];
export type Role = (typeof roleEnum.enumValues)[number];
export type ReferralStatus = (typeof referralStatusEnum.enumValues)[number];
export type Urgency = (typeof urgencyEnum.enumValues)[number];
