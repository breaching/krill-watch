---
id: P2-T08
phase: 2
wave: 3
title: Découvrabilité hubs + i18n agrégé + checkpoint phase 2
status: completed
owner: alpha
depends_on: [P2-T04, P2-T06, P2-T07]
parallelizable_with: []
files_owned:
  - web/components/home/MissionStrip.tsx
  - web/components/Header.tsx
  - web/components/Footer.tsx
  - web/i18n/locales/fr.json
  - web/i18n/locales/en.json
files_read:
  - web/i18n/pending/*.json
  - web/lib/campaigns.ts
  - web/app/[locale]/page.tsx
estimated_hours: 6
---

# P2-T08 · Découvrabilité hubs + i18n agrégé + checkpoint phase 2

## Contexte

Vague 3 finale phase 2 :
1. Lier les hubs de campagne depuis les surfaces existantes (home, header, footer).
2. Agréger les `web/i18n/pending/*.json` produits par les autres tâches phase 2.
3. Exécuter le checkpoint qualité de fin de phase.

## Deliverable

- Les 4 hubs sont accessibles en moins de 2 clics depuis n'importe quelle page.
- Tous les fichiers i18n pending sont mergés.
- Checkpoint passe (build prod, typecheck, Lighthouse).

## Spec détaillée

### Modification `MissionStrip.tsx`

Le composant existant affiche les 4 missions sur la home. Modifier les cards :
- Avant : carte affichant le résumé.
- Après : carte cliquable, link vers `/[locale]/campagnes/<slug>`. Au hover, scale légère + accent border.

### Modification `Header.tsx`

Ajouter dans la nav globale (entre "Vessels" et "About") un menu **"Campagnes"** (FR) / **"Campaigns"** (EN) qui :
- Sur desktop : déroule un mega-menu avec les 4 cartes mini.
- Sur mobile : sub-page `/campagnes` (l'index existant).

Implémentation : un `<details><summary>` natif suffit pour MVP, ou un dropdown headless. Pas besoin de Radix/Headless UI dans cette phase.

### Modification `Footer.tsx`

Section "Campagnes" en colonne du footer avec les 4 liens.

### Agrégation i18n

Lire et merger `web/i18n/pending/P2-T*.json` dans `fr.json` / `en.json`. Supprimer les fichiers pending. Conflits → résoudre manuellement (cf. CONVENTIONS).

### Checkpoint phase 2

```bash
cd C:/Users/sca/Desktop/KRILL

# 1. Typecheck
npm --prefix web run typecheck

# 2. Build prod
npm --prefix web run build

# 3. Lancer prod
npm --prefix web run start &

# 4. Lighthouse pages clés phase 2
npx lighthouse http://localhost:3000/en/vessels/antarctic-endurance --form-factor=mobile --output=html --output-path=docs/superpowers/specs/2026-04-28-krill-refonte/phase-2-historique/lighthouse-vessel-detail-mobile.html
npx lighthouse http://localhost:3000/en/campagnes/krill --form-factor=mobile --output=html --output-path=docs/superpowers/specs/2026-04-28-krill-refonte/phase-2-historique/lighthouse-campaign-mobile.html

# 5. Smoke test scrubber
# Ouvrir /en/vessels/antarctic-endurance, drag scrubber, vérifier que le trail réagit.

# 6. Smoke test campagne
# Ouvrir /fr/campagnes/krill, vérifier les 6 sections, scroller, cliquer sources.
```

Critères de validation :
- [ ] Lighthouse perf ≥ 75 (les pages sont plus lourdes avec map + scrubber, on relâche la cible).
- [ ] Lighthouse a11y ≥ 90.
- [ ] Tous les pending i18n mergés.
- [ ] Aucun warning de build.
- [ ] CHECKPOINT.md créé avec scores.

## Verification

(voir Checkpoint ci-dessus)

## Cross-task notes

- Si Lighthouse perf < 75 sur la page navire, les causes probables sont : trail GeoJSON trop dense, scrubber re-render trop fréquent. Mitigations : memoize, useMemo pour `filterHistoryUpTo`, downsample à 250 points max après le filter.
