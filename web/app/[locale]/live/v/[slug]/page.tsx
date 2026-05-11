import { redirect } from "next/navigation";

// Deep-link route - forwards to /live?v=<slug>. The cockpit reads the param
// on mount and pre-opens the drawer, so the user lands directly on a vessel
// from a shared URL.

export const dynamic = "force-dynamic";

export default async function VesselDeepLink({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  redirect(`/${locale}/live?v=${encodeURIComponent(slug)}`);
}
