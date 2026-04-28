---
id: P2-T07
phase: 2
wave: 2
title: Glossaire enrichi (dark fleet, FOC, transhipment…)
status: in_progress
owner: alpha
depends_on: []
parallelizable_with: [P2-T04, P2-T06]
files_owned:
  - web/lib/glossary.ts
  - web/components/Acronym.tsx
files_read:
  - web/app/globals.css
  - web/lib/i18n.ts
estimated_hours: 4
---

# P2-T07 · Glossaire enrichi

## Contexte

Le glossaire actuel (`web/lib/glossary.ts`) couvre 14 termes mais en manque plusieurs essentiels pour le random et le journaliste : *dark fleet*, *FOC* (flag of convenience), *transhipment*, *IUU* (déjà présent), *EEZ*, *MMSI* (présent), *trigger closure*, etc.

Cette tâche **étend le glossaire de 8-10 termes** et améliore le rendu de `<Acronym>` pour la mobile (tap-to-show plutôt que hover).

## Deliverable

- Glossaire passe de 14 à 22-24 entrées bilingues.
- `<Acronym>` fonctionne en mobile (tap au lieu de hover).
- Toutes les occurrences de ces nouveaux termes dans le contenu éditorial existant sont automatiquement liées.

## Spec détaillée

### Termes à ajouter

| Terme | Définition FR (1 phrase) | Définition EN (1 phrase) |
|---|---|---|
| Dark fleet | Navires opérant volontairement sans émettre leur position AIS pour échapper à la surveillance. | Vessels deliberately operating with AIS off to evade tracking. |
| FOC | Pavillon de complaisance — registre maritime étranger choisi pour échapper à la régulation du pays d'origine. | Flag of convenience — a foreign maritime registry chosen to evade home-country regulation. |
| Transhipment | Transbordement en mer : transfert de cargaison entre navires sans passage par un port. | At-sea cargo transfer between vessels without port call. |
| EEZ | Zone économique exclusive : 200 milles nautiques sous juridiction côtière exclusive. | Exclusive Economic Zone: 200 nautical miles of exclusive coastal jurisdiction. |
| Trigger closure | Fermeture déclenchée d'une pêcherie quand le quota CCAMLR est atteint. | Triggered fishery closure once a CCAMLR quota is reached. |
| Reefer | Navire frigorifique servant aux transbordements en mer. | Refrigerated cargo vessel used for at-sea transhipment. |
| Beneficial owner | Propriétaire effectif réel d'un navire, derrière la société-écran. | True beneficial owner of a vessel, behind shell companies. |
| Subarea | Sous-zone CCAMLR (ex: 48.1, 48.2) avec quota propre. | CCAMLR subarea (e.g., 48.1, 48.2) with its own quota. |

(Garder cette liste comme spec — l'implémenteur peut affiner les phrases courtes.)

### Modifications `web/lib/glossary.ts`

Ajouter chaque entrée selon le schéma existant :

```ts
export const GLOSSARY: Record<string, { fr: string; en: string; longFormFR?: string; longFormEN?: string }> = {
  // existant…
  'dark fleet': {
    fr: 'Navires opérant volontairement sans AIS pour échapper à la surveillance.',
    en: 'Vessels deliberately operating with AIS off to evade tracking.',
  },
  FOC: {
    fr: 'Pavillon de complaisance.',
    en: 'Flag of convenience.',
    longFormFR: 'Registre maritime étranger choisi pour échapper à la régulation du pays d\'origine.',
    longFormEN: 'A foreign maritime registry chosen to evade home-country regulation.',
  },
  // etc.
};
```

### Modifications `<Acronym>`

Comportement actuel : hover desktop. Modifier pour :
- Mobile : tap → popover s'ouvre, click extérieur ou tap second sur le terme → ferme.
- Desktop : hover comme avant + click pour pin (rester ouvert).
- A11y : `<button>` au lieu de `<span>` cliquable, `aria-expanded`, `aria-controls` vers la popover.

Implémentation : remplacer le pattern hover-only par un état `open` géré, `useClickOutside`, et une popover positionnée en `position: absolute` (avec collision detection si possible — sinon laisser sortir de l'écran latéralement, c'est OK pour MVP).

## Verification

```bash
npm --prefix web run typecheck
```

Tests manuels :
1. `/fr/about` → glossaire affiche 22+ entrées (lister manuellement pour confirmer).
2. Survoler "FOC" dans une page contenant le mot → popover avec définition.
3. Mobile (DevTools 360×800) → tap "FOC" → popover, tap extérieur → ferme.
4. Tab clavier dans le contenu → focus arrive sur les acronymes, Enter ouvre.
5. Aucune occurrence de "transhipment" / "dark fleet" / "FOC" dans le code source ne reste sans `<Acronym>` wrapper (si elle est dans une zone éditoriale FR/EN).

## Cross-task notes

- Sur les MD éditoriaux livrés par P2-T06, le wrapping `<Acronym>` est automatique via le parser Markdown si le terme est dans le glossaire. Pas de coordination supplémentaire nécessaire — P2-T06 et cette tâche peuvent se livrer indépendamment.
