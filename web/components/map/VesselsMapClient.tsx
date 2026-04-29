"use client";

import { useState, useEffect, useCallback } from "react";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { FleetMap, type FleetPosition, type AmbientPosition } from "./FleetMap";

type Props = {
  fleet: FleetPosition[];
  apiBase: string | null;
  locale: string;
};

export function VesselsMapClient({ fleet, apiBase, locale }: Props) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const [showAmbient, setShowAmbient] = useState(searchParams.get("ambient") === "1");
  const [ambient, setAmbient] = useState<AmbientPosition[]>([]);
  const [loadingAmbient, setLoadingAmbient] = useState(false);

  const fetchAmbient = useCallback(async () => {
    if (!apiBase) return;
    setLoadingAmbient(true);
    try {
      const res = await fetch(
        `${apiBase}/api/positions/in-zone?zone=convention_area&hours=24&exclude_fleet=true`,
        { cache: "no-store" },
      );
      if (!res.ok) return;
      const data = (await res.json()) as { positions: AmbientPosition[] };
      setAmbient(data.positions ?? []);
    } catch {
      // silently ignore — ambient layer is non-critical
    } finally {
      setLoadingAmbient(false);
    }
  }, [apiBase]);

  useEffect(() => {
    if (showAmbient) fetchAmbient();
  }, [showAmbient, fetchAmbient]);

  const toggleAmbient = () => {
    const next = !showAmbient;
    setShowAmbient(next);
    const params = new URLSearchParams(searchParams.toString());
    if (next) {
      params.set("ambient", "1");
    } else {
      params.delete("ambient");
    }
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };

  const ambientLabel = locale === "fr"
    ? "Afficher le trafic ambiant"
    : "Show ambient traffic";

  return (
    <div className="mt-6">
      <div className="flex items-center gap-3 mb-3">
        <button
          onClick={toggleAmbient}
          className={`flex items-center gap-2 text-xs font-mono uppercase tracking-wider px-3 py-1.5 rounded-full border transition-colors ${
            showAmbient
              ? "border-[color:var(--color-info)]/60 text-[color:var(--color-info)] bg-[color:var(--color-info)]/10"
              : "border-[color:var(--color-border)] text-[color:var(--color-text-muted)] hover:border-[color:var(--color-text-muted)]"
          }`}
          aria-pressed={showAmbient}
        >
          <span
            className="inline-block w-2 h-2 rounded-full flex-shrink-0"
            style={{ background: showAmbient ? "var(--color-info)" : "var(--color-text-muted)", opacity: showAmbient ? 1 : 0.6 }}
          />
          {ambientLabel}
          {loadingAmbient && <span className="opacity-60">…</span>}
          {showAmbient && ambient.length > 0 && (
            <span className="opacity-70">({ambient.length})</span>
          )}
        </button>
        <p className="text-xs text-[color:var(--color-text-muted)] hidden sm:block">
          {showAmbient
            ? (locale === "fr" ? "Gris = navires non-flotte" : "Grey = non-fleet vessels")
            : (locale === "fr" ? "Affiche les navires tiers à proximité" : "Shows nearby third-party vessels")}
        </p>
      </div>
      <FleetMap
        fleet={fleet}
        ambient={ambient}
        showAmbient={showAmbient}
        apiBase={apiBase ?? ""}
        locale={locale === "fr" ? "fr" : "en"}
      />
    </div>
  );
}
