# Conventions multi-agents

Règles à suivre pour exécuter les tâches de cette refonte **en parallèle sur plusieurs instances de Claude Code** sans collision.

## 1. Format de frontmatter (obligatoire sur chaque tâche)

```yaml
---
id: P1-T01                         # phase-tâche, unique
phase: 1                           # 1 | 2 | 3
title: Design system tokens & primitives UI
status: pending                    # pending | in_progress | completed | blocked
owner: ""                          # nom/handle de l'instance qui l'a prise (vide si pending)
depends_on: []                     # liste d'IDs qui doivent être completed avant
parallelizable_with: [P1-T03]      # IDs explicitement OK en simultané
files_owned:                       # CHEMINS EXCLUSIFS — seule cette tâche écrit dedans
  - web/components/ui/Button.tsx
  - web/lib/tokens.ts
files_read:                        # lecture seule — overlap autorisé
  - web/app/globals.css
  - web/tailwind.config.ts
estimated_hours: 6
wave: 0                            # 0=séquentiel start, 1+=parallèle
---
```

## 2. Workflow d'une instance Claude Code prenant une tâche

1. **Choisir** : ouvrir le `README.md` de la phase courante, repérer une tâche dans la **vague active** dont `status: pending` et dont toutes les `depends_on` sont `completed`.
2. **Verrouiller** : éditer le frontmatter de la tâche choisie pour passer `status: in_progress` + remplir `owner`. Commit immédiat (`chore(plan): pick P1-TXX`). Si autre instance a déjà verrouillé → choisir une autre tâche.
3. **Travailler** : ne modifier QUE les `files_owned`. Lire `files_read` librement. Si un fichier doit être touché qui n'est pas listé → STOP, ouvrir une discussion (ne pas étendre la portée silencieusement).
4. **Vérifier** : exécuter la section `## Verification` du fichier de tâche (typecheck, build, tests si pertinents). Toutes les commandes doivent passer.
5. **Livrer** : commit final descriptif, frontmatter `status: completed`, `owner` reste rempli pour traçabilité.

## 3. Règle d'or : un fichier = un propriétaire

Si deux tâches doivent toucher le même fichier, c'est un **bug de planification** — il faut splitter ou sérialiser. Ouvrir une PR contre le plan, pas contre le code.

## 4. Communication inter-tâches

- **Types partagés** : exposés depuis un fichier détenu par la tâche fondation de la vague 0 (typiquement `web/lib/types.ts` ou les modules existants).
- **Composants partagés** : la tâche P1-T01 (DS) en publie. Les autres tâches consomment via import — elles ne *modifient pas* le DS, elles le *consomment*.
- **Si un import manque** : écrire un mock typesafe local et noter dans une section `## Cross-task notes` du fichier de tâche, à fixer plus tard par le propriétaire du fichier source.

## 5. Conflits Git inévitables

Certains fichiers transverses ont besoin d'être modifiés par plusieurs tâches (ex: `web/i18n/locales/fr.json`). Pour ceux-là :

- Lister explicitement le fichier dans `files_owned` de **une seule** tâche désignée "agréga­teur i18n" qui consolide les modifs.
- Les autres tâches qui ont besoin d'ajouter des clés écrivent dans `web/i18n/pending/<task-id>.json` (un fichier par tâche, jamais en conflit), l'agrégateur merge à la fin.

Pattern à appliquer pour : i18n, `package.json` (deps), `globals.css` (tokens partagés).

## 6. Statuts blocants

Si une tâche est `status: blocked`, mettre la raison en haut du fichier (`> BLOCKED: <raison>`). Un autre agent peut alors la débloquer ou re-prioritiser.

## 7. Tests d'intégration entre tâches

À la fin de chaque vague, une **tâche checkpoint** (généralement la dernière de la vague) exécute :
- Build production (`npm --prefix web run build`)
- Typecheck (`npm --prefix web run typecheck`)
- Lighthouse smoke (mobile + desktop) sur les pages clés

Si checkpoint échoue → la vague est `blocked`, on identifie la tâche fautive, on corrige, on relance.

## 8. Convention de commit

```
feat(P1-T03): hero hybride above-the-fold component
fix(P1-T03): adjust mini-map preview clipping
chore(plan): mark P1-T03 completed
```

Préfixes par tâche (`P1-T03`) → permet de filtrer le log par tâche / par phase. Squash en fin de phase si désiré.

## 9. Branches

Stratégie suggérée :
- `main` reste stable.
- Une branche par phase : `refonte/phase-1`, `refonte/phase-2`, `refonte/phase-3`.
- Chaque tâche commit directement sur la branche de phase (pas de feature branches par tâche — l'isolation est déjà au niveau fichier).
- Merge phase → main quand la **tâche checkpoint** de la dernière vague est completed.

## 10. Reset / rollback

Chaque tâche doit pouvoir être **annulée** sans casser les autres :
- Si on rollback une tâche, on supprime les fichiers qu'elle a créés et on revert ses modifs sur les fichiers existants.
- Les `files_owned` rendent ce calcul trivial : `git restore <files_owned> && rm <new files>`.
