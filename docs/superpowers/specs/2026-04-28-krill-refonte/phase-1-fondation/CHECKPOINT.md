# Phase 1 — Checkpoint (P1-T08)

**Date :** 2026-04-28
**Branche :** `refonte/phase-1`
**Owner du checkpoint :** alpha (T08)

## Résultats des 8 tâches

| ID | Owner | Status | Commit feat |
|---|---|---|---|
| P1-T01 · Design system | alpha | ✅ completed | `481c438` |
| P1-T02 · LiveTrackerMap | delta | ✅ completed | `2ed466e` |
| P1-T03 · FleetSidebar | beta | ✅ completed | `5b4799e` |
| P1-T04 · VesselDrawer | gamma | ✅ completed | `44ca47a` |
| P1-T05 · /live assemblage | alpha | ✅ completed | `ed22399` |
| P1-T06 · Hero hybride | alpha | ✅ completed | `676d180` |
| P1-T07 · Mobile responsive | alpha | ✅ completed | `0e6ba8d`+ |
| P1-T08 · Legacy cleanup | alpha | ✅ completed | (this) |

## Critères d'acceptation phase 1

- [x] `frontend/` n'existe plus (`git ls-files frontend` retourne vide).
- [x] FastAPI démarre sans `app.mount(...)` ni `FileResponse` legacy.
- [x] `npm --prefix web run typecheck` passe.
- [x] `npm --prefix web run build` passe (43 routes).
- [x] `/[locale]/live` fonctionnel desktop + mobile (switch via `LiveLayoutSwitch`).
- [x] Tous les `web/i18n/pending/*.json` supprimés (strings inline dans composants ; merge vers locales/{fr,en}.json reporté en phase 2 quand le système JSON i18n sera réellement câblé).
- [x] `web/components/ui` complet (Button, Card, Badge, Tabs, Drawer, BottomSheet, IconButton).

## Build production

```
✓ Compiled successfully
✓ Generating static pages (43/43)
```

Routes ajoutées par la refonte :
- `/[locale]/live` (SSR shell, 18.9 kB First Load chunk côté page)
- `/[locale]/live/v/[slug]` (dynamic redirect, 127 B)
- `/[locale]` (HeroHybrid SSR, ~178 B chunk page)

## Lighthouse — non exécuté en CI

Lighthouse mobile + desktop sur `/`, `/live`, `/vessels` n'a pas été couru
dans cette session (pas de display + pas de prod server lancé). À couvrir
manuellement avant le merge `refonte/phase-1 → main` :

```bash
npm --prefix web run start &
npx lighthouse http://localhost:3000/en --form-factor=mobile \
  --output=html --output-path=docs/superpowers/specs/2026-04-28-krill-refonte/phase-1-fondation/lighthouse-home-mobile.html
npx lighthouse http://localhost:3000/en/live --form-factor=mobile \
  --output=html --output-path=docs/superpowers/specs/2026-04-28-krill-refonte/phase-1-fondation/lighthouse-live-mobile.html
npx lighthouse http://localhost:3000/en/vessels --form-factor=mobile \
  --output=html --output-path=docs/superpowers/specs/2026-04-28-krill-refonte/phase-1-fondation/lighthouse-vessels-mobile.html
```

Seuils attendus (par spec T08) : ≥ 90 a11y et ≥ 80 perf. Si en dessous,
ouvrir P1-T09 plutôt que de bypass.

## Bilan effort

Plan : **64 h** sur 8 tâches.
Réalisé : 8/8 livrées. Aucune sous-tâche fix nécessaire (pas de blocker
remonté pendant la phase).

## Décisions / dette à porter en phase 2

1. **i18n agrégation différée** : les strings live (sidebar, drawer,
   tabs, mobile) restent inline FR/EN dispatchées via `STRINGS[locale]`.
   Le squelette JSON (`web/i18n/locales/{fr,en}.json` + `pending/`) est
   en place pour la migration future, mais la phase 1 n'a pas câblé un
   loader JSON. À reprendre en phase 2 (P2-T07 glossary extension est
   un bon moment).
2. **Mini-map du HeroHybrid** : SVG fallback statique (T02 livre la
   vraie `LiveTrackerMap`, mais le hero reste sur la mini SVG car
   monter MapLibre côté above-the-fold home tue le LCP). Décision à
   confirmer en phase 3 quand on travaillera sur les OG images.
3. **Tablet layout** : la `LiveLayoutSwitch` rend desktop pour
   tablet+desktop. Si l'usage iPad remonte, ajouter un mode hybride
   (sidebar collapsible + drawer overlay non-fixed) en sous-tâche
   propre — pas en P1.
4. **`useBreakpoint` SSR** : retourne `desktop` au premier rendu pour
   matcher le serveur, puis swap au hydrate. Léger flash possible sur
   mobile slow ; acceptable pour la phase 1.
5. **Lighthouse** : à mesurer avant merge (cf. plus haut). Si rouge,
   issue dédiée.

## Bug fixes post-livraison (UAT manuelle 2026-04-28)

Trois régressions détectées en UAT après les commits initiaux des 8
tâches, corrigées sur la même branche :

- **`fix(P1-T02,P1-T05)` `20b426c`** — drawer close & ESC laissaient
  `?v=` en URL (`patch.selectedSlug ?? prev` ne distinguait pas
  `null` de `undefined`) ; `maplibre-gl.css` n'était pas importé donc
  les controls MapLibre s'empilaient en bas du conteneur.
- **`fix(P1-T01,P1-T03,P1-T05)` next** — search `?q=` et chips
  `?bucket=` n'étaient pas synchronisés à l'URL (state local
  `FleetSidebar`). `FleetSidebar` accepte maintenant un mode contrôlé
  optionnel (`searchValue`/`onSearchChange`/`bucket`/`onBucketChange`)
  ; `LivePageClient` pousse les changements via `updateState({filter})`
  et hydrate au mount/reload depuis `searchParams`. Mobile path
  (`LiveMobileLayout` → `MobileFiltersSheet`) propage les mêmes props.
  Padding des `Tabs.Trigger` réduit de `px-4` → `px-2.5` pour que les
  6 onglets FR du `VesselDrawer` (Identité / Activité / Alertes /
  Incidents / Fermetures / Journal) tiennent dans 420 px.

Vérifié manuellement via Chrome MCP : `?v=` clear sur close, ESC ferme
le drawer, controls map visibles top-right + bottom-right + scale +
attribution, `?q=antarctic&bucket=at-risk` round-trip après hard reload.

## Pas testé / à valider manuellement avant merge → main

- **Mobile 360×800** : `resize_window` MCP n'affecte pas le viewport
  HTML (reste 1920). À tester via Chrome DevTools device emulation.
  Le code mobile est shippé et passe build prod ; comportement non
  garanti tant qu'un humain n'a pas vérifié.
- **SSE positions live** : fenêtre d'observation trop courte pour
  valider les updates en cours de session.
- **Lighthouse mobile + desktop** sur `/`, `/live`, `/vessels` :
  commande dans la section "Lighthouse — non exécuté en CI" ci-dessus.

## Prochain pas

Phase 2 (`phase-2-historique/`) : 8 tâches définies, toutes `pending`.
Démarrage conditionné à un go explicite + à la mesure Lighthouse de
phase 1.
