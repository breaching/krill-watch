---
id: P1-T02
phase: 1
wave: 1
title: Migration map tracker → composant React LiveTrackerMap
status: completed
owner: delta
depends_on: [P1-T01]
parallelizable_with: [P1-T03, P1-T04]
files_owned:
  - web/components/map/LiveTrackerMap.tsx
  - web/components/map/layers/zonesLayers.ts
  - web/components/map/layers/penguinLayers.ts
  - web/components/map/layers/graticule.ts
  - web/components/map/style-toggle-control.ts
  - web/lib/sse-client.ts
files_read:
  - frontend/app.js
  - web/components/map/FleetMap.tsx
  - web/components/map/VesselsMapClient.tsx
  - server/app.py
  - config/zones/*.geojson
estimated_hours: 12
---

# P1-T02 · Migration map tracker → composant React LiveTrackerMap

## Contexte

Le tracker actuel `frontend/app.js` (~1500 lignes) configure une map MapLibre avec : 5 sources GeoJSON (zones CCAMLR, penguin buffer, vessels live, ambient, tracks) + 11 layers + SSE pour les updates live + toggle DARK/SATELLITE + control de couches (graticule, zones, D1MPA, tracks, labels). Le composant Next.js `FleetMap.tsx` (déjà existant, fixé en début de session) ne couvre qu'un sous-ensemble : positions fleet + ambient + toggle satellite + drapeaux.

Cette tâche **réécrit la map du tracker en composant React `LiveTrackerMap`** qui couvre 100% des features de `frontend/app.js` côté carte (les filtres, la sidebar et le drawer sont des autres tâches).

## Deliverable

Un composant `<LiveTrackerMap>` qui :
- Initialise une map MapLibre avec sources zones + penguin + vessels + ambient + tracks + graticule.
- Configure ~11 layers calqués sur ceux de `frontend/app.js` (lignes 237-450), en respectant le fix `line-dasharray` static (cf. P1-T08 résume le fix actuel).
- Accepte `mode` prop = `live` (live data via SSE) ou `static` (data passée en prop, pour preview home).
- Re-utilise le `style-toggle-control` qu'on extrait dans son propre fichier.
- Connecte un client SSE qui dispatche les events sur les sources (vessels, ambient).
- A11y : `aria-label` sur le canvas, focus-visible sur les controls.

## Spec détaillée

### `web/lib/sse-client.ts`

Wrapper léger sur `EventSource` :

```ts
export type StreamEvent =
  | { type: 'fleet_update'; positions: FleetPosition[] }
  | { type: 'event'; event: VesselEvent }
  | { type: 'ambient'; positions: AmbientPosition[] }
  | { type: 'closures_changed' }
  | { type: 'connection'; state: 'connected' | 'reconnecting' };

export type StreamOptions = {
  apiBase: string;
  onEvent: (e: StreamEvent) => void;
};

export function connectStream({ apiBase, onEvent }: StreamOptions): () => void;
// Returns a cleanup function. Auto-reconnects with exponential backoff
// (1s → 2s → 4s → 8s → max 30s). Falls back to polling /api/vessels every
// 30s if SSE fails 5 times in a row.
```

### `web/components/map/layers/zonesLayers.ts`

Helper qui retourne les definitions de layers pour les zones (mpa / buffer / subarea / convention / penguin). Issue du fix de début de session — copier les 4 layers `zone-outline-*` + `zone-fill` + `zone-label` de `frontend/app.js` (déjà refactor en static dasharray).

```ts
export function addZoneLayers(map: Map): void;
export function setZonesVisibility(map: Map, visible: boolean): void;
```

### `web/components/map/layers/penguinLayers.ts`

Penguin buffer + colony dot + colony label. Static dasharray ([1] pour campaign, [4,3] pour other).

### `web/components/map/layers/graticule.ts`

Re-implémentation de `buildGraticule()` de `frontend/app.js` (lignes 187-212).

### `web/components/map/style-toggle-control.ts`

Extraction de `makeStyleToggleControl` actuellement dans `FleetMap.tsx`. Avec en plus une version mobile-aware (placement `bottom-left` sur mobile via prop `position`).

### `web/components/map/LiveTrackerMap.tsx`

```ts
type Props = {
  mode: 'live' | 'static';
  apiBase: string;
  initialFleet?: FleetPosition[];
  initialAmbient?: AmbientPosition[];
  zones?: GeoJSON.FeatureCollection;       // si non fourni, fetch /api/zones
  selectedSlug?: string | null;
  onSelectVessel?: (slug: string | null) => void;
  showAmbient: boolean;
  showZones: boolean;
  showD1MPA: boolean;
  showGraticule: boolean;
  showLabels: boolean;
  show24hTracks: boolean;
  locale: 'fr' | 'en';
};
```

Comportements :
- `mode='live'` : `useEffect` connecte `connectStream`, dispatche updates aux sources.
- Click sur fleet dot : appelle `onSelectVessel(slug)`.
- Selected vessel : ajout d'un layer halo (cercle plus grand semi-transparent) autour du dot sélectionné.
- Hover : popup minimal (nom + sévérité).
- Map style toggle : DARK (CARTO) ou SATELLITE (ESRI World Imagery + carto-labels overlay) — réutilise `BASEMAP` de `frontend/app.js` (lignes 49-76).

## Verification

```bash
cd C:/Users/sca/Desktop/KRILL
npm --prefix web run typecheck
```

Test manuel : créer une page de test temporaire `web/app/dev/live-map/page.tsx` qui rend `<LiveTrackerMap mode="live" apiBase="http://127.0.0.1:8000" />` plein écran. Vérifier :
- Map charge en DARK par défaut.
- 23 navires apparaissent comme dots.
- Click sur un dot logue `selectedSlug`.
- Toggle DARK → SATELLITE switche les tiles.
- Avec `?ambient=1` les positions ambient apparaissent en gris.
- Recharger la page après une déconnexion réseau → reconnexion auto en 1-2 secondes.

Supprimer la page de test avant le commit final.

## Cross-task notes

- Cette tâche ne crée pas la sidebar ni le drawer (tâches P1-T03 et P1-T04 en parallèle).
- L'assemblage final dans `/live` est P1-T05 — qui consommera ce composant.
- Si on découvre que les layers zones nécessitent un refactor de `config/zones/*.geojson`, on note dans `## Cross-task notes` mais on ne touche pas (hors `files_owned`).
- **SSE event divergence (delta)** : la spec décrit un type `StreamEvent` client (`fleet_update | event | ambient | closures_changed | connection`). Le serveur (`server/app.py:690`) émet `hello | position | event | vessel`. `sse-client.ts` mappe : `position` → `fleet_update` (positions: [single]), `event` → `event`, `hello`/`onopen` → `connection: connected`, `onerror` → `connection: reconnecting`. Les types `ambient` et `closures_changed` sont définis mais inert tant que le serveur ne pousse pas ces kinds — extension prévue hors scope T02 (à activer côté `server/bus.py` + `server/app.py`).
- **Type `LiveFleetVessel` (delta)** : la spec utilise `FleetPosition[]` pour `initialFleet`, mais `FleetPosition` (de `FleetMap.tsx`) est trop minimaliste (pas de severity/cog/zones). `LiveTrackerMap.tsx` exporte un type `LiveFleetVessel` plus riche, calqué sur le shape de `/api/vessels` (mmsi, slug, name, flag, severity, friendly, current_zones, last_position{lat,lon,ts,sog,cog}). À aligner si le DS phase-2 introduit un type fleet partagé.
- **Vessels-flag layer (delta)** : porté tel quel depuis `frontend/app.js`, charge dynamiquement `flag-XX` depuis `flagcdn.com/w40/<lc>.png` via `Image()` puis `map.addImage()` au onload. Fallback `flag-XX` (gris avec `?`) rendu sur canvas pour les codes inconnus.
