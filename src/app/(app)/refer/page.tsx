import { db } from "@/db";
import { requireSession } from "@/lib/auth/session";
import { orgName } from "@/lib/ui";
import { getDict } from "@/i18n/server";
import { ReferralForm } from "./ReferralForm";

export default async function ReferPage() {
  const session = await requireSession(["REFERRER", "COORDINATOR", "ADMIN"]);
  const { locale, t } = await getDict();

  // Coordinators taking a referral by phone pick which partner it came from.
  const orgs =
    session.role === "REFERRER"
      ? null
      : (await db.query.organizations.findMany()).map((o) => ({ id: o.id, label: orgName(o, locale) }));

  return (
    <>
      <h1>{t.refer.title}</h1>
      <p className="muted">{t.refer.intro}</p>
      <ReferralForm f={t.refer} enums={t.enums} orgs={orgs} />
    </>
  );
}
