---
id: P3-T03
phase: 3
wave: 1
title: OG images dynamiques (vercel/og endpoints)
status: completed
owner: alpha
depends_on: [P3-T01]
parallelizable_with: [P3-T02, P3-T04]
files_owned:
  - web/app/api/og/incident/[slug]/route.tsx
  - web/app/api/og/vessel/[slug]/route.tsx
  - web/app/api/og/campaign/[slug]/route.tsx
  - web/lib/og-image-renderer.tsx
  - web/lib/og-fonts.ts
  - web/public/og-fallback.png
files_read:
  - web/lib/incidents.ts
  - web/lib/krill-watch.ts
  - web/lib/campaigns.ts
  - web/lib/tokens.ts
estimated_hours: 10
---

# P3-T03 · OG images dynamiques (vercel/og endpoints)

## Contexte

Pour que les liens partagés sur Twitter / Bluesky / Mastodon affichent un preview riche, chaque page partageable a besoin d'une **image OG (1200×630)** générée dynamiquement avec les données spécifiques.

3 endpoints à implémenter avec `@vercel/og` (Satori) :
- `/api/og/incident/<slug>` — pour les pages incident
- `/api/og/vessel/<slug>` — pour les dossiers navires
- `/api/og/campaign/<slug>` — pour les hubs de campagne

Note importante : Satori prend du JSX simple (text, divs, SVG). **Une vraie carte raster MapLibre n'est pas possible**. On contourne en générant une représentation visuelle abstraite (gradient + dot + headline) qui reste reconnaissable et impactante.

## Deliverable

3 endpoints edge runtime fonctionnels qui retournent du `image/png` 1200×630, ≤ 200ms p95, avec données réelles.

## Spec détaillée

### `web/lib/og-fonts.ts`

```ts
// Charge les fonts (Inter + JetBrains Mono) depuis /public/fonts/* en buffer pour Satori.
export async function loadOgFonts(): Promise<{ inter: ArrayBuffer; mono: ArrayBuffer }>;
```

À ajouter : 2 fichiers TTF dans `web/public/fonts/` (Inter-Bold.ttf, JetBrainsMono-Regular.ttf). Subset si possible pour réduire taille.

### `web/lib/og-image-renderer.tsx`

Helper React-only (pas de hook) qui retourne un `JSX.Element` représentant la layout d'une OG image :

```tsx
export function renderIncidentOg(incident: Incident, locale: 'fr' | 'en'): JSX.Element;
export function renderVesselOg(vessel: VesselSummary, locale: 'fr' | 'en'): JSX.Element;
export function renderCampaignOg(campaign: Campaign, locale: 'fr' | 'en'): JSX.Element;
```

#### Layout incident OG (1200×630)

```
┌──────────────────────────────────────────────────────────────┐
│ ● CRITICAL · 2026-04-28 14:00 UTC      [ krill-watch logo ] │
│                                                              │
│                                                              │
│  Antarctic Endurance entered                                 │
│  CCAMLR Subarea 48.1.                                       │
│                                                              │
│         ┌────────────────────────────┐                      │
│         │     ▓▓▓▓▓▓▓▓▓▓▓▓▓▓        │  ← gradient bleu nuit │
│         │   ◯ ▓▓▓▓▓▓▓▓▓▓▓           │     + cercle rouge    │
│         │     ▓▓▓▓▓▓▓▓▓             │     symbolisant       │
│         └────────────────────────────┘     position         │
│                                                              │
│  🇳🇴 NO · IMO 9806079 · score 0.83          krill-watch.org │
└──────────────────────────────────────────────────────────────┘
```

Aucune vraie carte raster. Le rectangle gradient + le cercle est suffisant pour transmettre l'idée "position en zone protégée".

#### Layout vessel OG

```
┌──────────────────────────────────────────────────────────────┐
│ 🇳🇴  Antarctic Endurance               [ krill-watch logo ] │
│                                                              │
│      ─────────────╲    ╱──────                              │
│           ╲       ╲  ╱      ╲                                │
│            ─╲      ╲╱        ─                              │
│   trail 30j (gradient vert→orange→rouge)                     │
│                                                              │
│  Aker BioMarine · IMO 9806079                                │
│  ● CRITICAL · 8 incidents · 12 sources                       │
└──────────────────────────────────────────────────────────────┘
```

Trail rendu en SVG path simplifié (pas la vraie polyline GeoJSON, juste une représentation décorative).

#### Layout campaign OG

Hero éditorial : background gradient (depuis `Campaign.bgGradient`), tagline mono, titre, 3 stats. Identique au hero web mais 1200×630.

### Endpoints

```ts
// web/app/api/og/incident/[slug]/route.tsx
export const runtime = 'edge';

export async function GET(
  req: Request,
  { params }: { params: { slug: string } }
) {
  const incident = await fetchIncident(apiBase, params.slug);
  if (!incident) {
    return new Response('not found', { status: 404 });
  }
  const fonts = await loadOgFonts();
  return new ImageResponse(
    renderIncidentOg(incident, 'en'),
    {
      width: 1200,
      height: 630,
      fonts: [
        { name: 'Inter', data: fonts.inter, weight: 800, style: 'normal' },
        { name: 'JetBrains Mono', data: fonts.mono, weight: 400, style: 'normal' },
      ],
    }
  );
}
```

Les 3 endpoints suivent le même pattern.

### Fallback

Si le fetch data échoue (API down), retourner `/public/og-fallback.png` (image statique pré-générée avec brand krill-watch).

## Verification

```bash
npm --prefix web run typecheck
npm --prefix web run build
```

Tests manuels :
1. Créer un incident via webhook P3-T01.
2. `curl -o /tmp/og.png http://localhost:3000/api/og/incident/<slug>` → fichier PNG 1200×630.
3. Ouvrir l'image, vérifier visuellement la lisibilité.
4. Idem pour `/api/og/vessel/antarctic-endurance` et `/api/og/campaign/krill`.
5. Tester sur Twitter Card Validator (https://cards-dev.twitter.com/validator) avec une URL `/en/incident/<slug>`.
6. Latency : `time curl -o /dev/null http://localhost:3000/api/og/incident/<slug>` → < 500ms.

## Cross-task notes

- Si `@vercel/og` n'est pas installé, ajouter `npm install @vercel/og --prefix web` dans cette tâche.
- Subset des fonts essentiel : un Inter complet pèse 1 MB, on veut < 200KB pour rester rapide. Utiliser `fonttools` ou un service en ligne pour subsetter (latin + symbols seulement).
- Si Satori échoue sur certains glyphes (ex: 🇳🇴 emoji), utiliser un fallback texte "NO" en lieu et place de l'emoji dans le rendering OG.
