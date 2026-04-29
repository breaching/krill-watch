---
id: P3-T02
phase: 3
wave: 1
title: Page /incident/[slug] avec ISR
status: completed
owner: alpha
depends_on: [P3-T01]
parallelizable_with: [P3-T03, P3-T04]
files_owned:
  - web/app/[locale]/incident/[slug]/page.tsx
  - web/app/[locale]/incident/[slug]/IncidentMap.tsx
  - web/app/[locale]/incident/[slug]/IncidentSources.tsx
  - web/app/[locale]/incident/[slug]/IncidentContext.tsx
  - web/lib/incidents.ts
files_read:
  - web/components/map/LiveTrackerMap.tsx
  - web/components/map/VesselTrail.tsx
  - web/lib/krill-watch.ts
  - web/lib/campaigns.ts
  - web/lib/i18n.ts
estimated_hours: 10
---

# P3-T02 · Page `/incident/[slug]` avec ISR

## Contexte

Chaque incident détecté par le pipeline a une URL stable `/[locale]/incident/<slug>`. Cette page est la vitrine partageable d'une violation : preuve compressed en 1 page, OG image générée par P3-T03, partage par P3-T04.

ISR permet la régénération à la demande via le webhook P3-T01.

## Deliverable

Pages `/[locale]/incident/[slug]` ISR, fonctionnelles FR + EN, avec :
- Headline auto-générée depuis les données.
- Map zoomée sur la position de l'incident, avec trail 7j autour de l'événement.
- Score (si transhipment).
- Sources (3-5 liens externes).
- Contexte campagne (lien vers le hub).
- CTA partage (P3-T04) et soutien (P3-T08).

## Spec détaillée

### `web/lib/incidents.ts`

```ts
export type Incident = {
  slug: string;
  detectedAt: string;
  vessel: { slug: string; name: string; flag: string };
  eventType: 'ZONE_ENTERED' | 'AIS_GAP_OPENED' | 'TRANSHIPMENT_DETECTED' | 'SEVERITY_CHANGED';
  zoneCode: string | null;
  severity: 'CRITICAL' | 'SUSPICIOUS' | 'WATCH';
  score: number | null;
  position: { lat: number; lon: number };
  details: Record<string, unknown>;
  sources: { url: string; title: string }[];
  campaignSlug: string | null;        // dérivé du vessel
};

export async function fetchIncident(apiBase: string, slug: string): Promise<Incident | null>;
export async function fetchIncidentsList(apiBase: string, limit: number): Promise<Incident[]>;
export function buildIncidentHeadline(incident: Incident, locale: 'fr' | 'en'): string;
```

`buildIncidentHeadline` exemples :
- ZONE_ENTERED 48.1 : `"Antarctic Endurance entered CCAMLR Subarea 48.1"` (EN), `"Antarctic Endurance est entré dans la sous-zone CCAMLR 48.1"` (FR).
- TRANSHIPMENT_DETECTED : `"Suspected at-sea transhipment between Vessel A and Vessel B"`.
- AIS_GAP_OPENED : `"Vessel X went dark in protected waters for N hours"`.

### `web/app/[locale]/incident/[slug]/page.tsx`

```tsx
export const revalidate = 300;       // 5 min, override-able by webhook

export async function generateStaticParams() {
  // Pre-render top 50 most-recent incidents
  const incidents = await fetchIncidentsList(apiBase, 50);
  return incidents.flatMap((i) =>
    ['fr', 'en'].map((locale) => ({ locale, slug: i.slug }))
  );
}

export async function generateMetadata({ params }) {
  const { locale, slug } = await params;
  const incident = await fetchIncident(apiBase, slug);
  if (!incident) return { title: 'Incident not found' };
  return {
    title: `${buildIncidentHeadline(incident, locale)} · krill-watch`,
    description: `${incident.severity} · ${incident.detectedAt}`,
    openGraph: {
      images: [`/api/og/incident/${slug}`],
      type: 'article',
    },
    twitter: { card: 'summary_large_image', images: [`/api/og/incident/${slug}`] },
  };
}

export default async function Page({ params }) {
  const { locale, slug } = await params;
  const incident = await fetchIncident(apiBase, slug);
  if (!incident) notFound();
  // …render
}
```

### Layout

```
┌─────────────────────────────────────────┐
│ ← Back to live tracker                  │
│                                         │
│ ● CRITICAL · 2026-04-28 14:00 UTC       │
│                                         │
│ # Antarctic Endurance entered           │
│   CCAMLR Subarea 48.1                   │
│                                         │
│ 🇳🇴 NO · IMO 9806079 · score 0.83       │
│                                         │
│ [Partager] [Embed] [Voir le navire →]   │
├─────────────────────────────────────────┤
│ <IncidentMap> — map zoomée + trail 7j   │
│ (height 480px)                          │
├─────────────────────────────────────────┤
│ <IncidentContext>                       │
│ Cette violation s'inscrit dans la       │
│ campagne "Krill antarctique" — Aker     │
│ BioMarine concentre son effort…         │
│ → Voir la campagne complète             │
├─────────────────────────────────────────┤
│ <IncidentSources>                       │
│ Sources de cette détection :            │
│ 1. AIS public via AISStream             │
│ 2. CCAMLR fishery subarea boundary      │
│ 3. krill-watch transhipment detector    │
├─────────────────────────────────────────┤
│ <SupportCTA>                            │
│ Voir d'autres incidents · Soutenir CPWF │
└─────────────────────────────────────────┘
```

### `IncidentMap.tsx`

`<KrillMap mode="incident">` zoomée sur `incident.position`, avec :
- `<VesselTrail>` chargeant les 7 jours autour de `detectedAt` (3.5j avant, 3.5j après).
- Marker rouge clignotant à la position exacte.
- Layer zone overlay (la zone CCAMLR concernée).
- Légende minimale.

### `IncidentContext.tsx`

Bloc contextuel : si `campaignSlug` dérive (ex: vessel Aker BioMarine → krill), lit `web/data/campaigns/<slug>.<locale>.md` section "Pourquoi krill-watch suit cette campagne" → tronque à 200 mots → ajoute lien vers le hub.

### `IncidentSources.tsx`

Liste numérotée des `sources` du incident. Chacune avec icône externe.

## Verification

```bash
npm --prefix web run typecheck
npm --prefix web run build
```

Tests manuels :
1. Créer un incident via P3-T01 webhook (curl).
2. Naviguer vers `/en/incident/<slug>` → page rend complète.
3. View source → meta og:image pointe vers `/api/og/incident/<slug>`.
4. Click "Voir le navire" → `/en/vessels/antarctic-endurance`.
5. Click "Voir la campagne" → `/en/campagnes/krill`.
6. Slug inexistant → 404 propre.
7. Trigger webhook revalidate → page régénérée < 5s.

## Cross-task notes

- Si l'OG image (P3-T03) n'est pas encore livrée, mettre un placeholder OG statique pour que les meta tags ne soient pas vides. P3-T08 fera le branchement final si nécessaire.
- L'i18n des labels structurels via `web/i18n/pending/P3-T02.json`.
