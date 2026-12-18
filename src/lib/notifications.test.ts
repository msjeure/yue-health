import { describe, expect, it } from "vitest";
import { composeNotice, type FamilyForNotice, type PatientForNotice } from "./notifications";

const patient: PatientForNotice = { firstName: "Wai Man", phone: "2125550111", preferredLanguage: "CANTONESE" };
const daughter: FamilyForNotice = {
  name: "Amy",
  phone: "2125550122",
  preferredLanguage: "ENGLISH",
  hipaaAuthorization: true,
  notifyAppointments: true,
};
const startsAt = new Date("2027-03-04T15:00:00Z"); // 10:00 New York time

describe("composeNotice", () => {
  it("writes to the patient in written Cantonese", () => {
    const r = composeNotice({ template: "APPOINTMENT_SCHEDULED", patient, startsAt, mode: "PHONE", careTeamPhone: "(212) 555-0100" });
    expect(r.allowed).toBe(true);
    if (!r.allowed) return;
    expect(r.locale).toBe("zh-Hant");
    expect(r.toPhone).toBe(patient.phone);
    expect(r.body).toContain("Wai Man你好");
    expect(r.body).toContain("電話");
    expect(r.body).toContain("(212) 555-0100");
  });

  it("writes to an authorized family member in their own language", () => {
    const r = composeNotice({ template: "APPOINTMENT_REMINDER", patient, family: daughter, startsAt, mode: "VIDEO", careTeamPhone: "x" });
    expect(r).toMatchObject({ allowed: true, locale: "en", toPhone: daughter.phone });
    if (r.allowed) expect(r.body).toMatch(/Amy: Wai Man has a video appointment on .*10:00/);
  });

  it("blocks family notices without a HIPAA authorization or opt-in", () => {
    expect(composeNotice({ template: "PLEASE_CALL_US", patient, family: { ...daughter, hipaaAuthorization: false }, careTeamPhone: "x" })).toEqual({
      allowed: false,
      reason: "NO_HIPAA_AUTHORIZATION",
    });
    expect(composeNotice({ template: "PLEASE_CALL_US", patient, family: { ...daughter, notifyAppointments: false }, careTeamPhone: "x" })).toEqual({
      allowed: false,
      reason: "NOT_OPTED_IN",
    });
  });

  it("never mentions therapy or mental health in any template", () => {
    const words = /therapy|therapist|mental|counsel|心理|治療|治疗|輔導|辅导|精神/i;
    for (const template of ["APPOINTMENT_SCHEDULED", "APPOINTMENT_REMINDER", "PLEASE_CALL_US"] as const) {
      for (const lang of ["CANTONESE", "MANDARIN", "ENGLISH"] as const) {
        for (const fam of [undefined, { ...daughter, preferredLanguage: lang }]) {
          const r = composeNotice({ template, patient: { ...patient, preferredLanguage: lang }, family: fam, startsAt, mode: "VIDEO", careTeamPhone: "x" });
          if (r.allowed) expect(r.body).not.toMatch(words);
        }
      }
    }
  });
});
