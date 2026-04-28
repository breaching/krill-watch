---
id: P2-T04
phase: 2
wave: 2
title: Intégration trail + scrubber dans /vessels/[slug]
status: in_progress
owner: alpha
depends_on: [P2-T02, P2-T03]
parallelizable_with: [P2-T06, P2-T07]
files_owned:
  - web/app/[locale]/vessels/[slug]/VesselDetailClient.tsx
  - web/app/[locale]/vessels/[slug]/VesselHistoryMap.tsx
  - web/lib/use-vessel-history.ts
  - web/app/[locale]/vessels/[slug]/page.tsx
files_read:
  - web/components/map/VesselTrail.tsx
  - web/components/timeline/TimelineScrubber.tsx
  - web/components/map/LiveTrackerMap.tsx
  - web/lib/krill-watch.ts
  - web/lib/trail-types.ts
estimated_hours: 8
---

# P2-T04 · Intégration trail + scrubber dans /vessels/[slug]

## Contexte

Le dossier navire actuel (`/vessels/[slug]/page.tsx`) est statique : header avec drapeau + nom, contexte, log d'événements, incidents documentés. Cette tâche **enrichit ce dossier** avec un block `<VesselHistoryMap>` qui combine la map (`<KrillMap mode="vessel">`), le trail coloré (`<VesselTrail>`), et le scrubber temporel (`<TimelineScrubber>`).

## Deliverable

Sur `/[locale]/vessels/[slug]`, juste sous le header navire, un nouveau block "Historique 30 jours" avec map + trail + scrubber. L'utilisateur peut glisser le scrubber et voir la position du navire évoluer.

## Spec détaillée

### `web/lib/use-vessel-history.ts`

```ts
export function useVesselHistory(
  apiBase: string,
  slug: string,
  range: TimelineRange,
): { history: VesselHistory | null; loading: boolean; error: Error | null };
```

Hook qui fetch `${apiBase}/api/vessels/${slug}/positions?days=${RANGE_TO_DAYS[range]}` quand `range` change. SWR-style cache léger (in-memory pendant la durée de la session).

### `web/app/[locale]/vessels/[slug]/VesselHistoryMap.tsx`

```tsx
type Props = {
  slug: string;
  apiBase: string;
  locale: 'fr' | 'en';
};

export function VesselHistoryMap({ slug, apiBase, locale }: Props) {
  const [range, setRange] = useState<TimelineRange>('30d');
  const [current, setCurrent] = useState<string>(() => new Date().toISOString());
  const [isPlaying, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<1|10|100|1000>(10);

  const { history, loading } = useVesselHistory(apiBase, slug, range);
  const mapRef = useRef<maplibregl.Map | null>(null);

  // Filter history positions to those <= current
  const visibleHistory = useMemo(() => filterHistoryUpTo(history, current), [history, current]);

  return (
    <div className="space-y-3">
      <div className="relative" style={{ height: 480 }}>
        <KrillMap
          mode="vessel"
          locale={locale}
          onReady={(m) => { mapRef.current = m; }}
        />
        <VesselTrail map={mapRef.current} history={visibleHistory} />
      </div>
      <TimelineScrubber
        range={range}
        onRangeChange={setRange}
        current={current}
        onCurrentChange={setCurrent}
        events={history?.events ?? []}
        isPlaying={isPlaying}
        onPlayPause={() => setPlaying((p) => !p)}
        speedMultiplier={speed}
        onSpeedChange={setSpeed}
        locale={locale}
      />
      <useTimelinePlayback state={...} onTick={setCurrent} />
    </div>
  );
}
```

`filterHistoryUpTo` : retourne un `VesselHistory` avec les positions ≤ current et les events ≤ current.

Au mount, `current = max(positions.ts)` (= maintenant).

### Modifications `page.tsx`

Côté server, fetcher data du navire (déjà existant). Ajouter `<VesselHistoryMap slug={slug} apiBase={apiBase} locale={locale} />` juste après le header, avant les autres sections.

`page.tsx` ne devient PAS un client component — il render `VesselDetailClient` qui contient les parties interactives (le scrubber et la map nécessitent du client).

### `VesselDetailClient.tsx` (nouveau)

Wrapper client qui contient `<VesselHistoryMap>` + éventuellement les onglets si on veut les rendre interactifs. Pour MVP, garder uniquement la VesselHistoryMap en client, le reste en server-rendered.

## Verification

```bash
npm --prefix web run typecheck
npm --prefix web run build
```

Tests manuels :
1. `/en/vessels/antarctic-endurance` → block "Historique 30 jours" visible avec map + trail.
2. Drag scrubber au milieu → trail visible jusqu'à ce point, dot final à la position correspondante.
3. Range selector : 7j → reframe, trail plus court.
4. Click marker event ZONE_ENTERED → scrubber jump à ce timestamp.
5. Play : trail s'anime sur 30s à 100×.
6. Charger un slug inexistant → 404 propre (pas de crash).
7. EN parité totale.

## Cross-task notes

- Si l'API P2-T01 retourne lentement (> 2s), afficher un skeleton avec tip "Chargement de 30 jours d'historique…".
- Performance : quand le trail filtré dépasse 500 points, downsampler côté client pour rester fluide.
