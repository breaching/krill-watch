---
id: P2-T06
phase: 2
wave: 2
title: Contenu éditorial 4 campagnes FR + EN
status: in_progress
owner: alpha
depends_on: [P2-T05]
parallelizable_with: [P2-T04, P2-T07]
files_owned:
  - web/data/campaigns/krill.fr.md
  - web/data/campaigns/krill.en.md
  - web/data/campaigns/whaling.fr.md
  - web/data/campaigns/whaling.en.md
  - web/data/campaigns/galapagos.fr.md
  - web/data/campaigns/galapagos.en.md
  - web/data/campaigns/west-africa.fr.md
  - web/data/campaigns/west-africa.en.md
files_read:
  - web/components/campaign/*.tsx
  - web/lib/campaigns.ts
  - templates/transhipment_review.html.j2
  - config/zones/*.geojson
estimated_hours: 14
---

# P2-T06 · Contenu éditorial 4 campagnes FR + EN

## Contexte

P2-T05 a livré le squelette des hubs de campagne avec des MD placeholders. Cette tâche **rédige le contenu éditorial bilingue complet** pour les 4 missions. C'est la tâche la plus "writing" de tout le projet.

## Deliverable

8 fichiers Markdown (4 campagnes × FR/EN) avec sections structurées, prêts à être consommés par les composants `CampaignHero`, `CampaignLegalFrame`, `CampaignSeasonCalendar`, `CampaignSourcesList`.

## Spec détaillée

### Schéma MD attendu

Chaque fichier suit ce schéma (frontmatter YAML + sections markdown nommées) :

```markdown
---
slug: krill
locale: fr
hero:
  tag: "CAMPAGNE · KRILL ANTARCTIQUE"
  title: "Aker BioMarine concentre son effort de pêche autour de la péninsule antarctique."
  lead: "La pêche industrielle de krill explose depuis 2010 — au cœur même de la chaîne alimentaire qui nourrit baleines, manchots et phoques."
  stats:
    - { value: "7", label: "navires suivis" }
    - { value: "358 kt", label: "prélèvement 2024" }
    - { value: "8e", label: "année D1MPA bloqué" }
ctaSupport: "https://paulwatsonfoundation.org/donate"
seasonCalendar:
  - { period: "Nov–Mai", label: "Saison de pêche péninsule antarctique", color: "#ff6b3d" }
  - { period: "Jun–Oct", label: "Saison morte", color: "#2a3340" }
sources:
  - { url: "https://www.ccamlr.org/", title: "CCAMLR — Convention area & catch limits" }
  - { url: "https://www.asoc.org/", title: "ASOC — Antarctic & Southern Ocean Coalition" }
  - { url: "https://news.mongabay.com/", title: "Mongabay — couverture continue" }
---

## Cadre légal & enjeu

CCAMLR (Convention pour la conservation de la faune et la flore marines de l'Antarctique) régule la pêche au krill dans la zone 48 depuis 1980...

[3-4 paragraphes denses, factuels, sourcés. Pas de rhétorique militante.]

## Pourquoi krill-watch suit cette campagne

Le krill est la pierre angulaire de l'écosystème antarctique...

[2-3 paragraphes — l'enjeu écologique en termes accessibles au random.]

## Acteurs principaux

- **Aker BioMarine (Norvège)** : flotte de 4 chalutiers + reefer Antarctic Provider...
- **Flotte chinoise (CNFC)** : Fu Yuan Yu, Yongli...
- **CPWF / M/V Bandero** : intervention Mar 2026 contre Antarctic Endurance...

## Faits marquants récents

- 2024-05 : Subarea 48.1 fermée au quota déclenché.
- 2025-08 : 48.1 fermée pour la 2e année consécutive après concentration d'effort.
- 2026-03 : Confrontation Antarctic Endurance × M/V Bandero, première collision documentée.

## Sources documentaires

(Liste linkée vers ccamlr.org / asoc.org / etc.)
```

### Spécifications par campagne

#### `krill.{fr,en}.md`
Sources : CCAMLR.org, ASOC, FishDocs, Sea Around Us, Mongabay, news Aker BioMarine, IPCC AR6 chapitre océanique.
Angle : effondrement chaîne alimentaire, lobbying contre D1MPA, pression sur prédateurs (manchots Adélie -75% sur 50 ans dans certains secteurs).
Volume cible : 1500 mots / locale.

#### `whaling.{fr,en}.md`
Sources : IWC, Iceland Marine Research Inst., ICR/Kyodo Senpaku Kaisha (Japan), Sea Shepherd archives Operation Henry Larsen.
Angle : moratoire CBI 1986, retrait Japon 2019, Kangei Maru 2024, fin-whaling Hvalur 8/9 hors moratoire, Sanctuaires baleinier.
Volume cible : 1500 mots / locale.

#### `galapagos.{fr,en}.md`
Sources : Charles Darwin Foundation, Ecuadorian Navy, IUU Watch, Pingtan Marine Enterprise (Chinese fleet), Greenpeace.
Angle : flotte chinoise de squid jiggers à la frontière de la Réserve marine, AIS off, transbordements en haute mer, 300+ navires recensés en 2017.
Volume cible : 1300 mots / locale.

#### `west-africa.{fr,en}.md`
Sources : EJF (Environmental Justice Foundation), Greenpeace Africa, Mauritania Ministry of Fisheries, ITF (FOC), Senegalese fishermen unions.
Angle : super-chalutiers chinois et russes dans les ZEE Sénégal/Mauritanie/Guinée, effondrement pêcheries artisanales, immigration et conséquences sociales.
Volume cible : 1300 mots / locale.

### Règles éditoriales

- **Ton** : journalistique, factuel, précis. Pas d'hyperbole.
- **Pas de "pillage" / "scandale" / "honte"**. Cf. spec design § 2.
- **Sources obligatoires** : chaque affirmation chiffrée doit avoir une source dans la liste sources.
- **Bilingue** : EN n'est pas une traduction littérale du FR — c'est une rédaction parallèle adaptée aux conventions journalistiques anglophones.
- **Acronymes** : à la première occurrence, écrire en toutes lettres + sigle entre parenthèses. Le composant `<Acronym>` les rendra cliquables vers le glossaire.
- **Liens externes** : ouvrent dans nouvel onglet (rendu par le composant MD parser).

## Verification

```bash
npm --prefix web run typecheck
npm --prefix web run build
```

Manuel :
1. `/fr/campagnes/krill` → hero + sections complètes, sources cliquables.
2. `/en/campagnes/krill` → parité, anglais natif (relu).
3. Idem pour les 3 autres campagnes × 2 locales = 8 vérifications.
4. Frontmatter YAML parse correctement (pas de typo).
5. Lien `paulwatsonfoundation.org/donate` ouvre.

## Cross-task notes

- Si la rédaction d'une campagne demande des données précises non documentées dans le repo, ouvrir une note dans `## Cross-task notes` du fichier MD avec `[citation needed]` plutôt que d'inventer.
- En cas de désaccord sur un fait, garder la version la plus conservatrice (la moins polémique) et noter l'alternative en commentaire HTML `<!-- alt: ... -->`.
- Cette tâche peut être confiée à un agent humain spécialisé writing — Claude Code peut produire un brouillon mais une relecture humaine OSINT est fortement recommandée avant production.
