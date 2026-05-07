import { notFound } from "next/navigation";
import { isLocale, type Locale } from "@/lib/i18n";
import { LiveStatusBanner } from "@/components/LiveStatusBanner";
import { HeroHybrid } from "@/components/home/HeroHybrid";
import { HomeFeaturedVideo } from "@/components/home/HomeFeaturedVideo";
import { HomeSourcesStrip } from "@/components/home/HomeSourcesStrip";
import { ActiveAlertsStrip } from "@/components/home/ActiveAlertsStrip";
import { MissionStrip } from "@/components/home/MissionStrip";
import { MethodologyBlock } from "@/components/home/MethodologyBlock";
import { SupportCTA } from "@/components/SupportCTA";

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const typed: Locale = locale;

  return (
    <>
      <HeroHybrid locale={typed} />
      <div className="px-5 max-w-6xl mx-auto -mt-2">
        <LiveStatusBanner locale={typed} />
      </div>
      <HomeSourcesStrip locale={typed} />
      <ActiveAlertsStrip locale={typed} />
      <HomeFeaturedVideo locale={typed} />
      <MissionStrip locale={typed} />
      <MethodologyBlock locale={typed} />
      <div className="px-5 max-w-6xl mx-auto py-12">
        <SupportCTA variant="banner" locale={typed} />
      </div>
    </>
  );
}
