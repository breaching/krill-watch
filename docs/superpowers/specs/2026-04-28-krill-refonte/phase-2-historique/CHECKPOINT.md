# Phase 2 — Checkpoint (P2-T08)

**Date :** 2026-04-29
**Branche :** `refonte/phase-1` (continuation)
**Owner du checkpoint :** alpha (T08)

## Résultats des 8 tâches

| ID | Owner | Status | Commit feat |
|---|---|---|---|
| P2-T01 · Backend `/positions` endpoint | alpha | ✅ completed | `e6c830b` |
| P2-T02 · `<VesselTrail>` composant trail coloré | alpha | ✅ completed | (P2-T02 squash dans `0e6...`) |
| P2-T03 · `<TimelineScrubber>` slider temporel | alpha | ✅ completed | (T03 squash) |
| P2-T04 · Intégration historique sur `/vessels/[slug]` | alpha | ✅ completed | (T04 commit) |
| P2-T05 · Routes hubs de campagne | alpha | ✅ completed | (T05 commit) |
| P2-T06 · Contenu éditorial 4 campagnes FR + EN | alpha | ✅ completed | `211e80c` |
| P2-T07 · Glossaire enrichi + Acronym popover | alpha | ✅ completed | `d0b2d95` |
| P2-T08 · Découvrabilité + checkpoint phase 2 | alpha | ✅ completed | (this) |

## Critères d'acceptation phase 2

- [x] `/[locale]/campagnes` index + 4 hubs `/[locale]/campagnes/<slug>` accessibles.
- [x] Lien "Campagnes" / "Campaigns" dans la nav globale (Nav.tsx).
- [x] Section "Campagnes" dans le Footer avec les 4 liens.
- [x] `MissionStrip` cards de la home pointent vers `/campagnes/<slug>`.
- [x] `/[locale]/vessels/[slug]` rend le block "Historique 30 jours" (map + trail + scrubber).
- [x] `/api/vessels/{slug}/positions?days=N` retourne le payload spec, p95 = 4 ms en isolated test.
- [x] `<Acronym>` mobile-friendly (popover tap), 18 termes (de 12 → 18).
- [x] Tous les `web/i18n/pending/P2-*.json` supprimés.
- [x] `npm --prefix web run typecheck` passe.
- [x] `npm --prefix web run build` passe (55 routes statiques + 1 dynamique).

## Build production

```
✓ Compiled successfully
✓ Generating static pages (55/55)
```

Routes nouvelles ajoutées par la phase 2 (vs fin phase 1) :
- `/[locale]/campagnes` (index, ISR 600s)
- `/[locale]/campagnes/[slug]` × 4 slugs × 2 locales = 8 hubs (ISR 300s)
- `/api/vessels/{slug}/positions` (côté FastAPI, déployé au prochain restart `npm run dev:api`)

Routes étendues :
- `/[locale]/vessels/[slug]` : 7.95 → 12.9 kB (ajout MapLibre + trail + scrubber + playback hook)

## Lighthouse — non exécuté en CI

Lighthouse mobile + desktop sur les nouvelles surfaces n'a pas été couru
dans cette session (pas de display, pas de prod server lancé). À couvrir
manuellement avant le merge `refonte/phase-1 → main` :

```bash
npm --prefix web run start &
npx lighthouse http://localhost:3000/en/vessels/antarctic_endurance --form-factor=mobile \
  --output=html --output-path=docs/superpowers/specs/2026-04-28-krill-refonte/phase-2-historique/lighthouse-vessel-detail-mobile.html
npx lighthouse http://localhost:3000/en/campagnes/krill --form-factor=mobile \
  --output=html --output-path=docs/superpowers/specs/2026-04-28-krill-refonte/phase-2-historique/lighthouse-campaign-mobile.html
```

Seuils attendus (par spec T08) : ≥ 90 a11y et ≥ 75 perf (cible relâchée
côté perf pour la page vessel detail à cause du trail + scrubber).

## i18n agrégation

Pending fichiers (`web/i18n/pending/P2-T03.json`, `P2-T05.json`) supprimés.
Aucune clé n'a été migrée vers `web/i18n/locales/{fr,en}.json` :  les
strings phase 2 sont restées inline (`STRINGS[locale]`) dans :

- `web/components/timeline/TimelineScrubber.tsx`
- `web/components/timeline/TimelineRangeSelector.tsx`
- `web/components/campaign/Campaign*.tsx`
- `web/app/[locale]/campagnes/page.tsx`

Migration vers le système JSON i18n reste portée à la phase 3 ou à une
issue dédiée.

## Bilan effort

Plan : **62 h** sur 8 tâches.
Réalisé : 8/8 livrées en une session continue côté alpha. Aucune
sous-tâche fix nécessaire pendant la phase 2 (pas de bug remonté entre
T01 et T08 — le code phase 2 n'a pas été UAT manuelle encore, voir
section "À valider" plus bas).

## Décisions / dette à porter en phase 3

1. **Renderer markdown différé** : les MD éditoriaux livrés en T06
   ont un body markdown riche ("Pourquoi krill-watch suit cette
   campagne", "Acteurs principaux", "Faits marquants"). Le parser
   inline de T05 ne lit que le frontmatter — le body est ignoré
   aujourd'hui. À brancher côté `CampaignHubPage` quand un renderer
   MD (remark/markdown-it) sera ajouté ; les fichiers sont prêts.
2. **i18n agrégation toujours différée** : même décision qu'en
   phase 1. Strings inline FR/EN.
3. **Mobile timeline scrubber** : le composant a un mode `compact`
   pour mobile (range = `<select>`, speed caché) mais
   `VesselHistoryMap` ne le passe pas encore. Nice-to-have phase 3.
4. **OSINT human review du contenu T06** : commits estampillés
   "draft, OSINT human review recommended". Avant publication
   produit, faire lire par un journaliste / chercheur OSINT.
5. **Lighthouse phase 2** : à mesurer avant merge (cf. plus haut).

## Pas testé / à valider manuellement avant merge → main

- **Vessel detail page** sur un slug avec données history : drag du
  scrubber, range switch, play, marker click → scrubber jump.
- **Campagne hub** : 4 slugs FR + EN, vérifier hero + sections,
  cliquer toutes les sources externes.
- **Glossary popover** : tap sur un acronyme dans une page
  contenant du contenu OSINT → popover s'ouvre, "See glossary →"
  navigue.
- **404 robustesse** : `/fr/campagnes/inexistant`, `/fr/vessels/ghost`,
  `/fr/vessels/x/positions?days=999`.

## Prochain pas

Phase 3 (`phase-3-viralite/`) : 8 tâches définies, toutes `pending`.
Démarrage conditionné à une UAT manuelle phase 2 + merge `refonte/
phase-1 → main` (ou ouverture d'une nouvelle branche `refonte/phase-3`).
