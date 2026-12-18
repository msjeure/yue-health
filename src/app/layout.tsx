import type { Metadata } from "next";
import { getLocale } from "@/i18n/server";
import "./globals.css";

export const metadata: Metadata = {
  title: "Yue Health 粵康",
  description: "Cantonese-language mental health care coordination",
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  return (
    <html lang={locale === "en" ? "en" : "zh-Hant-HK"}>
      <body>{children}</body>
    </html>
  );
}
