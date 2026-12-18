"use client";

import { useActionState } from "react";
import { LANGUAGES, PAYERS, SPECIALTIES, URGENCIES, VISIT_MODES } from "@/lib/enums";
import type { Dict } from "@/i18n/dictionaries";
import { submitReferral, type ReferState } from "./actions";

interface Props {
  f: Dict["refer"];
  enums: Dict["enums"];
  orgs: { id: string; label: string }[] | null; // null: referrer's own org is used
}

const initial: ReferState = { ok: false, errors: [], values: {}, attempt: 0 };

export function ReferralForm({ f, enums, orgs }: Props) {
  const [state, action, pending] = useActionState(submitReferral, initial);
  const bad = (k: string) => state.errors.includes(k);
  const err = (k: string) => (bad(k) ? <span className="field-error">{f.invalidField}</span> : null);
  const cls = (k: string) => (bad(k) ? "has-error" : undefined);
  // Refill after a failed submit; fall back to the given default on first render.
  const val = (k: string, fallback = "") => (state.attempt ? (state.values[k]?.[0] ?? "") : fallback);
  const has = (k: string, v: string) => state.values[k]?.includes(v) ?? false;

  if (state.ok) {
    return (
      <div className="card">
        <div className="alert ok">{f.success}</div>
        <button type="button" onClick={() => window.location.reload()}>
          {f.another}
        </button>
      </div>
    );
  }

  return (
    <form key={state.attempt} action={action} className="stack" noValidate>
      {state.errors.length > 0 && <div className="alert error">{f.errors}</div>}

      <fieldset>
        <legend>{f.sectionPatient}</legend>
        {orgs && (
          <label className={cls("sourceOrgId")}>
            {f.sourceOrg}
            <select name="sourceOrgId" required defaultValue={val("sourceOrgId", orgs[0]?.id)}>
              {orgs.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
            {err("sourceOrgId")}
          </label>
        )}
        <div className="row">
          <label className={cls("lastName")}>
            {f.lastName}
            <input name="lastName" defaultValue={val("lastName")} required autoComplete="off" />
            {err("lastName")}
          </label>
          <label className={cls("firstName")}>
            {f.firstName}
            <input name="firstName" defaultValue={val("firstName")} required autoComplete="off" />
            {err("firstName")}
          </label>
          <label>
            {f.chineseName}
            <input name="chineseName" defaultValue={val("chineseName")} autoComplete="off" lang="zh-Hant" />
          </label>
        </div>
        <div className="row">
          <label className={cls("dateOfBirth")}>
            {f.dob}
            <input name="dateOfBirth" defaultValue={val("dateOfBirth")} type="date" required />
            {err("dateOfBirth")}
          </label>
          <label className={cls("phone")}>
            {f.phone}
            <input name="phone" defaultValue={val("phone")} type="tel" required autoComplete="off" />
            {err("phone")}
          </label>
          <label className={cls("state")}>
            {f.state}
            <input name="state" defaultValue={val("state", "NY")} maxLength={2} required />
            {err("state")}
          </label>
        </div>
        <div className="row">
          <label>
            {f.preferredLanguage}
            <select name="preferredLanguage" defaultValue={val("preferredLanguage", "CANTONESE")}>
              {LANGUAGES.map((l) => (
                <option key={l} value={l}>
                  {enums.language[l]}
                </option>
              ))}
            </select>
          </label>
          <label>
            {f.payer}
            <select name="payer" defaultValue={val("payer", "MEDICARE")}>
              {PAYERS.map((p) => (
                <option key={p} value={p}>
                  {enums.payer[p]}
                </option>
              ))}
            </select>
          </label>
          <label>
            {f.memberId}
            <input name="insuranceMemberId" defaultValue={val("insuranceMemberId")} autoComplete="off" />
          </label>
        </div>
        <div>
          <div className="small" style={{ fontWeight: 500, marginBottom: ".3rem" }}>
            {f.otherLanguages}
          </div>
          <div className="checks">
            {LANGUAGES.map((l) => (
              <label key={l} className="check">
                <input type="checkbox" name="otherLanguages" value={l} defaultChecked={has("otherLanguages", l)} />
                {enums.language[l]}
              </label>
            ))}
          </div>
        </div>
      </fieldset>

      <fieldset>
        <legend>{f.sectionReferral}</legend>
        <div className={cls("reasons")}>
          <div className="small" style={{ fontWeight: 500, marginBottom: ".3rem" }}>
            {f.reasons} {err("reasons")}
          </div>
          <div className="checks">
            {SPECIALTIES.map((s) => (
              <label key={s} className="check">
                <input type="checkbox" name="reasons" value={s} defaultChecked={has("reasons", s)} />
                {enums.specialty[s]}
              </label>
            ))}
          </div>
        </div>
        <div className="row">
          <div>
            <div className="small" style={{ fontWeight: 500, marginBottom: ".3rem" }}>
              {f.preferredModes}
            </div>
            <div className="checks">
              {VISIT_MODES.map((m) => (
                <label key={m} className="check">
                  <input type="checkbox" name="preferredModes" value={m} defaultChecked={has("preferredModes", m)} />
                  {enums.mode[m]}
                </label>
              ))}
            </div>
          </div>
          <label>
            {f.urgency}
            <select name="urgency" defaultValue={val("urgency", "ROUTINE")}>
              {URGENCIES.map((u) => (
                <option key={u} value={u}>
                  {enums.urgency[u]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label>
          {f.notes}
          <textarea name="notes" maxLength={2000} defaultValue={val("notes")} />
          <span className="muted small" style={{ fontWeight: 400 }}>
            {f.notesHint}
          </span>
        </label>
      </fieldset>

      <fieldset>
        <legend>{f.sectionFamily}</legend>
        <div className="row">
          <label className={cls("familyName")}>
            {f.familyName}
            <input name="familyName" defaultValue={val("familyName")} autoComplete="off" />
            {err("familyName")}
          </label>
          <label className={cls("familyRelationship")}>
            {f.relationship}
            <input name="familyRelationship" defaultValue={val("familyRelationship")} autoComplete="off" />
            {err("familyRelationship")}
          </label>
          <label className={cls("familyPhone")}>
            {f.familyPhone}
            <input name="familyPhone" defaultValue={val("familyPhone")} type="tel" autoComplete="off" />
            {err("familyPhone")}
          </label>
          <label>
            {f.familyLanguage}
            <select name="familyLanguage" defaultValue={val("familyLanguage")}>
              <option value="">—</option>
              {LANGUAGES.map((l) => (
                <option key={l} value={l}>
                  {enums.language[l]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="check">
          <input type="checkbox" name="hipaaAuthorization" defaultChecked={has("hipaaAuthorization", "on")} />
          {f.hipaaAuthorization}
        </label>
        <label className={`check ${cls("notifyAppointments") ?? ""}`}>
          <input type="checkbox" name="notifyAppointments" defaultChecked={has("notifyAppointments", "on")} />
          {f.notifyAppointments}{" "}
          {bad("notifyAppointments") && <span className="field-error">{f.needsAuthorization}</span>}
        </label>
      </fieldset>

      <div>
        <button type="submit" disabled={pending}>
          {f.submit}
        </button>
      </div>
    </form>
  );
}
