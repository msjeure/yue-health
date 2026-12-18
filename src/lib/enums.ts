// Enum values shared by the database schema and client components.
// (Client components import from here, not from the Drizzle schema.)
export const LANGUAGES = ["CANTONESE", "TAISHANESE", "MANDARIN", "ENGLISH"] as const;
export const PAYERS = ["MEDICARE", "MEDICARE_ADVANTAGE", "MEDICAID", "COMMERCIAL", "SELF_PAY"] as const;
export const SPECIALTIES = [
  "DEPRESSION",
  "ANXIETY",
  "GRIEF",
  "LONELINESS",
  "DEMENTIA_CAREGIVER",
  "COGNITIVE_CONCERNS",
  "ADJUSTMENT_TO_AGING",
  "FAMILY_CONFLICT",
  "TRAUMA",
  "SLEEP",
] as const;
export const VISIT_MODES = ["VIDEO", "PHONE", "IN_PERSON"] as const;
export const URGENCIES = ["ROUTINE", "SOON", "URGENT"] as const;
