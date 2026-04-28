---
id: P1-T06
phase: 1
wave: 2
title: Hero hybride sur la home + agrégation i18n phase 1
status: in_progress
owner: alpha
depends_on: [P1-T01]
parallelizable_with: [P1-T05]
files_owned:
  - web/components/home/HeroHybrid.tsx
  - web/components/home/HeroHeadline.tsx
  - web/components/home/HeroMiniMap.tsx
  - web/components/home/HeroStats.tsx
  - web/lib/headline-builder.ts
  - web/i18n/locales/fr.json
  - web/i18n/locales/en.json
  - web/app/[locale]/page.tsx
files_read:
  - web/i18n/pending/*.json
  - web/lib/krill-watch.ts
  - web/components/SeverityBadge.tsx
  - web/components/MissionBadge.tsx
  - web/data/vessels.ts
  - config/zones/*.geojson
estimated_hours: 8
---

# P1-T06 · Hero hybride sur la home + agrégation i18n phase 1

## Contexte

La home actuelle (`web/app/[locale]/page.tsx`) a un hero éditorial statique ("Collecte de preuves sur les flottes industrielles…"). On le remplace par un **hero hybride** qui mélange une phrase-choc *générée depuis les données live* + 3 stats par sévérité + 2 CTA + une mini-map preview.

Cette tâche est aussi désignée **agrégateur i18n** pour la phase 1 (cf. CONVENTIONS.md §5) : elle merge les `web/i18n/pending/P1-T*.json` produits par les autres tâches dans `fr.json` / `en.json`.

## Deliverable

1. Le hero hybride en place sur la home FR + EN.
2. La phrase-choc tirée de l'API (avec fallback statique si API down).
3. Tous les fichiers `web/i18n/pending/*.json` mergés et supprimés.

## Spec détaillée

### `web/lib/headline-builder.ts`

Génère la phrase-choc selon les données live.

```ts
type HeadlineInput = {
  vesselsBySeverity: Record<Severity, number>;
  hottestZone: { code: string; vesselCount: number } | null;
  totalCritical: number;
  totalSuspicious: number;
  totalTracked: number;
};

export function buildHeadline(
  input: HeadlineInput,
  locale: 'fr' | 'en'
): { tag: string; main: string; mainAccent: string };
```

Templates de phrases (priorisé) :
1. Si `totalCritical >= 1` ET `hottestZone` :
   - FR : `tag = "MAINTENANT · CCAMLR ${zone}"`, `main = "${count} chalutiers industriels"`, `mainAccent = "en zone protégée antarctique."`
   - EN : `tag = "RIGHT NOW · CCAMLR ${zone}"`, `main = "${count} industrial trawlers"`, `mainAccent = "inside protected Antarctic waters."`
2. Si `totalSuspicious >= 1` :
   - FR : `tag = "CETTE SEMAINE"`, `main = "${count} navires"`, `mainAccent = "avec un comportement suspect en zone CCAMLR."`
3. Fallback (rien d'urgent) :
   - FR : `tag = "VEILLE CONTINUE"`, `main = "${totalTracked} navires industriels suivis"`, `mainAccent = "en zones marines protégées."`

Tests unitaires bienvenus mais pas obligatoires (la fonction est pure, vérifiable à l'œil).

### `web/components/home/HeroHeadline.tsx`

Rendu du résultat de `buildHeadline`. Layout :
```
<div>
  <span class="tag mono">● MAINTENANT · CCAMLR 48.1</span>
  <h1>
    <span>{main}</span>
    <span class="accent">{mainAccent}</span>
  </h1>
</div>
```
Animation à l'apparition : fade-up 200ms.

### `web/components/home/HeroMiniMap.tsx`

Mini-map non-interactive (180×120 desktop / hidden mobile) basée sur `<LiveTrackerMap mode="static" ... />` (ou un wrapper plus léger si T02 l'autorise pas en static — sinon ré-implémenter une mini map raster plus simple). Click → `/[locale]/live`.

Si réimplémentation simple : une carte SVG statique pré-rendue avec dots colorés selon les positions actuelles (fallback acceptable).

### `web/components/home/HeroStats.tsx`

3 stats inline horizontaux : `2 CRITIQUES · 5 SUSPECTES · 3 SURVEILLÉES`. Chaque chiffre est un lien vers `/live?bucket=at-risk` filtré.

### `web/components/home/HeroHybrid.tsx`

Composant assemblage. Server-rendered pour le SEO + OG image future.

```ts
type Props = {
  data: HeadlineInput;
  locale: 'fr' | 'en';
};
```

Layout :
```
┌─────────────────────────────────────────────┬──────────┐
│ ● MAINTENANT · CCAMLR 48.1                  │  mini    │
│                                             │  map     │
│ 11 chalutiers industriels                   │ (preview)│
│ en zone protégée antarctique.               │          │
│                                             │          │
│ [Voir la carte live →] [Comprendre…]        │          │
│                                             │          │
│ 2 CRITIQUES · 5 SUSPECTES · 3 SURVEILLÉES   │          │
└─────────────────────────────────────────────┴──────────┘
```

Mobile : minimap masquée, hero plein largeur.

### Modification `web/app/[locale]/page.tsx`

Remplacer le hero éditorial actuel par `<HeroHybrid data={...} locale={locale} />`. Conserver tout le reste below-the-fold (LiveAlertsStrip, MissionStrip, méthode, footer).

Le `data` est fetché côté server :
```ts
const summary = await fetchSummaryWithFallback(); // /api/summary
```
Si fetch échoue, utiliser un fallback statique (la phrase générique "VEILLE CONTINUE").

### Agrégation i18n

Lire tous les `web/i18n/pending/*.json` (un par tâche), merger les clés dans `web/i18n/locales/{fr,en}.json` (selon la nomenclature `<feature>.<sub>.<key>`), supprimer les fichiers pending.

Conflits de clés : préférer la version la plus complète (avec la traduction), sinon erreur explicite (la tâche ne peut pas être marquée completed avec un conflit non résolu).

## Verification

```bash
npm --prefix web run typecheck
npm --prefix web run build
npm --prefix web run dev
```

Tests :
1. Charger `/fr` → hero affiche la phrase générée depuis les vraies données live.
2. Tuer l'API (`pkill -f uvicorn`) et recharger → fallback s'affiche, pas de crash.
3. Click sur `2 CRITIQUES` → navigue vers `/fr/live?bucket=at-risk`.
4. Click sur `Voir la carte live →` → navigue vers `/fr/live`.
5. Click sur la mini-map → navigue vers `/fr/live`.
6. EN parité totale sur `/en`.
7. Vérifier qu'aucun `web/i18n/pending/*.json` ne subsiste après commit.

## Cross-task notes

- En cas de conflit i18n, ouvrir un commit séparé `chore(i18n): resolve <key> conflict between P1-TXX and P1-TYY` et résoudre manuellement.
- Si une primitive UI manque (ex: animation fade-up), créer une utility CSS dans `web/components/home/HeroHybrid.tsx` localement (PAS dans `globals.css` — pas dans `files_owned`).
