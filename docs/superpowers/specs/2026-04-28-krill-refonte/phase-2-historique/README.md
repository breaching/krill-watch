# Phase 2 · Historique satellite & contenu campagne

> **Objectif** : trail satellite cumulatif coloré + timeline scrubber sur les dossiers navires. 4 hubs de campagne avec contenu éditorial bilingue. Glossaire enrichi.
> **Durée estimée** : 10 jours · 8 tâches · 4 vagues d'exécution
> **Bloqué par** : phase 1 100% completed
> **Bloque** : phase 3

## Critère de succès

Sur le dossier `/vessels/antarctic-endurance`, je peux faire glisser le scrubber de J-30 à maintenant et voir la trajectoire se redessiner. La couleur du trail change selon la sévérité instantanée (vert → orange → rouge en entrant en zone). Les 4 hubs de campagne (`/campagnes/{krill,whaling,galapagos,west-africa}`) sont accessibles depuis la home et le menu, avec contenu éditorial complet FR + EN. Glossaire enrichi de 8+ nouveaux termes (dark fleet, FOC, IUU, transhipment, etc.).

## Vagues d'exécution

```
┌─ Wave 0 (1 instance, séquentiel)
│   P2-T01 · Backend endpoint /api/vessels/<slug>/positions?days=N
│
├─ Wave 1 (3 instances en parallèle)
│   P2-T02 · <VesselTrail> composant trail cumulatif coloré
│   P2-T03 · <TimelineScrubber> composant timeline a11y
│   P2-T05 · Routes & layout des hubs de campagne (sans contenu)
│
├─ Wave 2 (3 instances en parallèle)
│   P2-T04 · Intégration trail + scrubber dans /vessels/[slug]
│   P2-T06 · Contenu éditorial 4 campagnes FR + EN
│   P2-T07 · Glossaire enrichi (8 termes)
│
├─ Wave 3 (1 instance, séquentiel)
│   P2-T08 · Lien hubs depuis home + nav + checkpoint phase 2
```

## Tâches

| ID | Titre | Wave | Effort | Bloque | Bloqué par |
|---|---|---|---|---|---|
| [P2-T01](./P2-T01-backend-positions-endpoint.md) | Backend endpoint historical positions | 0 | 6h | T02, T04 | — |
| [P2-T02](./P2-T02-vessel-trail-component.md) | `<VesselTrail>` trail coloré | 1 | 8h | T04 | T01 |
| [P2-T03](./P2-T03-timeline-scrubber.md) | `<TimelineScrubber>` slider temporel | 1 | 8h | T04 | — |
| [P2-T04](./P2-T04-vessel-page-history.md) | Intégration historique dossier navire | 2 | 8h | T08 | T02, T03 |
| [P2-T05](./P2-T05-campaign-hub-routes.md) | Routes hubs de campagne | 1 | 8h | T06, T08 | — |
| [P2-T06](./P2-T06-campaign-content.md) | Contenu éditorial 4 campagnes | 2 | 14h | T08 | T05 |
| [P2-T07](./P2-T07-glossary-extension.md) | Glossaire enrichi (dark fleet, FOC…) | 2 | 4h | — | — |
| [P2-T08](./P2-T08-discoverability-checkpoint.md) | Découvrabilité + checkpoint phase 2 | 3 | 6h | — | T04, T06, T07 |

**Total** : 62 heures · ~10 jours-homme · ~5 jours calendaires si 3 instances bien orchestrées.

## Tableau de bord

```
P2-T01 [ ] pending
P2-T02 [ ] pending
P2-T03 [ ] pending
P2-T04 [ ] pending
P2-T05 [ ] pending
P2-T06 [ ] pending
P2-T07 [ ] pending
P2-T08 [ ] pending
```
