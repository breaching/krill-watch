---
id: P2-T05
phase: 2
wave: 1
title: Routes & layout des hubs de campagne
status: in_progress
owner: alpha
depends_on: []
parallelizable_with: [P2-T02, P2-T03]
files_owned:
  - web/app/[locale]/campagnes/[slug]/page.tsx
  - web/app/[locale]/campagnes/page.tsx
  - web/components/campaign/CampaignHero.tsx
  - web/components/campaign/CampaignFleetList.tsx
  - web/components/campaign/CampaignTimeline.tsx
  - web/components/campaign/CampaignLegalFrame.tsx
  - web/components/campaign/CampaignSeasonCalendar.tsx
  - web/components/campaign/CampaignSourcesList.tsx
  - web/lib/campaigns.ts
files_read:
  - web/data/vessels.ts
  - web/lib/krill-watch.ts
  - web/lib/i18n.ts
  - web/components/Flag.tsx
  - web/components/SeverityBadge.tsx
estimated_hours: 8
---

# P2-T05 · Routes & layout des hubs de campagne

## Contexte

Les 4 missions (Krill / Whaling / Galápagos / West Africa) doivent avoir leur propre **hub URL stable** : `/[locale]/campagnes/<slug>`. C'est un point d'ancrage SEO, newsletter, et partage.

Cette tâche crée la **structure** des routes + composants (layouts vides). Le contenu éditorial bilingue est livré séparément en P2-T06.

## Deliverable

5 routes Next.js (1 index + 4 pages slug) avec layout complet, composants vides ou avec données placeholder. Quand le contenu de P2-T06 sera mergé, les pages s'afficheront complètes sans nouveau code structurel.

## Spec détaillée

### `web/lib/campaigns.ts`

Source de vérité pour les 4 campagnes.

```ts
export const CAMPAIGN_SLUGS = ['krill', 'whaling', 'galapagos', 'west-africa'] as const;
export type CampaignSlug = typeof CAMPAIGN_SLUGS[number];

export type Campaign = {
  slug: CampaignSlug;
  vesselFlags?: string[];                  // pour filtrer la liste fleet
  vesselSlugs?: string[];                  // override list précis
  primaryColor: string;                    // pour le hero gradient
  bgGradient: string;                      // CSS gradient
  // Le contenu textuel (titre, lead, contexte légal, etc.) est en MD bilingue, fourni par P2-T06
};

export const CAMPAIGNS: Record<CampaignSlug, Campaign> = {
  krill: { slug: 'krill', vesselSlugs: ['antarctic-endurance', 'antarctic-sea', 'saga-sea', 'antarctic-provider', 'fu-yuan-yu-9199', 'yongli', 'm-v-bandero'], primaryColor: '#ff6b3d', bgGradient: 'linear-gradient(135deg, #3a2010, #1f1208)' },
  whaling: { slug: 'whaling', vesselSlugs: ['kangei-maru', 'hvalur-8', 'hvalur-9'], primaryColor: '#ff3b6b', bgGradient: 'linear-gradient(135deg, #3a1020, #1f0810)' },
  galapagos: { slug: 'galapagos', vesselFlags: ['CN'], primaryColor: '#f5b042', bgGradient: 'linear-gradient(135deg, #1a3010, #0e1d08)' },
  'west-africa': { slug: 'west-africa', vesselFlags: ['CN', 'RU'], primaryColor: '#5ec8ff', bgGradient: 'linear-gradient(135deg, #10303a, #081d20)' },
};

export function getCampaign(slug: string): Campaign | null;
export function getCampaignVessels(slug: CampaignSlug, allVessels: VesselSummary[]): VesselSummary[];
```

### `web/app/[locale]/campagnes/page.tsx`

Index : grille des 4 campagnes (cards). Réutilise visuellement `MissionStrip` actuel mais en page dédiée + plus large + chaque card link vers son hub.

### `web/app/[locale]/campagnes/[slug]/page.tsx`

Page de hub. ISR avec revalidate 300s.

Structure des composants :
```tsx
<>
  <CampaignHero slug={slug} locale={locale} />
  <CampaignLegalFrame slug={slug} locale={locale} />
  <CampaignFleetList slug={slug} locale={locale} />
  <CampaignTimeline slug={slug} locale={locale} />
  <CampaignSeasonCalendar slug={slug} locale={locale} />
  <CampaignSourcesList slug={slug} locale={locale} />
</>
```

Gestion 404 : si `slug` n'est pas dans `CAMPAIGN_SLUGS`, `notFound()`.

### Composants

#### `CampaignHero.tsx`
Hero éditorial : background gradient (depuis `bgGradient`), tagline mono, titre éditorial, 3 chiffres-clés (vessels suivis / catch annuel / saison), CTA "Soutenir CPWF" + "Voir la flotte". Le contenu textuel vient de fichiers MD bilingues (lus en server depuis `web/data/campaigns/<slug>.<locale>.md`) — P2-T06 livre ces MD.

Pour cette tâche P2-T05, créer des MD placeholders (`# TODO: Krill content`, etc.) pour que les pages se compilent.

#### `CampaignLegalFrame.tsx`
Section "Cadre légal & enjeu" : prose bilingue (CCAMLR pour krill, IWC pour whaling, etc.). Lit MD section.

#### `CampaignFleetList.tsx`
Liste des navires de la campagne, filtrée via `getCampaignVessels()`. Réutilise les composants existants (`Flag`, `SeverityBadge`, etc.). Click vessel → `/vessels/[slug]`.

#### `CampaignTimeline.tsx`
Liste chronologique des incidents/événements clés des 90 derniers jours pour les navires de la campagne. Source : `${apiBase}/api/events?slugs=...&days=90`.

#### `CampaignSeasonCalendar.tsx`
Visualisation simple : barres horizontales annuelles avec les périodes pertinentes (ex: krill = Nov-Mai péninsule ; whaling = Jun-Sep Iceland). Statique, alimenté par MD.

#### `CampaignSourcesList.tsx`
Liste de liens externes (CCAMLR.org, ASOC, mongabay, etc.). Source : MD section.

## Verification

```bash
npm --prefix web run typecheck
npm --prefix web run build
```

Tests manuels :
1. `/fr/campagnes` → grille des 4 campagnes.
2. `/fr/campagnes/krill` → hub krill avec hero, sections vides ou placeholder content.
3. `/fr/campagnes/inexistant` → 404.
4. `/en/campagnes/whaling` → parité.
5. La page se compile sans erreur même si les MD content sont des placeholders.

## Cross-task notes

- Les MD bilingues (`web/data/campaigns/*.{fr,en}.md`) sont livrés par P2-T06 ; ne pas écrire le contenu réel ici (juste des placeholders).
- L'i18n des labels structurels (titre "Cadre légal", "Flotte suivie", "Calendrier saisonnier") via `web/i18n/pending/P2-T05.json`.
