---
id: P2-T02
phase: 2
wave: 1
title: <VesselTrail> composant trail cumulatif coloré
status: in_progress
owner: alpha
depends_on: [P2-T01]
parallelizable_with: [P2-T03, P2-T05]
files_owned:
  - web/components/map/VesselTrail.tsx
  - web/components/map/layers/trailLayers.ts
  - web/lib/trail-coloring.ts
  - web/lib/trail-types.ts
files_read:
  - web/components/map/LiveTrackerMap.tsx
  - web/components/map/FleetMap.tsx
  - web/lib/krill-watch.ts
  - web/lib/tokens.ts
estimated_hours: 8
---

# P2-T02 · `<VesselTrail>` composant trail cumulatif coloré

## Contexte

P2-T01 expose les positions historiques d'un navire. Cette tâche **construit le composant React qui dessine ce trail sur une map MapLibre**, avec un dégradé de couleur selon la sévérité instantanée à chaque point. C'est le visuel "Strava-style" / "SkyTruth" qu'on a brainstormé.

## Deliverable

Composant `<VesselTrail>` qui s'intègre comme enfant d'une `<KrillMap>` (ou `LiveTrackerMap`), reçoit les positions, et rend une polyline GeoJSON colorée + markers pour les events clés.

## Spec détaillée

### `web/lib/trail-types.ts`

Types TypeScript correspondant à la réponse de P2-T01.

```ts
export type TrailPosition = {
  ts: string;
  lat: number;
  lon: number;
  sog: number;
  cog: number;
  severity: 'CRITICAL' | 'SUSPICIOUS' | 'WATCH' | 'NORMAL' | 'CPWF' | 'UNKNOWN';
  in_zones: string[];
  ais_gap_open: boolean;
};

export type TrailEvent = {
  ts: string;
  type: 'ZONE_ENTERED' | 'ZONE_LEFT' | 'AIS_GAP_OPENED' | 'AIS_GAP_CLOSED' | 'SEVERITY_CHANGED';
  zone?: string;
  severity?: TrailPosition['severity'];
};

export type VesselHistory = {
  vessel: { slug: string; name: string };
  range: { from: string; to: string; days: number };
  positions: TrailPosition[];
  events: TrailEvent[];
};
```

### `web/lib/trail-coloring.ts`

Helper qui transforme une `TrailPosition[]` en GeoJSON LineString avec une propriété `gradient` calculée sur chaque segment.

```ts
export function positionsToTrailGeoJSON(positions: TrailPosition[]): GeoJSON.FeatureCollection;
// Renvoie une FeatureCollection de LineStrings (un Feature par segment de severity stable).
// Chaque Feature a une property `severity` qui pilote le styling.

export function positionsToEventMarkers(events: TrailEvent[]): GeoJSON.FeatureCollection;
// Renvoie une FeatureCollection de Points pour les events clés (à afficher en markers).
```

Stratégie : on segmente le trail en sous-polylines partageant la même sévérité, plutôt que d'utiliser un line-gradient (plus simple et compatible avec la limitation MapLibre `line-dasharray static`).

### `web/components/map/layers/trailLayers.ts`

```ts
export function addTrailLayers(map: maplibregl.Map): void {
  map.addSource('vessel-trail', { type: 'geojson', data: emptyFC });
  map.addLayer({
    id: 'vessel-trail-line',
    type: 'line',
    source: 'vessel-trail',
    paint: {
      'line-color': ['match', ['get', 'severity'],
        'CRITICAL', '#ff3b6b',
        'SUSPICIOUS', '#f5b042',
        'WATCH', '#c084fc',
        'CPWF', '#00d1ff',
        'NORMAL', '#2ee5a0',
        '#6b7a8c',
      ],
      'line-width': 3,
      'line-opacity': 0.85,
    },
    layout: { 'line-cap': 'round', 'line-join': 'round' },
  });

  map.addSource('vessel-trail-events', { type: 'geojson', data: emptyFC });
  map.addLayer({
    id: 'vessel-trail-event-markers',
    type: 'circle',
    source: 'vessel-trail-events',
    paint: {
      'circle-radius': 5,
      'circle-color': '#fff',
      'circle-stroke-width': 2,
      'circle-stroke-color': ['match', ['get', 'severity'], 'CRITICAL', '#ff3b6b', '#cfd6e0'],
    },
  });

  map.addLayer({
    id: 'vessel-trail-current',
    type: 'circle',
    source: 'vessel-trail',
    filter: ['==', ['get', 'isCurrent'], true],
    paint: { 'circle-radius': 8, 'circle-color': '#ff3b6b', 'circle-stroke-width': 2, 'circle-stroke-color': '#fff' },
  });
}

export function setTrailData(map: maplibregl.Map, history: VesselHistory): void;
export function setTrailVisibility(map: maplibregl.Map, visible: boolean): void;
```

### `web/components/map/VesselTrail.tsx`

```tsx
type Props = {
  map: maplibregl.Map | null;       // injected by parent map component
  history: VesselHistory | null;
  visible?: boolean;
};

export function VesselTrail({ map, history, visible = true }: Props) {
  useEffect(() => {
    if (!map) return;
    if (!map.getLayer('vessel-trail-line')) addTrailLayers(map);
    if (history) setTrailData(map, history);
    setTrailVisibility(map, visible);
    return () => { /* on unmount, clear sources */ };
  }, [map, history, visible]);
  return null;
}
```

C'est un composant "headless" qui pilote des layers via la map prop — pas de rendu DOM.

## Verification

```bash
npm --prefix web run typecheck
```

Test manuel : créer `web/app/dev/trail/page.tsx` qui rend une `<KrillMap>` standalone + `<VesselTrail map={mapRef.current} history={fetchedHistory} />` sur Antarctic Endurance 30 jours.

Vérifier visuellement :
1. Une polyline visible apparaît sur la carte.
2. La couleur change selon la sévérité (segment vert au large, segment rouge en zone CCAMLR 48.1).
3. Markers sur les events ZONE_ENTERED.
4. Dot agrandi à la position actuelle.
5. Toggle visible/invisible cache/montre les layers.

Supprimer la page de test avant commit.

## Cross-task notes

- Le composant ne fait pas de fetch lui-même. P2-T04 sera responsable d'orchestrer le fetch + passer `history` à ce composant.
- Le scrubber (P2-T03) va plus tard filtrer le `history.positions` à un sous-ensemble selon le timestamp courant — la signature `history` accepte déjà cette flexibilité.
