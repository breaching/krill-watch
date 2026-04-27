import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://krill-free.org"),
  title: {
    default: "krill-free — exposez l'industrie du krill antarctique",
    template: "%s · krill-free",
  },
  description:
    "Site indépendant en soutien à la campagne Krill Wars de la Captain Paul Watson Foundation. Marques, navires et décideurs derrière l'effondrement du krill antarctique.",
  openGraph: {
    title: "krill-free",
    description:
      "Expose the Antarctic krill industry. A campaign companion to the Captain Paul Watson Foundation.",
    siteName: "krill-free",
    type: "website",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
