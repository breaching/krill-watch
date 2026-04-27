import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "krill-watch — OSINT observation of the CCAMLR krill fleet",
    template: "%s · krill-watch",
  },
  description:
    "Independent OSINT observation of the licensed Antarctic krill fishing fleet. Built in support of the Captain Paul Watson Foundation. Investigative leads, not judicial evidence.",
  openGraph: {
    title: "krill-watch",
    description:
      "OSINT observation of the CCAMLR krill fleet — vessels, encounters, transhipment review.",
    siteName: "krill-watch",
    type: "website",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
