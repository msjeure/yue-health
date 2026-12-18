import Link from "next/link";
import { asc, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { referralStatusEnum } from "@/db/schema";
import { audit } from "@/lib/audit";
import { requireSession } from "@/lib/auth/session";
import { VISIT_MODES } from "@/lib/enums";
import { matchClinicians } from "@/lib/matching";
import { checkInPersonRequirement, defaultWaiverEnd } from "@/lib/medicare";
import { clinicianProfiles, visitHistory } from "@/lib/queries";
import { orgName, statusTone } from "@/lib/ui";
import { fill, formatDate, getDict } from "@/i18n/server";
import { loadReferralFor } from "./access";
import { assignClinician, scheduleAppointment, sendNotice, setAppointmentStatus, updateStatus } from "./actions";

export default async function ReferralPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ msg?: string }>;
}) {
  const session = await requireSession(["COORDINATOR", "ADMIN", "CLINICIAN"]);
  const { id } = await params;
  const { msg } = await searchParams;
  const { locale, t } = await getDict();
  const r = t.referral;

  const referral = await loadReferralFor(session, id);
  const p = referral.patient;
  await audit({ userId: session.sub, action: "VIEW", entityType: "referral", entityId: id, patientId: p.id });

  const [appointments, notices, history] = await Promise.all([
    db.query.appointments.findMany({
      where: eq(schema.appointments.referralId, id),
      orderBy: [asc(schema.appointments.startsAt)],
      with: { clinician: true },
    }),
    db.query.notifications.findMany({
      where: eq(schema.notifications.patientId, p.id),
      orderBy: [desc(schema.notifications.createdAt)],
      limit: 10,
      with: { familyContact: true },
    }),
    visitHistory(p.id),
  ]);

  // Medicare in-person rule, checked for the next telehealth visit (or today).
  const now = new Date();
  const nextTelehealth = appointments.find((a) => a.status === "SCHEDULED" && a.mode !== "IN_PERSON" && a.startsAt > now);
  const waiverEnd = defaultWaiverEnd();
  const medicare = checkInPersonRequirement({
    payer: p.payer,
    visitDate: nextTelehealth?.startsAt ?? now,
    visitMode: "VIDEO",
    history,
    waiverEndsOn: waiverEnd,
  });
  const medicareText = fill(t.enums.medicare[medicare.status], {
    date: formatDate(waiverEnd, locale),
    last: medicare.lastInPerson ? formatDate(medicare.lastInPerson, locale) : "",
    through: medicare.validThrough ? formatDate(medicare.validThrough, locale) : "",
  });

  const isCoordinator = session.role === "COORDINATOR" || session.role === "ADMIN";
  const match = isCoordinator
    ? matchClinicians(await clinicianProfiles(), {
        patientState: p.state,
        payer: p.payer,
        preferredLanguage: p.preferredLanguage,
        otherLanguages: p.otherLanguages,
        reasons: referral.reasons,
        preferredModes: referral.preferredModes,
        needsInPerson: referral.preferredModes.includes("IN_PERSON") || medicare.status === "NEEDS_IN_PERSON",
      })
    : null;

  const flash = msg ? t.flash[msg] : undefined;
  const flashTone = msg?.startsWith("blocked") || msg === "not_eligible" || msg === "send_failed" || msg === "invalid" ? "error" : "ok";

  return (
    <>
      <p>
        <Link href="/dashboard">← {r.back}</Link>
      </p>
      {flash && <div className={`alert ${flashTone}`}>{flash}</div>}

      <h1>
        {p.chineseName} {p.firstName} {p.lastName}{" "}
        <span className={`badge ${statusTone(referral.status)}`}>{t.enums.status[referral.status]}</span>
      </h1>

      <div className="grid2">
        <section className="card">
          <h2>{t.refer.sectionPatient}</h2>
          <dl className="kv">
            <dt>{t.refer.dob}</dt>
            <dd>{formatDate(p.dateOfBirth, locale)}</dd>
            <dt>{r.contact}</dt>
            <dd>{p.phone.replace(/(\d{3})(\d{3})(\d{4})/, "($1) $2-$3")}</dd>
            <dt>{t.refer.preferredLanguage}</dt>
            <dd>
              {t.enums.language[p.preferredLanguage]}
              {p.otherLanguages.length > 0 && (
                <span className="muted"> · {p.otherLanguages.map((l) => t.enums.language[l]).join("、")}</span>
              )}
            </dd>
            <dt>{t.refer.payer}</dt>
            <dd>
              {t.enums.payer[p.payer]} {p.insuranceMemberId && <span className="muted small">#{p.insuranceMemberId}</span>}
            </dd>
            <dt>{t.refer.state}</dt>
            <dd>{p.state}</dd>
          </dl>

          <h3 style={{ marginTop: "1.25rem" }}>{r.family}</h3>
          {p.familyContacts.length === 0 && <p className="muted">{t.common.none}</p>}
          {p.familyContacts.map((f) => (
            <div key={f.id} style={{ marginBottom: ".6rem" }}>
              <div>
                {f.name} <span className="muted">· {f.relationship} · {t.enums.language[f.preferredLanguage]}</span>
              </div>
              {f.hipaaAuthorization ? (
                <span className="badge ok">{r.authorized}</span>
              ) : (
                <span className="badge danger">{r.notAuthorized}</span>
              )}
            </div>
          ))}
        </section>

        <section className="card">
          <h2>{t.refer.sectionReferral}</h2>
          <dl className="kv">
            <dt>{t.dashboard.source}</dt>
            <dd>
              {orgName(referral.sourceOrg, locale)} <span className="muted small">· {referral.referredBy.name}</span>
            </dd>
            <dt>{r.submitted}</dt>
            <dd>{formatDate(referral.createdAt, locale, true)}</dd>
            <dt>{t.refer.urgency}</dt>
            <dd>{t.enums.urgency[referral.urgency]}</dd>
            <dt>{r.reasons}</dt>
            <dd>
              <div className="reasons">
                {referral.reasons.map((s) => (
                  <span key={s} className="badge">
                    {t.enums.specialty[s]}
                  </span>
                ))}
              </div>
            </dd>
            <dt>{t.refer.preferredModes}</dt>
            <dd>{referral.preferredModes.map((m) => t.enums.mode[m]).join("、") || "—"}</dd>
            <dt>{r.assigned}</dt>
            <dd>
              {referral.assignedClinician
                ? `${referral.assignedClinician.displayNameZh ?? ""} ${referral.assignedClinician.displayName}, ${referral.assignedClinician.credential}`
                : "—"}
            </dd>
          </dl>
          {referral.notes && (
            <>
              <h3 style={{ marginTop: "1rem" }}>{r.notes}</h3>
              <p style={{ whiteSpace: "pre-wrap", margin: 0 }}>{referral.notes}</p>
            </>
          )}
          {referral.declineReason && <p className="muted">{referral.declineReason}</p>}

          <form action={updateStatus} className="inline-form" style={{ marginTop: "1.25rem" }}>
            <input type="hidden" name="referralId" value={id} />
            <label>
              {r.statusLabel}
              <select name="status" defaultValue={referral.status}>
                {referralStatusEnum.enumValues.map((s) => (
                  <option key={s} value={s}>
                    {t.enums.status[s]}
                  </option>
                ))}
              </select>
            </label>
            <label style={{ flex: 1 }}>
              {r.declineReason}
              <input name="declineReason" defaultValue={referral.declineReason ?? ""} />
            </label>
            <button type="submit" className="secondary">
              {t.common.save}
            </button>
          </form>
        </section>
      </div>

      {match && (
        <section className="card">
          <h2>{r.matches}</h2>
          {match.ranked.length === 0 && <div className="alert warn">{r.noMatches}</div>}
          {match.ranked.map((m) => (
            <div key={m.clinician.id} className="match">
              <div className="match-head">
                <div>
                  <strong>
                    {m.clinician.displayNameZh} {m.clinician.displayName}
                  </strong>{" "}
                  <span className="muted small">
                    {m.clinician.credential} · {r.openSlots(m.clinician.weeklyCapacity - m.clinician.activeCaseload)}
                  </span>
                </div>
                <form action={assignClinician}>
                  <input type="hidden" name="referralId" value={id} />
                  <input type="hidden" name="clinicianId" value={m.clinician.id} />
                  <button type="submit" disabled={referral.assignedClinicianId === m.clinician.id}>
                    {r.assign}
                  </button>
                </form>
              </div>
              <div className="reasons">
                <span className="badge grey">
                  {r.score} {m.score}
                </span>
                {m.reasons.map((x) => (
                  <span key={x.code} className="badge">
                    {t.enums.matchReason[x.code]}
                  </span>
                ))}
              </div>
            </div>
          ))}
          {match.excluded.length > 0 && (
            <details style={{ marginTop: "1rem" }}>
              <summary className="muted">
                {r.excluded} ({match.excluded.length})
              </summary>
              <ul className="small">
                {match.excluded.map((e) => (
                  <li key={e.clinician.id}>
                    {e.clinician.displayName}: {e.exclusions.map((x) => t.enums.exclusion[x]).join("；")}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      )}

      <div className="grid2">
        <section className="card">
          <h2>{r.appointments}</h2>
          <div
            className={`alert ${medicare.status === "NEEDS_IN_PERSON" ? "error" : medicare.status === "CHECK_PLAN" ? "warn" : "ok"}`}
          >
            <strong>{r.medicare}：</strong> {medicareText}
          </div>
          {appointments.length === 0 && <p className="muted">{r.noAppointments}</p>}
          {appointments.map((a) => (
            <div key={a.id} className="match">
              <div className="match-head">
                <span>
                  {formatDate(a.startsAt, locale, true)} · {t.enums.mode[a.mode]} · {a.clinician.displayName}
                </span>
                <span className={`badge ${a.status === "COMPLETED" ? "ok" : a.status === "SCHEDULED" ? "" : "grey"}`}>
                  {t.enums.appointmentStatus[a.status]}
                </span>
              </div>
              {a.status === "SCHEDULED" && (
                <div style={{ display: "flex", gap: ".4rem" }}>
                  {(["COMPLETED", "NO_SHOW", "CANCELLED"] as const).map((s) => (
                    <form key={s} action={setAppointmentStatus}>
                      <input type="hidden" name="referralId" value={id} />
                      <input type="hidden" name="appointmentId" value={a.id} />
                      <input type="hidden" name="status" value={s} />
                      <button type="submit" className="secondary small">
                        {t.enums.appointmentAction[s]}
                      </button>
                    </form>
                  ))}
                </div>
              )}
            </div>
          ))}
          {referral.assignedClinicianId && (
            <form action={scheduleAppointment} className="inline-form" style={{ marginTop: "1rem" }}>
              <input type="hidden" name="referralId" value={id} />
              <label>
                {r.startsAt}
                <input name="startsAt" type="datetime-local" required />
              </label>
              <label>
                {r.mode}
                <select name="mode" defaultValue={referral.preferredModes[0] ?? "PHONE"}>
                  {VISIT_MODES.map((m) => (
                    <option key={m} value={m}>
                      {t.enums.mode[m]}
                    </option>
                  ))}
                </select>
              </label>
              <button type="submit">{r.scheduleSubmit}</button>
            </form>
          )}
        </section>

        <section className="card">
          <h2>{r.notify}</h2>
          <form action={sendNotice} className="inline-form">
            <input type="hidden" name="referralId" value={id} />
            <label>
              {r.notifyTo}
              <select name="recipient">
                <option value="patient">
                  {r.patientSelf} · {t.enums.language[p.preferredLanguage]}
                </option>
                {p.familyContacts.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({f.relationship}) · {t.enums.language[f.preferredLanguage]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {r.notifyTemplate}
              <select name="template">
                {(["APPOINTMENT_SCHEDULED", "APPOINTMENT_REMINDER", "PLEASE_CALL_US"] as const).map((x) => (
                  <option key={x} value={x}>
                    {t.enums.template[x]}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit">{r.notifySubmit}</button>
          </form>

          <h3 style={{ marginTop: "1.25rem" }}>{r.notices}</h3>
          {notices.length === 0 && <p className="muted">{r.noNotices}</p>}
          {notices.map((n) => (
            <div key={n.id} className="small" style={{ borderTop: "1px solid var(--line)", padding: ".5rem 0" }}>
              <div className="muted">
                {formatDate(n.createdAt, locale, true)} · {n.familyContact?.name ?? r.patientSelf} ·{" "}
                <span className={`badge ${n.status === "SENT" ? "ok" : "danger"}`}>{t.enums.notificationStatus[n.status]}</span>
              </div>
              {n.body && <div>{n.body}</div>}
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
