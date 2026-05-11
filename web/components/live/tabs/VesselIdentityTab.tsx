"use client";

import * as React from "react";
import { Flag } from "@/components/Flag";

// Profile/identity shape returned by /api/vessels/<slug> at runtime - not
// modelled by web/lib/krill-watch.ts (read-only from this task), so the type
// lives here. Any field can be missing; the renderer falls back to "-".
export type VesselIdentity = {
  operator?: string | null;
  registered_owner?: string | null;
  beneficial_owner?: string | null;
  vessel_type?: string | null;
  length_m?: number | string | null;
  gross_tonnage?: number | string | null;
  built?: number | string | null;
  callsign?: string | null;
  status?: string | null;
  ofac_status?: string | null;
  itf_foc_status?: string | null;
  notes?: string | null;
};

export type VesselIdentitySource = {
  identity?: VesselIdentity | null;
  summary: {
    flag: string | null;
    imo: string | null;
    mmsi: string | null;
    operator?: string | null;
    registered_owner?: string | null;
    vessel_type?: string | null;
    ownership_pending?: boolean;
  };
};

type Props = {
  data: VesselIdentitySource;
  locale: "fr" | "en";
};

const LABELS = {
  fr: {
    operator: "Opérateur",
    regOwner: "Propriétaire enregistré",
    beneficialOwner: "Propriétaire bénéficiaire",
    type: "Type",
    length: "Longueur",
    gt: "Tonnage brut",
    built: "Construit",
    callsign: "Indicatif",
    flag: "Pavillon",
    imo: "IMO",
    mmsi: "MMSI",
    ofac: "Statut OFAC",
    itf: "Statut ITF (FOC)",
    notes: "Notes",
    pending: "vérification en cours",
    none: "-",
  },
  en: {
    operator: "Operator",
    regOwner: "Registered owner",
    beneficialOwner: "Beneficial owner",
    type: "Type",
    length: "Length",
    gt: "Gross tonnage",
    built: "Built",
    callsign: "Callsign",
    flag: "Flag",
    imo: "IMO",
    mmsi: "MMSI",
    ofac: "OFAC status",
    itf: "ITF (FOC) status",
    notes: "Notes",
    pending: "research pending",
    none: "-",
  },
} as const;

function display(value: unknown, fallback = "-"): string {
  if (value == null || value === "") return fallback;
  return String(value);
}

export function VesselIdentityTab({ data, locale }: Props) {
  const t = LABELS[locale];
  const ident = data.identity ?? {};
  const sum = data.summary;
  const operator = ident.operator ?? sum.operator ?? null;
  const owner = ident.registered_owner ?? sum.registered_owner ?? null;
  const vesselType = ident.vessel_type ?? sum.vessel_type ?? null;
  const length =
    ident.length_m != null && ident.length_m !== ""
      ? `${ident.length_m} m`
      : null;

  const rows: Array<[string, React.ReactNode]> = [
    [
      t.operator,
      operator ? (
        <span>
          {operator}
          {sum.ownership_pending ? (
            <span
              className="ml-2 text-[0.65rem] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded border border-[color:var(--color-warn)]/40 text-[color:var(--color-warn)]"
              title={t.pending}
            >
              {t.pending}
            </span>
          ) : null}
        </span>
      ) : (
        <Muted>{t.none}</Muted>
      ),
    ],
    [t.regOwner, owner ? owner : <Muted>{t.none}</Muted>],
    [
      t.beneficialOwner,
      ident.beneficial_owner ? ident.beneficial_owner : <Muted>{t.none}</Muted>,
    ],
    [t.type, vesselType ? vesselType : <Muted>{t.none}</Muted>],
    [t.length, length ? length : <Muted>{t.none}</Muted>],
    [t.gt, ident.gross_tonnage ? display(ident.gross_tonnage) : <Muted>{t.none}</Muted>],
    [t.built, ident.built ? display(ident.built) : <Muted>{t.none}</Muted>],
    [t.callsign, ident.callsign ? ident.callsign : <Muted>{t.none}</Muted>],
    [
      t.flag,
      sum.flag ? (
        <span className="inline-flex items-center gap-2">
          <Flag code={sum.flag} size="sm" />
          <span>{sum.flag}</span>
        </span>
      ) : (
        <Muted>{t.none}</Muted>
      ),
    ],
    [t.imo, sum.imo ? sum.imo : <Muted>{t.none}</Muted>],
    [t.mmsi, sum.mmsi ? sum.mmsi : <Muted>{t.none}</Muted>],
    [t.ofac, ident.ofac_status ? ident.ofac_status : <Muted>{t.none}</Muted>],
    [t.itf, ident.itf_foc_status ? ident.itf_foc_status : <Muted>{t.none}</Muted>],
  ];

  return (
    <div className="space-y-4 text-sm">
      <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1.5">
        {rows.map(([label, value]) => (
          <React.Fragment key={label}>
            <dt className="text-[0.7rem] font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] py-0.5">
              {label}
            </dt>
            <dd className="text-[color:var(--color-text)] py-0.5 min-w-0 break-words">
              {value}
            </dd>
          </React.Fragment>
        ))}
      </dl>
      {ident.notes ? (
        <div>
          <h4 className="text-[0.7rem] font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] mb-1.5">
            {t.notes}
          </h4>
          <p className="text-sm leading-relaxed text-[color:var(--color-text)]">
            {ident.notes}
          </p>
        </div>
      ) : null}
    </div>
  );
}

function Muted({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-[color:var(--color-text-muted)]">{children}</span>
  );
}

export default VesselIdentityTab;
