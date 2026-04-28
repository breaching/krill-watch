---
id: P1-T04
phase: 1
wave: 1
title: VesselDrawer — panneau détails navire (droite)
status: in_progress
owner: gamma
depends_on: [P1-T01]
parallelizable_with: [P1-T02, P1-T03]
files_owned:
  - web/components/live/VesselDrawer.tsx
  - web/components/live/tabs/VesselIdentityTab.tsx
  - web/components/live/tabs/VesselActivityTab.tsx
  - web/components/live/tabs/VesselAlertsTab.tsx
  - web/components/live/tabs/VesselIncidentsTab.tsx
  - web/components/live/tabs/VesselClosuresTab.tsx
  - web/components/live/tabs/VesselEventLogTab.tsx
files_read:
  - frontend/app.js
  - frontend/index.html
  - web/lib/krill-watch.ts
  - web/components/Flag.tsx
  - web/components/SeverityBadge.tsx
  - web/components/MissionBadge.tsx
  - web/lib/glossary.ts
estimated_hours: 8
---

# P1-T04 · VesselDrawer — panneau détails navire (droite)

## Contexte

Quand un navire est sélectionné dans le tracker, `frontend/app.js` (fonctions `renderDetail`, `renderActivity`, `renderAlerts`, etc.) remplit un panneau droit avec 6 onglets : **Identity**, **Activity**, **Alerts**, **Incidents**, **Closures**, **Event Log**. Cette tâche **réécrit ce panneau en `<VesselDrawer>` React** qui consomme l'API et expose les mêmes informations.

## Deliverable

Un composant `<VesselDrawer>` qui contrôle son ouverture/fermeture, 6 sous-composants Tab (un par onglet), tous typés, sans état global.

## Spec détaillée

### `web/components/live/VesselDrawer.tsx`

```ts
type Props = {
  slug: string | null;             // null = drawer fermé
  apiBase: string;
  onClose: () => void;
  locale: 'fr' | 'en';
};
```

Comportement :
- Quand `slug` change, fetch `${apiBase}/api/vessels/${slug}` (déjà existant).
- Affiche un skeleton pendant le loading.
- Wrapper = `<Drawer>` de la primitive UI (P1-T01), side `right`, width `420px` desktop / `100vw` mobile.
- Header sticky : Flag + nom + sévérité badge + bouton close.
- Body : Tabs (P1-T01) avec les 6 onglets.
- Footer : `<ShareButton>` (placeholder en P1, vrai en phase 3) — pour l'instant juste un bouton "Copy link" qui copie l'URL `/live/v/<slug>` dans le presse-papiers.

### Onglets

#### `VesselIdentityTab.tsx`
Tableau key/value : Operator, IMO, MMSI, Callsign, Flag (full name), Built, Length, GT, Type, OFAC status, ITF (FOC) status, Beneficial owner. Source : `data.identity`. Si une valeur est manquante, afficher `—` en muted.

#### `VesselActivityTab.tsx`
- Last seen (timestamp + ago).
- Last position (lat/lon avec lien marinetraffic).
- Speed (knots).
- Course (degrees).
- Hours fishing (last 7 days, source GFW).
- Current zones (badges).
- Sparkline 24h fishing hours (mini SVG inline, pas de lib).

#### `VesselAlertsTab.tsx`
Liste chronologique (newest first) des alertes sévères des 30 derniers jours. Chaque alerte = `<Card>` avec : sévérité badge, titre auto (`{event_type} · {zone or detail}`), timestamp, contexte court (1-2 lignes). Click → scroll/zoom map sur la position de l'alerte (callback prop).

#### `VesselIncidentsTab.tsx`
Liste des incidents documentés avec sources externes (ex: Bandero collision Mar 2026). Source : `data.documented_incidents`. Format proche de la page `/vessels/[slug]` actuelle.

#### `VesselClosuresTab.tsx`
Si le navire est listé dans une fermeture CCAMLR active (ou récente), afficher la fermeture (zone, dates, statut). Source : `data.relevant_closures`.

#### `VesselEventLogTab.tsx`
Log brut filtré sur ce navire (ZONE_ENTERED / ZONE_LEFT / AIS_GAP_OPENED / AIS_GAP_CLOSED / SEVERITY_CHANGED). Source : `data.events`. Mono font, 1 ligne par event, hover = highlight + montre source.

## Verification

```bash
npm --prefix web run typecheck
```

Test manuel : créer `web/app/dev/drawer/page.tsx` qui rend `<VesselDrawer slug="antarctic-endurance" apiBase={...} onClose={() => {}} />` plein écran. Vérifier :
- Skeleton pendant le fetch.
- Header avec drapeau norvégien + nom + badge CRITIQUE.
- Onglets switchable au click et au clavier (←/→).
- Tab Identity affiche les valeurs réelles.
- Bouton "Copy link" copie l'URL.

Supprimer la page de test avant commit.

## Cross-task notes

- L'API `/api/vessels/<slug>` est inchangée (côté Python). Si une donnée manque, ne pas modifier le backend dans cette tâche — créer un fallback `—` et noter pour phase 2.
- Les events sources potentielles externes (CCAMLR, OFAC, ITF) sont déjà rendues sous forme de liens dans la réponse API — ne pas ajouter de logique de fetch externe.
