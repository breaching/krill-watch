"use client";

import * as React from "react";
import { useState } from "react";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { LiveTrackerMap, type LiveFleetVessel } from "./LiveTrackerMap";

type Props = {
  fleet: LiveFleetVessel[];
  apiBase: string | null;
  locale: string;
};

export function VesselsMapClient({ fleet, apiBase, locale }: Props) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const [showAmbient, setShowAmbient] = useState(searchParams.get("ambient") === "1");
  const [showZones, setShowZones] = useState(searchParams.get("zones") !== "0");
  const [showD1MPA, setShowD1MPA] = useState(searchParams.get("d1mpa") !== "0");
  const [showFirms, setShowFirms] = useState(searchParams.get("firms") === "1");
  const [showNasa, setShowNasa] = useState(searchParams.get("nasa") === "1");
  const initialNasaOpacity = (() => {
    const raw = searchParams.get("nasaO");
    if (raw == null) return 0.6;
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 && n <= 1 ? n : 0.6;
  })();
  const [nasaOpacity, setNasaOpacity] = useState<number>(initialNasaOpacity);
  const [ambientCount, setAmbientCount] = useState<number | null>(null);
  const [firmsCount, setFirmsCount] = useState<number | null>(null);
  const [firmsConfigured, setFirmsConfigured] = useState<boolean>(true);

  const writeParam = (key: string, value: boolean, defaultOn: boolean) => {
    const params = new URLSearchParams(searchParams.toString());
    // Only persist non-default values to keep URLs short.
    if (value === defaultOn) {
      params.delete(key);
    } else {
      params.set(key, value ? "1" : "0");
    }
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };

  const toggleAmbient = () => {
    const next = !showAmbient;
    setShowAmbient(next);
    if (!next) setAmbientCount(null);
    writeParam("ambient", next, false);
  };

  const toggleZones = () => {
    const next = !showZones;
    setShowZones(next);
    writeParam("zones", next, true);
  };

  const toggleD1MPA = () => {
    const next = !showD1MPA;
    setShowD1MPA(next);
    writeParam("d1mpa", next, true);
  };

  const toggleFirms = () => {
    const next = !showFirms;
    setShowFirms(next);
    if (!next) setFirmsCount(null);
    writeParam("firms", next, false);
  };

  const toggleNasa = () => {
    const next = !showNasa;
    setShowNasa(next);
    writeParam("nasa", next, false);
  };

  const handleNasaOpacityChange = (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const v = Number(e.target.value);
    if (!Number.isFinite(v)) return;
    const clamped = Math.max(0, Math.min(1, v));
    setNasaOpacity(clamped);
    // Persist the slider value in the URL only when it differs from the
    // 0.6 default - keeps shareable URLs short.
    const params = new URLSearchParams(searchParams.toString());
    if (Math.abs(clamped - 0.6) < 0.01) {
      params.delete("nasaO");
    } else {
      params.set("nasaO", clamped.toFixed(2));
    }
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };

  const handleFirmsCount = (count: number, configured: boolean) => {
    setFirmsCount(count);
    setFirmsConfigured(configured);
  };

  const isFr = locale === "fr";
  const ambientBase = isFr ? "Trafic ambiant" : "Ambient traffic";
  const ambientLabel = showAmbient && ambientCount != null
    ? `${ambientBase} (${ambientCount})`
    : ambientBase;
  const zonesLabel = isFr ? "Zones CCAMLR" : "CCAMLR zones";
  const d1mpaLabel = isFr ? "D1MPA proposée" : "Proposed D1MPA";
  const firmsBase = isFr ? "Détections FIRMS (5j)" : "FIRMS detections (5d)";
  const firmsSuffix =
    showFirms && firmsCount != null
      ? firmsConfigured
        ? ` (${firmsCount})`
        : ` (${isFr ? "clé manquante" : "key missing"})`
      : "";
  const firmsLabel = `${firmsBase}${firmsSuffix}`;
  const nasaLabel = isFr ? "NASA satellite (J-1)" : "NASA satellite (D-1)";
  const opacityAria = isFr ? "Opacité du calque NASA" : "NASA layer opacity";
  const helpLabel = isFr
    ? "Cliquez un point pour ouvrir le dossier"
    : "Click a dot to open the dossier";

  type Toggle = {
    label: string;
    on: boolean;
    onClick: () => void;
    color: string;
  };
  const toggles: Toggle[] = [
    { label: zonesLabel, on: showZones, onClick: toggleZones, color: "var(--color-warn)" },
    { label: d1mpaLabel, on: showD1MPA, onClick: toggleD1MPA, color: "var(--color-good)" },
    { label: ambientLabel, on: showAmbient, onClick: toggleAmbient, color: "var(--color-info)" },
    { label: firmsLabel, on: showFirms, onClick: toggleFirms, color: "#ff7a1a" },
    { label: nasaLabel, on: showNasa, onClick: toggleNasa, color: "#5ec8ff" },
  ];

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center gap-2 mb-3">
        {toggles.map((t) => (
          <button
            key={t.label}
            onClick={t.onClick}
            className={`flex items-center gap-2 text-xs font-mono uppercase tracking-wider px-3 py-1.5 rounded-full border transition-colors ${
              t.on
                ? "border-[color:var(--color-text-muted)] text-[color:var(--color-text)] bg-[color:var(--color-surface)]"
                : "border-[color:var(--color-border)] text-[color:var(--color-text-muted)] hover:border-[color:var(--color-text-muted)]"
            }`}
            aria-pressed={t.on}
          >
            <span
              className="inline-block w-2 h-2 rounded-full flex-shrink-0"
              style={{ background: t.on ? t.color : "var(--color-text-muted)", opacity: t.on ? 1 : 0.5 }}
            />
            {t.label}
          </button>
        ))}
        <p className="text-xs text-[color:var(--color-text-muted)] hidden sm:block ml-2">
          {helpLabel}
        </p>
        {showNasa && (
          <div className="flex items-center gap-2 ml-auto">
            <label
              htmlFor="nasa-opacity"
              className="text-[10px] uppercase tracking-wider font-mono text-[color:var(--color-text-muted)]"
            >
              {isFr ? "Opacité" : "Opacity"}
            </label>
            <input
              id="nasa-opacity"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={nasaOpacity}
              onChange={handleNasaOpacityChange}
              aria-label={opacityAria}
              className="w-28 accent-[color:var(--color-info)]"
            />
            <span className="text-[10px] font-mono tabular-nums text-[color:var(--color-text-muted)] w-8 text-right">
              {Math.round(nasaOpacity * 100)}%
            </span>
          </div>
        )}
      </div>
      <div className="rounded-xl overflow-hidden border border-[color:var(--color-border)]" style={{ height: 480 }}>
        <LiveTrackerMap
          mode="static"
          apiBase={apiBase ?? ""}
          initialFleet={fleet}
          showAmbient={showAmbient}
          showZones={showZones}
          showD1MPA={showD1MPA}
          showGraticule={false}
          showLabels={false}
          show24hTracks={false}
          showFirms={showFirms}
          showNasa={showNasa}
          nasaOpacity={nasaOpacity}
          locale={isFr ? "fr" : "en"}
          clickAction="popup"
          onAmbientCount={setAmbientCount}
          onFirmsCount={handleFirmsCount}
        />
      </div>
    </div>
  );
}
