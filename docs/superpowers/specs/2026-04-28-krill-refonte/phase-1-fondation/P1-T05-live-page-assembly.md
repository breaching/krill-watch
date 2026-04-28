---
id: P1-T05
phase: 1
wave: 2
title: Page /live — assemblage cockpit + URL state
status: in_progress
owner: alpha
depends_on: [P1-T02, P1-T03, P1-T04]
parallelizable_with: [P1-T06]
files_owned:
  - web/app/[locale]/live/page.tsx
  - web/app/[locale]/live/LivePageClient.tsx
  - web/app/[locale]/live/v/[slug]/page.tsx
  - web/lib/live-url-state.ts
files_read:
  - web/components/map/LiveTrackerMap.tsx
  - web/components/live/FleetSidebar.tsx
  - web/components/live/VesselDrawer.tsx
  - web/lib/krill-watch.ts
  - web/lib/i18n.ts
estimated_hours: 8
---

# P1-T05 · Page /live — assemblage cockpit + URL state

## Contexte

Vague 1 a livré 3 briques indépendantes : la map (`LiveTrackerMap`), la sidebar (`FleetSidebar`), le drawer (`VesselDrawer`). Cette tâche les **assemble dans la page `/live`** avec :
- Layout 3 colonnes desktop / map full-screen + bottom-sheet mobile (mobile détaillé en P1-T07).
- URL state synchronisé : `?severity=CRITICAL&zone=48.1&v=antarctic-endurance` (deep-linkable, copiable, history.pushState).
- Route deep-link `/live/v/[slug]` qui ouvre le drawer sur le navire correspondant.

## Deliverable

Une page `/[locale]/live` fonctionnelle desktop, et une route `/[locale]/live/v/[slug]` qui ouvre le drawer pré-sélectionné.

## Spec détaillée

### `web/lib/live-url-state.ts`

Helper pour serializer/deserializer le state cockpit dans l'URL.

```ts
export type LiveState = {
  selectedSlug: string | null;
  filter: FleetFilter;             // de fleet-filtering.ts
  layers: LayerVisibility;         // de FleetSidebar
};

export function readLiveState(searchParams: URLSearchParams): LiveState;
export function writeLiveState(state: LiveState): URLSearchParams;
export const DEFAULT_LIVE_STATE: LiveState;
```

URL params : `v` (slug), `q` (search text), `bucket`, `layers` (comma-separated visible layers).

### `web/app/[locale]/live/page.tsx`

Server component minimal qui :
- Fetch initial fleet data (SSR pour éviter le flash).
- Fetch zones GeoJSON.
- Render `<LivePageClient initialFleet={...} initialZones={...} locale={locale} />`.

### `web/app/[locale]/live/LivePageClient.tsx`

Client component qui :
- Utilise `useSearchParams` + `usePathname` + `useRouter` pour le state URL.
- Synchronise le `selectedSlug` avec `?v=...` (et avec la route `/live/v/[slug]` qui set ce slug en initial).
- Layout :
  ```
  ┌─────────┬─────────────────────────────┬──────────┐
  │         │                             │          │
  │ Sidebar │      LiveTrackerMap         │  Drawer  │
  │ 320px   │      flex-1 (full)          │   420px  │
  │         │                             │ (open?)  │
  └─────────┴─────────────────────────────┴──────────┘
  ```
- État `vessels` mis à jour par le SSE stream ; reflété dans la sidebar et la map.
- Gère le filter changes + layer changes via callbacks.
- Ouvre le drawer quand `selectedSlug` est non-null. Click sur backdrop ou ESC ferme + nettoie `?v`.

### `web/app/[locale]/live/v/[slug]/page.tsx`

Route dédiée pour deep-link. Code minimal :
```tsx
export default async function Page({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  redirect(`/${locale}/live?v=${slug}`);
}
```

Ou alternative SSR full : render directement `<LivePageClient initialSelectedSlug={slug} ... />` pour éviter le double render. Décision laissée à l'implémenteur — préférer la 2e si SSR ne casse pas la map.

## Verification

```bash
npm --prefix web run typecheck
npm --prefix web run build      # SSR sanity
```

Tests manuels :
1. `http://localhost:3000/en/live` → cockpit ouvre, 23 navires visibles, sidebar et map alignées.
2. Click sur "Antarctic Endurance" dans la sidebar → drawer s'ouvre à droite, URL devient `/en/live?v=antarctic-endurance`.
3. Reload la page → drawer reste ouvert sur Antarctic Endurance (state restauré depuis URL).
4. `http://localhost:3000/en/live/v/kangei-maru` → redirige vers `/en/live?v=kangei-maru` ET ouvre le drawer.
5. Filtre "At-risk" → URL devient `?bucket=at-risk`, sidebar liste filtrée, map cache les non-at-risk.
6. ESC sur drawer ouvert → ferme + URL nettoyée.

## Cross-task notes

- Le layout mobile sera ajusté en P1-T07. Pour l'instant ne pas se préoccuper de < 1024px (afficher comme desktop ; T07 s'en chargera).
- La page `/live` n'apparaît pas encore dans la nav globale — P1-T08 ajoutera le lien (ou P1-T06 si la home a déjà le CTA "Voir la carte live").
