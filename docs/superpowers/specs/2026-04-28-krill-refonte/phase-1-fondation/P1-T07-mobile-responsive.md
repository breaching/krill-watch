---
id: P1-T07
phase: 1
wave: 3
title: Layouts mobile responsive pour /live
status: in_progress
owner: alpha
depends_on: [P1-T05]
parallelizable_with: [P1-T08]
files_owned:
  - web/components/live/LiveMobileLayout.tsx
  - web/components/live/MobileFiltersSheet.tsx
  - web/components/live/MobileVesselDrawer.tsx
  - web/components/live/MobileTopBar.tsx
  - web/components/live/MobileSatelliteFAB.tsx
  - web/hooks/useBreakpoint.ts
files_read:
  - web/app/[locale]/live/LivePageClient.tsx
  - web/components/live/FleetSidebar.tsx
  - web/components/live/VesselDrawer.tsx
  - web/components/map/LiveTrackerMap.tsx
estimated_hours: 10
---

# P1-T07 · Layouts mobile responsive pour /live

## Contexte

P1-T05 a livré `/live` en layout 3 colonnes desktop. Cette tâche **redessine la même fonctionnalité sur mobile** (< 1024px), pas un shrink mais un layout dédié : map plein écran, BottomSheet pour les filtres, drawer plein écran pour les détails navire, FAB pour le toggle satellite.

C'est une tâche critique pour le persona activiste primaire (mobile-first).

## Deliverable

`/live` utilisable sur mobile (testé sur 360×640 minimum). Tout ce qu'on peut faire en desktop est faisable en mobile en équivalent gestures.

## Spec détaillée

### `web/hooks/useBreakpoint.ts`

```ts
export function useBreakpoint(): 'mobile' | 'tablet' | 'desktop';
// mobile < 768, tablet 768-1024, desktop >= 1024
```

Implémentation : `matchMedia` listener, retourne breakpoint courant. SSR-safe (default `desktop` au mount, update au hydrate).

### `web/components/live/MobileTopBar.tsx`

Top bar mobile fixed (60px) avec :
- Logo krill-watch
- Counter `23/23` (filtered/total)
- Bouton ⚙ qui ouvre la `MobileFiltersSheet`
- Toggle DARK/SATELLITE en text mini (ou redirige vers FAB ?)

### `web/components/live/MobileSatelliteFAB.tsx`

Floating action button bottom-right (56×56), icône 🛰 / 🗺. Persiste choix dans localStorage (cohérent avec desktop).

### `web/components/live/MobileFiltersSheet.tsx`

`<BottomSheet>` (P1-T01) qui contient le contenu de `<FleetSidebar>` adapté :
- Snap points : `[10vh, 50vh, 90vh]`.
- Header : drag handle + titre "Filtres & flotte".
- Body : SeverityLegend (compact) → Layer toggles (compact) → SearchBar → Filter chips → Liste fleet.
- Quand un navire est cliqué, la sheet snap à `10vh` (ne ferme pas, juste reduce).

### `web/components/live/MobileVesselDrawer.tsx`

Wrapper full-screen pour mobile du `<VesselDrawer>`. Slide depuis la droite avec animation, header avec ← retour. Quand fermé, retourne à l'état précédent de la BottomSheet.

### `web/components/live/LiveMobileLayout.tsx`

Composant assemblage qui orchestre les éléments mobile.

```ts
type Props = {
  vessels: VesselSummary[];
  selectedSlug: string | null;
  onSelect: (slug: string | null) => void;
  layers: LayerVisibility;
  onLayerChange: (l: LayerVisibility) => void;
  filter: FleetFilter;
  onFilterChange: (f: FleetFilter) => void;
  apiBase: string;
  locale: 'fr' | 'en';
};
```

Layout :
```
┌─────────────────────────┐
│ MobileTopBar            │
├─────────────────────────┤
│                         │
│   LiveTrackerMap        │
│   (full)                │
│                  🛰     │ ← FAB
│                         │
├─────────────────────────┤  snap 10vh
│ ▬ 23 navires       ⚙    │
│                         │
│ ─ ─ MobileFiltersSheet  │
│                         │
└─────────────────────────┘
```

Quand `selectedSlug` non-null → `<MobileVesselDrawer>` overlay.

### Modification `LivePageClient.tsx`

L'orchestration desktop doit basculer sur `<LiveMobileLayout>` quand `useBreakpoint() !== 'desktop'`. Ne PAS modifier `LivePageClient.tsx` directement (hors `files_owned`) — au lieu, exposer un composant `<LiveLayoutSwitch>` dans cette tâche que P1-T05 importera. **Coordination** : ajouter le wrapper dans P1-T05 nécessitera un commit additionnel sur P1-T05 quand cette tâche est completed (à inscrire dans `## Cross-task notes`).

**Alternative plus propre** : ce fichier est listé dans `files_read` mais il faut un mini-edit. Solution : la modification finale de `LivePageClient.tsx` est faite par P1-T08 (qui a le droit d'editer) en y intégrant le switch — et cette tâche fournit le `<LiveLayoutSwitch>` clé en main.

Choisi l'alternative : c'est P1-T08 (legacy cleanup) qui fait l'intégration switch.

## Verification

```bash
npm --prefix web run typecheck
npm --prefix web run build
```

Tests manuels (Chrome DevTools mobile emulation 360×800 + iPad 768×1024) :
1. Charger `/en/live` en 360×800 → top bar + map + bottom sheet snappée à 10vh visible.
2. Drag bottom sheet vers le haut → snap à 50vh, 90vh.
3. Click sur un navire dans la sheet → drawer plein écran avec ← retour.
4. ← retour → revient à la sheet à 10vh.
5. FAB satellite → switch tiles, persistance après reload.
6. Switch device en `iPhone Landscape (812×375)` → layout réajuste correctement.
7. 1024×768 (tablet) → layout desktop ou hybrid (à décider — préférer hybrid : map + sidebar + drawer overlay non fixed).

## Cross-task notes

- Coordination avec P1-T08 : P1-T08 doit attendre la completion de P1-T07 pour intégrer le `<LiveLayoutSwitch>` dans `LivePageClient.tsx`. Voir le frontmatter `depends_on` de P1-T08.
- Si on découvre un bug dans `<BottomSheet>` (P1-T01 owned), ouvrir un commit séparé sur le fichier P1-T01 owned avec préfixe `fix(P1-T01-bug-from-T07)`.
