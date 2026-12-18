import Link from "next/link";
import { LocaleSwitch } from "@/components/LocaleSwitch";
import { logout } from "@/app/login/actions";
import { requireSession } from "@/lib/auth/session";
import { getDict } from "@/i18n/server";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  const { locale, t } = await getDict();
  const staff = session.role !== "REFERRER";

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <Link href={staff ? "/dashboard" : "/refer"} className="brand">
            {t.appName}
          </Link>
          <nav className="nav">
            {staff && <Link href="/dashboard">{t.nav.dashboard}</Link>}
            {session.role !== "CLINICIAN" && <Link href="/refer">{t.nav.refer}</Link>}
            {staff && <Link href="/clinicians">{t.nav.clinicians}</Link>}
          </nav>
          <span className="who">{session.name}</span>
          <LocaleSwitch locale={locale} label={t.locale.switchTo} />
          <form action={logout}>
            <button type="submit" className="link">
              {t.nav.logout}
            </button>
          </form>
        </div>
      </header>
      <div className="crisis">{t.crisis}</div>
      <main className="shell">{children}</main>
    </>
  );
}
