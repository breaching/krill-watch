import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { FanProjectBanner } from "@/components/FanProjectBanner";
import { isLocale, LOCALES, type Locale } from "@/lib/i18n";

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

const SITE_URL = "https://krill-free.org";

const META_BY_LOCALE: Record<
  Locale,
  { title: string; description: string; ogTitle: string; ogDescription: string; ogLocale: string }
> = {
  fr: {
    title: "krill-free - exposez l'industrie du krill antarctique",
    description:
      "Outil OSINT open-source, indépendant, en soutien aux campagnes type Krill Wars contre la pêche industrielle dans les eaux protégées. Marques, navires et décideurs derrière l'effondrement du krill antarctique.",
    ogTitle: "krill-free",
    ogDescription:
      "Exposez l'industrie du krill antarctique. Projet indépendant, en soutien au travail de la Captain Paul Watson Foundation.",
    ogLocale: "fr_FR",
  },
  en: {
    title: "krill-free - expose the Antarctic krill industry",
    description:
      "Independent open-source OSINT tool in support of the kind of work the Captain Paul Watson Foundation does on the Krill Wars front. Brands, vessels and policymakers behind the collapse of Antarctic krill.",
    ogTitle: "krill-free",
    ogDescription:
      "Expose the Antarctic krill industry. Independent project, in support of the Captain Paul Watson Foundation's work.",
    ogLocale: "en_GB",
  },
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const m = META_BY_LOCALE[locale];

  return {
    title: { default: m.title, template: "%s · krill-free" },
    description: m.description,
    alternates: {
      canonical: `${SITE_URL}/${locale}`,
      languages: {
        fr: `${SITE_URL}/fr`,
        en: `${SITE_URL}/en`,
        "x-default": `${SITE_URL}/fr`,
      },
    },
    openGraph: {
      title: m.ogTitle,
      description: m.ogDescription,
      siteName: "krill-free",
      type: "website",
      locale: m.ogLocale,
      url: `${SITE_URL}/${locale}`,
      // Default OG image for the locale root and any child page that does
      // not provide its own. Pages with their own generateMetadata (vessel,
      // incident, campaign) override this with a dedicated /api/og/* card.
      images: [
        {
          url: "/api/og/campaign/krill",
          width: 1200,
          height: 630,
          alt: m.ogTitle,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: m.ogTitle,
      description: m.ogDescription,
      images: ["/api/og/campaign/krill"],
    },
  };
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const typed: Locale = locale;

  // <html> and <body> are owned by the root app/layout.tsx, which derives
  // the lang attribute from the pathname header set by middleware.ts.
  return (
    <>
      <FanProjectBanner locale={typed} />
      <Nav locale={typed} />
      <main className="min-h-[60vh]">{children}</main>
      <Footer locale={typed} />
    </>
  );
}
