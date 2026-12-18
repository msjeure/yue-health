import Link from "next/link";
import { redirect } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import type { ReferralStatus, Urgency } from "@/db/schema";
import { audit } from "@/lib/audit";
import { requireSession } from "@/lib/auth/session";
import { orgName, statusTone } from "@/lib/ui";
import { getDict } from "@/i18n/server";

const OPEN: ReferralStatus[] = ["SUBMITTED", "TRIAGED", "MATCHED", "SCHEDULED", "ACTIVE"];
const ALL: ReferralStatus[] = [...OPEN, "CLOSED", "DECLINED"];
const URGENCY_ORDER: Record<Urgency, number> = { URGENT: 0, SOON: 1, ROUTINE: 2 };

export default async function Dashboard({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; denied?: string }>;
}) {
  const session = await requireSession();
  if (session.role === "REFERRER") redirect("/refer");
  const { locale, t } = await getDict();
  const params = await searchParams;
  const filter = ALL.includes(params.status as ReferralStatus) ? (params.status as ReferralStatus) : null;
  const statuses = filter ? [filter] : OPEN;

  let clinicianId: string | null = null;
  if (session.role === "CLINICIAN") {
    const me = await db.query.clinicians.findFirst({ where: eq(schema.clinicians.userId, session.sub) });
    clinicianId = me?.id ?? "none";
  }

  const rows = await db.query.referrals.findMany({
    where: and(
      inArray(schema.referrals.status, statuses),
      clinicianId ? eq(schema.referrals.assignedClinicianId, clinicianId) : undefined,
    ),
    with: { patient: true, sourceOrg: true, assignedClinician: true },
  });
  rows.sort(
    (a, b) =>
      URGENCY_ORDER[a.urgency] - URGENCY_ORDER[b.urgency] || a.createdAt.getTime() - b.createdAt.getTime(),
  );

  await audit({ userId: session.sub, action: "VIEW", entityType: "referral_list", entityId: filter ?? "open" });

  const now = Date.now();
  return (
    <>
      {params.denied && <div className="alert warn">{t.common.deniedRole}</div>}
      <h1>{clinicianId ? t.dashboard.myCaseload : t.dashboard.title}</h1>
      <div className="tabs">
        <Link href="/dashboard" className={!filter ? "active" : ""}>
          {t.dashboard.filterAll}
        </Link>
        {ALL.map((s) => (
          <Link key={s} href={`/dashboard?status=${s}`} className={filter === s ? "active" : ""}>
            {t.enums.status[s]}
          </Link>
        ))}
      </div>
      {rows.length === 0 ? (
        <div className="card muted">{t.dashboard.empty}</div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{t.dashboard.patient}</th>
                <th>{t.dashboard.language}</th>
                <th>{t.dashboard.payer}</th>
                <th>{t.dashboard.urgency}</th>
                <th>{t.dashboard.source}</th>
                <th>{t.dashboard.waiting}</th>
                <th>{t.dashboard.status}</th>
                <th>{t.dashboard.clinician}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const days = Math.floor((now - r.createdAt.getTime()) / 86_400_000);
                return (
                  <tr key={r.id}>
                    <td>
                      <Link href={`/referrals/${r.id}`}>
                        {r.patient.chineseName ?? ""} {r.patient.firstName} {r.patient.lastName}
                      </Link>
                    </td>
                    <td>{t.enums.language[r.patient.preferredLanguage]}</td>
                    <td>{t.enums.payer[r.patient.payer]}</td>
                    <td>
                      <span className={`badge ${r.urgency === "ROUTINE" ? "grey" : "warn"}`}>
                        {t.enums.urgency[r.urgency]}
                      </span>
                    </td>
                    <td className="small">{orgName(r.sourceOrg, locale)}</td>
                    <td className={days >= 5 && r.status === "SUBMITTED" ? "field-error" : ""}>{t.common.days(days)}</td>
                    <td>
                      <span className={`badge ${statusTone(r.status)}`}>{t.enums.status[r.status]}</span>
                    </td>
                    <td className="small">{r.assignedClinician?.displayName ?? "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
