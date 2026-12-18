import { requireSession } from "@/lib/auth/session";
import { clinicianProfiles } from "@/lib/queries";
import { getDict } from "@/i18n/server";

export default async function CliniciansPage() {
  await requireSession(["COORDINATOR", "ADMIN", "CLINICIAN"]);
  const { t } = await getDict();
  const c = t.clinicians;
  const rows = (await clinicianProfiles()).sort((a, b) => a.displayName.localeCompare(b.displayName));

  return (
    <>
      <h1>{c.title}</h1>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>{c.name}</th>
              <th>{c.credential}</th>
              <th>{c.licensed}</th>
              <th>{c.languages}</th>
              <th>{c.payers}</th>
              <th>{c.caseload}</th>
              <th>{c.accepting}</th>
              <th>{c.inPerson}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((x) => {
              const full = x.activeCaseload >= x.weeklyCapacity;
              return (
                <tr key={x.id}>
                  <td>
                    {x.displayNameZh} {x.displayName}
                  </td>
                  <td>{x.credential}</td>
                  <td>{x.licenseStates.join(", ")}</td>
                  <td>{x.languages.map((l) => t.enums.language[l]).join("、")}</td>
                  <td className="small">{x.payers.map((p) => t.enums.payer[p]).join("、")}</td>
                  <td>
                    <span className={`badge ${full ? "danger" : "ok"}`}>
                      {x.activeCaseload} / {x.weeklyCapacity}
                    </span>
                  </td>
                  <td>{x.acceptingNew ? t.common.yes : t.common.no}</td>
                  <td className="small">{x.inPersonLocation ?? "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
