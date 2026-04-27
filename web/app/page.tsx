import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n";

// Root entry — pick a locale based on Accept-Language and redirect.
export default async function RootPage() {
  const h = await headers();
  const accept = h.get("accept-language") ?? "";
  const wantsEnglish = /^en\b|,en\b/i.test(accept) && !/^fr\b|,fr\b/i.test(accept);
  const target: Locale = wantsEnglish ? "en" : DEFAULT_LOCALE;
  redirect(`/${target}`);
}
