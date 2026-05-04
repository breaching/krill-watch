import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";
import { Analytics } from "@/components/Analytics";

// Locale-specific metadata (title, description, openGraph, alternates)
// lives in [locale]/layout.tsx so the FR/EN pages get correct title and
// hreflang. This file owns <html> and <body>; the lang attribute is
// derived from the request pathname (set by middleware) so SSR-rendered
// HTML carries the correct lang on the very first byte without putting
// <html> inside the locale layout (which would trip the Next.js root-
// layout requirement).
export const metadata: Metadata = {
  metadataBase: new URL("https://krill-free.org"),
  robots: { index: true, follow: true },
};

function langFromPath(path: string): "fr" | "en" {
  if (path.startsWith("/en")) return "en";
  return "fr";
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const h = await headers();
  const path = h.get("x-pathname") ?? "";
  const lang = langFromPath(path);

  return (
    <html lang={lang} suppressHydrationWarning>
      <head>
        <Analytics route="public" />
      </head>
      <body>{children}</body>
    </html>
  );
}
