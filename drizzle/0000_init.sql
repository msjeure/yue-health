CREATE TYPE "public"."appointment_status" AS ENUM('SCHEDULED', 'COMPLETED', 'NO_SHOW', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."language" AS ENUM('CANTONESE', 'TAISHANESE', 'MANDARIN', 'ENGLISH');--> statement-breakpoint
CREATE TYPE "public"."notification_status" AS ENUM('QUEUED', 'SENT', 'BLOCKED_NO_CONSENT', 'FAILED');--> statement-breakpoint
CREATE TYPE "public"."org_type" AS ENUM('INTERNAL', 'CLINIC', 'PACE', 'HEALTH_PLAN', 'SENIOR_LIVING', 'COMMUNITY_ORG');--> statement-breakpoint
CREATE TYPE "public"."payer" AS ENUM('MEDICARE', 'MEDICARE_ADVANTAGE', 'MEDICAID', 'COMMERCIAL', 'SELF_PAY');--> statement-breakpoint
CREATE TYPE "public"."referral_status" AS ENUM('SUBMITTED', 'TRIAGED', 'MATCHED', 'SCHEDULED', 'ACTIVE', 'CLOSED', 'DECLINED');--> statement-breakpoint
CREATE TYPE "public"."role" AS ENUM('ADMIN', 'COORDINATOR', 'CLINICIAN', 'REFERRER');--> statement-breakpoint
CREATE TYPE "public"."specialty" AS ENUM('DEPRESSION', 'ANXIETY', 'GRIEF', 'LONELINESS', 'DEMENTIA_CAREGIVER', 'COGNITIVE_CONCERNS', 'ADJUSTMENT_TO_AGING', 'FAMILY_CONFLICT', 'TRAUMA', 'SLEEP');--> statement-breakpoint
CREATE TYPE "public"."urgency" AS ENUM('ROUTINE', 'SOON', 'URGENT');--> statement-breakpoint
CREATE TYPE "public"."visit_mode" AS ENUM('VIDEO', 'PHONE', 'IN_PERSON');--> statement-breakpoint
CREATE TABLE "appointments" (
	"id" text PRIMARY KEY NOT NULL,
	"referral_id" text NOT NULL,
	"patient_id" text NOT NULL,
	"clinician_id" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"duration_min" integer DEFAULT 50 NOT NULL,
	"mode" "visit_mode" NOT NULL,
	"status" "appointment_status" DEFAULT 'SCHEDULED' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text,
	"action" text NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" text NOT NULL,
	"patient_id" text,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "clinicians" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"display_name" text NOT NULL,
	"display_name_zh" text,
	"credential" text NOT NULL,
	"license_states" text[] NOT NULL,
	"languages" "language"[] NOT NULL,
	"payers" "payer"[] NOT NULL,
	"specialties" "specialty"[] NOT NULL,
	"modes" "visit_mode"[] NOT NULL,
	"weekly_capacity" integer NOT NULL,
	"accepting_new" boolean DEFAULT true NOT NULL,
	"in_person_location" text,
	CONSTRAINT "clinicians_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "family_contacts" (
	"id" text PRIMARY KEY NOT NULL,
	"patient_id" text NOT NULL,
	"name" text NOT NULL,
	"relationship" text NOT NULL,
	"phone" text NOT NULL,
	"preferred_language" "language" NOT NULL,
	"hipaa_authorization" boolean DEFAULT false NOT NULL,
	"authorization_signed_at" timestamp with time zone,
	"notify_appointments" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" text PRIMARY KEY NOT NULL,
	"patient_id" text NOT NULL,
	"family_contact_id" text,
	"to_phone" text NOT NULL,
	"template" text NOT NULL,
	"locale" text NOT NULL,
	"body" text NOT NULL,
	"status" "notification_status" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "organizations" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"name_zh" text,
	"type" "org_type" NOT NULL,
	"state" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "patients" (
	"id" text PRIMARY KEY NOT NULL,
	"first_name" text NOT NULL,
	"last_name" text NOT NULL,
	"chinese_name" text,
	"date_of_birth" date NOT NULL,
	"state" text NOT NULL,
	"phone" text NOT NULL,
	"preferred_language" "language" NOT NULL,
	"other_languages" "language"[] DEFAULT '{}' NOT NULL,
	"payer" "payer" NOT NULL,
	"insurance_member_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "referrals" (
	"id" text PRIMARY KEY NOT NULL,
	"patient_id" text NOT NULL,
	"source_org_id" text NOT NULL,
	"referred_by_id" text NOT NULL,
	"reasons" "specialty"[] NOT NULL,
	"preferred_modes" "visit_mode"[] NOT NULL,
	"urgency" "urgency" DEFAULT 'ROUTINE' NOT NULL,
	"notes" text,
	"status" "referral_status" DEFAULT 'SUBMITTED' NOT NULL,
	"assigned_clinician_id" text,
	"decline_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"name" text NOT NULL,
	"password_hash" text NOT NULL,
	"role" "role" NOT NULL,
	"org_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_referral_id_referrals_id_fk" FOREIGN KEY ("referral_id") REFERENCES "public"."referrals"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_patient_id_patients_id_fk" FOREIGN KEY ("patient_id") REFERENCES "public"."patients"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_clinician_id_clinicians_id_fk" FOREIGN KEY ("clinician_id") REFERENCES "public"."clinicians"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinicians" ADD CONSTRAINT "clinicians_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "family_contacts" ADD CONSTRAINT "family_contacts_patient_id_patients_id_fk" FOREIGN KEY ("patient_id") REFERENCES "public"."patients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_patient_id_patients_id_fk" FOREIGN KEY ("patient_id") REFERENCES "public"."patients"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_family_contact_id_family_contacts_id_fk" FOREIGN KEY ("family_contact_id") REFERENCES "public"."family_contacts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_patient_id_patients_id_fk" FOREIGN KEY ("patient_id") REFERENCES "public"."patients"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_source_org_id_organizations_id_fk" FOREIGN KEY ("source_org_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_referred_by_id_users_id_fk" FOREIGN KEY ("referred_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_assigned_clinician_id_clinicians_id_fk" FOREIGN KEY ("assigned_clinician_id") REFERENCES "public"."clinicians"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "appointments_patient_idx" ON "appointments" USING btree ("patient_id","starts_at");--> statement-breakpoint
CREATE INDEX "audit_patient_idx" ON "audit_logs" USING btree ("patient_id","at");--> statement-breakpoint
CREATE INDEX "referrals_status_idx" ON "referrals" USING btree ("status");