---
id: P1-T03
phase: 1
wave: 1
title: FleetSidebar — filtres + recherche + liste fleet
status: in_progress
owner: beta
depends_on: [P1-T01]
parallelizable_with: [P1-T02, P1-T04]
files_owned:
  - web/components/live/FleetSidebar.tsx
  - web/components/live/FleetFilters.tsx
  - web/components/live/FleetSearchBar.tsx
  - web/components/live/FleetRow.tsx
  - web/components/live/SeverityLegend.tsx
  - web/lib/fleet-filtering.ts
files_read:
  - frontend/app.js
  - frontend/style.css
  - web/components/Flag.tsx
  - web/components/SeverityBadge.tsx
  - web/components/MissionBadge.tsx
  - web/lib/krill-watch.ts
estimated_hours: 8
---

# P1-T03 · FleetSidebar — filtres + recherche + liste fleet

## Contexte

Dans le tracker actuel (`frontend/app.js` + DOM dans `frontend/index.html`), le panneau gauche contient : la légende sévérité, les toggles couches (Lat/Lon grid, CCAMLR zones, D1MPA, 24h tracks), le toggle DARK/SATELLITE (qui sera dans la map elle-même via P1-T02), un compteur Fleet `N/N`, une barre de recherche (filter par name/IMO/MMSI/flag), des chips de filtre (All / At-risk / Live / In MPA), puis la liste des navires triée par sévérité.

Cette tâche **réécrit ce panneau en composants React isolés**. Le panneau sera assemblé en P1-T05 dans la page `/live`.

## Deliverable

5 composants React + un module utilitaire de filtrage. Aucune dépendance sur la map (les composants reçoivent la liste filtrée et émettent des callbacks `onSelect`, `onFilterChange`, `onLayerToggle`).

## Spec détaillée

### `web/lib/fleet-filtering.ts`

```ts
export type FleetFilter = {
  text: string;                       // search query
  bucket: 'all' | 'at-risk' | 'live' | 'in-mpa';
};

export function applyFilter(
  vessels: VesselSummary[],
  filter: FleetFilter
): VesselSummary[];

// Tri stable : SEVERITY_ORDER puis nom alpha
export function sortBySeverity(vessels: VesselSummary[]): VesselSummary[];
```

Le filter `at-risk` = sévérité ∈ {CRITICAL, SUSPICIOUS, WATCH}. `live` = a un timestamp dans les 24h. `in-mpa` = current_zones inclut au moins un MPA.

Le filter texte cherche dans : `name`, `flag`, `imo`, `mmsi`, `slug` (case-insensitive, includes).

### `web/components/live/FleetSearchBar.tsx`

Input avec icône loupe, placeholder `"Search name, IMO, MMSI, flag…"` (FR : `"Nom, IMO, MMSI, drapeau…"`). Debounced (200ms) onChange.

### `web/components/live/FleetFilters.tsx`

4 chips horizontales (All / At-risk / Live / In MPA), variant active = accent border + accent text. Mobile : scrollable en X.

### `web/components/live/FleetRow.tsx`

Une ligne de navire. Layout :
```
┌─────────┬───────────────────────────┐
│ <Flag>  │ ● <Name> [tag-CRITICAL]    │
│ (alpha2)│ <lat>, <lon> · <last_seen> │
└─────────┴───────────────────────────┘
```
- Pulse colored selon sévérité (animation 2s respiration).
- Hover : background surface-elevated.
- Click : sélectionne (callback). Active state : left-border accent 3px.
- Keyboard : focus visible, Enter pour sélectionner.

### `web/components/live/SeverityLegend.tsx`

Légende avec 6 lignes (Critical / Suspicious / Watch / CPWF / Normal / Unknown), chacune avec dot coloré + count. Les counts viennent en prop (calculés en amont). Chaque ligne = checkbox (toggle visibility côté map). Layout : compact, font-mono, mêmes couleurs que `severityHex`.

### `web/components/live/FleetSidebar.tsx`

Composant assemblage qui orchestre les 4 enfants ci-dessus + les toggles couches.

```ts
type Props = {
  vessels: VesselSummary[];
  selectedSlug: string | null;
  onSelect: (slug: string | null) => void;
  onLayerChange: (layers: LayerVisibility) => void;
  layers: LayerVisibility;
  locale: 'fr' | 'en';
};

type LayerVisibility = {
  graticule: boolean;
  zones: boolean;
  d1mpa: boolean;
  tracks24h: boolean;
  labels: boolean;
};
```

Layout desktop : 320px de large, fixed left, scroll vertical interne. Sections dans l'ordre :
1. Legend severities (collapsible)
2. Layer toggles (Lat/Lon grid, CCAMLR zones, D1MPA, 24h tracks, Vessel labels) — checkboxes
3. Search bar
4. Filter chips
5. Counter `N/M` (filtered/total)
6. Liste fleet (FleetRow × N)

Mobile (rendu identique mais inline, sans fixed — wrappé en BottomSheet par P1-T07).

## Verification

```bash
npm --prefix web run typecheck
```

Test manuel : créer `web/app/dev/sidebar/page.tsx` qui rend `<FleetSidebar vessels={mockVessels} />` avec données mock (copier de `web/data/vessels.ts`). Vérifier :
- Search "antarctic" filtre bien à 4 navires.
- Chip "At-risk" filtre à 9 navires.
- Click sur ligne → console.log slug.
- Toggle "CCAMLR zones" → console.log layers (la map ne change pas dans ce test isolé).

Supprimer la page de test avant commit.

## Cross-task notes

- Pour i18n des labels (search placeholder, chips), voir CONVENTIONS.md règle 5 : écrire dans `web/i18n/pending/P1-T03.json` (clés `live.sidebar.*`), l'agrégateur P1-T06 ou P1-T08 mergera.
- Ne pas styler la BottomSheet wrapper — P1-T07 s'en charge.
