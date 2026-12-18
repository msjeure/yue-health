import { describe, expect, it } from "vitest";
import { matchClinicians, type ClinicianProfile, type MatchCriteria } from "./matching";

const base: ClinicianProfile = {
  id: "c",
  displayName: "Base",
  licenseStates: ["NY"],
  languages: ["CANTONESE", "ENGLISH"],
  payers: ["MEDICARE", "MEDICAID"],
  specialties: ["DEPRESSION"],
  modes: ["VIDEO", "PHONE"],
  weeklyCapacity: 20,
  activeCaseload: 10,
  acceptingNew: true,
};
const clin = (o: Partial<ClinicianProfile>): ClinicianProfile => ({ ...base, ...o });

const criteria: MatchCriteria = {
  patientState: "ny",
  payer: "MEDICARE",
  preferredLanguage: "CANTONESE",
  otherLanguages: [],
  reasons: ["DEPRESSION", "LONELINESS"],
  preferredModes: ["PHONE"],
};

describe("matchClinicians", () => {
  it("excludes clinicians who fail hard requirements, with every reason listed", () => {
    const r = matchClinicians(
      [
        clin({ id: "ok" }),
        clin({ id: "nj", licenseStates: ["NJ"] }),
        clin({ id: "payer", payers: ["COMMERCIAL"] }),
        clin({ id: "lang", languages: ["MANDARIN", "ENGLISH"] }),
        clin({ id: "full", activeCaseload: 20 }),
        clin({ id: "closed", acceptingNew: false }),
        clin({ id: "multi", licenseStates: ["CA"], payers: ["COMMERCIAL"] }),
      ],
      criteria,
    );
    expect(r.ranked.map((x) => x.clinician.id)).toEqual(["ok"]);
    const ex = Object.fromEntries(r.excluded.map((e) => [e.clinician.id, e.exclusions]));
    expect(ex).toEqual({
      nj: ["NOT_LICENSED_IN_STATE"],
      payer: ["PAYER_NOT_ACCEPTED"],
      lang: ["NO_SHARED_LANGUAGE"],
      full: ["AT_CAPACITY"],
      closed: ["NOT_ACCEPTING_NEW"],
      multi: ["NOT_LICENSED_IN_STATE", "PAYER_NOT_ACCEPTED"],
    });
  });

  it("lets self-pay patients see clinicians on any panel", () => {
    const r = matchClinicians([clin({ payers: ["COMMERCIAL"] })], { ...criteria, payer: "SELF_PAY" });
    expect(r.ranked).toHaveLength(1);
  });

  it("ranks preferred-language matches above secondary-language matches", () => {
    const r = matchClinicians(
      [clin({ id: "mandarin", displayName: "M", languages: ["MANDARIN"] }), clin({ id: "canto", displayName: "C" })],
      { ...criteria, otherLanguages: ["MANDARIN"] },
    );
    expect(r.ranked.map((x) => x.clinician.id)).toEqual(["canto", "mandarin"]);
    expect(r.ranked[1].reasons.map((x) => x.code)).toContain("SECONDARY_LANGUAGE");
  });

  it("gives Taishanese speakers a dialect bonus for an exact match", () => {
    const q: MatchCriteria = { ...criteria, preferredLanguage: "TAISHANESE", otherLanguages: ["CANTONESE"] };
    const r = matchClinicians(
      [clin({ id: "canto", displayName: "A" }), clin({ id: "toisan", displayName: "B", languages: ["TAISHANESE", "CANTONESE"] })],
      q,
    );
    expect(r.ranked[0].clinician.id).toBe("toisan");
    expect(r.ranked[0].reasons.map((x) => x.code)).toContain("DIALECT_MATCH");
  });

  it("caps the specialty bonus and prefers in-person when it is needed", () => {
    const many = clin({
      id: "many",
      displayName: "A",
      specialties: ["DEPRESSION", "LONELINESS", "GRIEF", "ANXIETY"],
    });
    const inPerson = clin({ id: "inperson", displayName: "B", modes: ["PHONE", "IN_PERSON"] });
    const q = { ...criteria, reasons: ["DEPRESSION", "LONELINESS", "GRIEF", "ANXIETY"] as MatchCriteria["reasons"] };
    const withoutNeed = matchClinicians([many, inPerson], q);
    expect(withoutNeed.ranked[0].clinician.id).toBe("many");
    const withNeed = matchClinicians([many, inPerson], { ...q, needsInPerson: true });
    expect(withNeed.ranked[0].clinician.id).toBe("inperson");
  });

  it("breaks ties by open capacity", () => {
    const r = matchClinicians(
      [clin({ id: "busy", displayName: "A", activeCaseload: 18 }), clin({ id: "free", displayName: "Z", activeCaseload: 18 - 0, weeklyCapacity: 40 })],
      criteria,
    );
    expect(r.ranked[0].clinician.id).toBe("free");
  });
});
