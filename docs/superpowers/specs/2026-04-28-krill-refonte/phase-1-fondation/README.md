# Phase 1 · Fondation unifiée

> **Objectif** : `/live` à parité fonctionnelle avec le tracker actuel, dans Next.js, mobile-friendly. Hero hybride sur la home. Le legacy `frontend/app.js` est supprimé.
> **Durée estimée** : 10 jours · 8 tâches · 5 vagues d'exécution
> **Bloque** : phase 2 et phase 3

## Critère de succès

Un activiste peut faire sur **mobile** tout ce qu'il fait aujourd'hui sur desktop dans le tracker (filtrer par sévérité, sélectionner un navire, voir détails complets, basculer satellite/dark, voir les alertes en temps réel). Hero hybride en place sur la home avec phrase-choc générée depuis l'API. Aucune référence à `frontend/` ne subsiste dans le code Python ou la doc.

## Vagues d'exécution

```
┌─ Wave 0 (1 instance, séquentiel)
│   P1-T01 · Design system tokens & primitives UI
│
├─ Wave 1 (3 instances en parallèle)
│   P1-T02 · LiveTrackerMap composant React
│   P1-T03 · FleetSidebar (filtres + liste)
│   P1-T04 · VesselDrawer (panneau détails droite)
│
├─ Wave 2 (2 instances en parallèle)
│   P1-T05 · Page /live qui assemble tout
│   P1-T06 · Hero hybride sur la home
│
├─ Wave 3 (2 instances en parallèle)
│   P1-T07 · Layouts mobile responsive
│   P1-T08 · Suppression legacy frontend/ + config FastAPI
│
└─ Wave 4 (1 instance, checkpoint)
    Build prod + typecheck + Lighthouse smoke
```

## Tâches

| ID | Titre | Wave | Effort | Bloque | Bloqué par |
|---|---|---|---|---|---|
| [P1-T01](./P1-T01-design-system.md) | Design system tokens & primitives | 0 | 6h | T02-T08 | — |
| [P1-T02](./P1-T02-tracker-map-migration.md) | Migration map tracker → React | 1 | 12h | T05 | T01 |
| [P1-T03](./P1-T03-fleet-sidebar.md) | FleetSidebar (filtres + liste) | 1 | 8h | T05 | T01 |
| [P1-T04](./P1-T04-vessel-drawer.md) | VesselDrawer (détails droite) | 1 | 8h | T05 | T01 |
| [P1-T05](./P1-T05-live-page-assembly.md) | Page `/live` assemblage | 2 | 8h | T07, T08 | T02, T03, T04 |
| [P1-T06](./P1-T06-hero-hybride.md) | Hero hybride home | 2 | 8h | — | T01 |
| [P1-T07](./P1-T07-mobile-responsive.md) | Layouts mobile | 3 | 10h | — | T05 |
| [P1-T08](./P1-T08-legacy-cleanup.md) | Suppression legacy `frontend/` | 3 | 4h | — | T05, T07 |

**Total** : 64 heures · ~10 jours-homme · ~5 jours calendaires si 3 instances en parallèle.

## Tableau de bord

```
P1-T01 [ ] pending
P1-T02 [ ] pending
P1-T03 [ ] pending
P1-T04 [ ] pending
P1-T05 [ ] pending
P1-T06 [ ] pending
P1-T07 [ ] pending
P1-T08 [ ] pending
```
