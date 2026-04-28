---
id: P2-T03
phase: 2
wave: 1
title: <TimelineScrubber> composant slider temporel a11y
status: in_progress
owner: alpha
depends_on: []
parallelizable_with: [P2-T02, P2-T05]
files_owned:
  - web/components/timeline/TimelineScrubber.tsx
  - web/components/timeline/TimelineMarker.tsx
  - web/components/timeline/TimelineRangeSelector.tsx
  - web/lib/timeline-state.ts
  - web/hooks/useTimelinePlayback.ts
files_read:
  - web/lib/trail-types.ts
  - web/lib/utils.ts
  - web/lib/i18n.ts
estimated_hours: 8
---

# P2-T03 · `<TimelineScrubber>` composant slider temporel a11y

## Contexte

Le scrubber est le contrôle UX qui permet à l'utilisateur de glisser le curseur entre J-30 et maintenant pour voir la position du navire à un instant T. Il affiche aussi des marqueurs sur les événements clés (entrée en zone, AIS gap).

Composant 100% indépendant — il ne touche pas à la map ; il émet juste un `onTimeChange(ts: string)` que le parent utilise pour filtrer le trail.

## Deliverable

Un composant `<TimelineScrubber>` accessible (clavier, ARIA), responsive (mobile + desktop), avec play/pause/speed et range selector (24h / 7j / 30j).

## Spec détaillée

### `web/lib/timeline-state.ts`

```ts
export type TimelineRange = '24h' | '7d' | '30d' | '90d';

export type TimelineState = {
  range: TimelineRange;
  current: string;             // ISO timestamp of cursor
  isPlaying: boolean;
  speedMultiplier: 1 | 10 | 100 | 1000;
};

export const RANGE_TO_DAYS: Record<TimelineRange, number> = {
  '24h': 1, '7d': 7, '30d': 30, '90d': 90,
};

export function clampToRange(ts: string, range: TimelineRange): string;
export function rangeBoundaries(range: TimelineRange): { from: string; to: string };
```

### `web/hooks/useTimelinePlayback.ts`

```ts
export function useTimelinePlayback(opts: {
  state: TimelineState;
  onTick: (newCurrent: string) => void;
  onComplete?: () => void;
}): void;
```

Implémentation : `setInterval` qui avance `current` de `(speedMultiplier × 1s)` toutes les secondes, jusqu'à atteindre `to`. Pause/play piloté par `state.isPlaying`.

### `web/components/timeline/TimelineRangeSelector.tsx`

4 chips (24h / 7d / 30d / 90d). Active = accent border + accent bg.

### `web/components/timeline/TimelineMarker.tsx`

```ts
type Props = {
  position: number;       // 0-1, where on the timeline
  type: TrailEvent['type'];
  severity?: string;
  label?: string;
  onClick?: () => void;
};
```

Petit triangle ▼ au-dessus de la timeline, coloré selon le type. Hover/focus = tooltip.

### `web/components/timeline/TimelineScrubber.tsx`

```tsx
type Props = {
  range: TimelineRange;
  onRangeChange: (r: TimelineRange) => void;
  current: string;
  onCurrentChange: (ts: string) => void;
  events: TrailEvent[];                    // markers à afficher
  isPlaying: boolean;
  onPlayPause: () => void;
  speedMultiplier: 1 | 10 | 100 | 1000;
  onSpeedChange: (s: 1 | 10 | 100 | 1000) => void;
  locale: 'fr' | 'en';
  className?: string;
};
```

Layout :

```
┌─────────────────────────────────────────────────────────────────┐
│ [24h] [7j] [30j] [90j]              [▶/⏸] [1× 10× 100×]         │
├─────────────────────────────────────────────────────────────────┤
│ ─30j ▼ ▼  ▼     ▼ ▼          ▼          ▼      ▲ maintenant     │
│ ─────●───────────────────────────────────────────────           │
│      └─ 2026-04-08 14:00Z                                        │
└─────────────────────────────────────────────────────────────────┘
```

A11y :
- `role="slider"` sur la track avec `aria-valuemin`, `aria-valuemax`, `aria-valuenow`, `aria-valuetext` (timestamp humain).
- Keyboard : ←/→ = recule/avance 1 minute (10 min avec Shift). Home/End = `from` / `to`. Space = play/pause.
- Focus visible sur le handle.
- Markers cliquables, focusables (Tab puis Enter).

Mobile :
- Tap-and-drag sur le handle.
- Range selector est un select natif au lieu de chips (économie d'espace).
- Speed selector caché, accessible via long-press sur play.

## Verification

```bash
npm --prefix web run typecheck
```

Test manuel : `web/app/dev/scrubber/page.tsx` avec :

```tsx
const events: TrailEvent[] = [
  { ts: '2026-04-15T08:00:00Z', type: 'ZONE_ENTERED', zone: '48.1', severity: 'CRITICAL' },
  { ts: '2026-04-20T14:00:00Z', type: 'AIS_GAP_OPENED' },
];
const [current, setCurrent] = useState('2026-04-28T00:00:00Z');
return <TimelineScrubber range="30d" current={current} onCurrentChange={setCurrent} events={events} ... />;
```

Vérifier :
1. Drag du handle change `current` à chaque pixel.
2. ←/→ clavier déplace 1min/10min.
3. Space alterne play/pause.
4. Marqueurs visibles aux bonnes positions, hover montre tooltip.
5. Click sur range "7j" reframe.
6. Mobile : drag par touch fonctionne.

Supprimer la page de test avant commit.

## Cross-task notes

- N'IMPORTE PAS de la map ni de `<VesselTrail>`. Composant pur, headless du data layer.
- L'i18n des labels (24h/7j/30j/90j, "maintenant", play/pause) passe par `web/i18n/pending/P2-T03.json` (cf. CONVENTIONS §5).
