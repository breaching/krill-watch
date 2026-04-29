# krill-watch · refonte · orchestration

> Plan d'exécution multi-agents pour la spec [2026-04-28-krill-refonte-design.md](../2026-04-28-krill-refonte-design.md).
> Lis d'abord la spec, puis [CONVENTIONS.md](./CONVENTIONS.md), puis le README de la phase en cours.

## Vue d'ensemble

3 phases, 24 tâches au total, conçues pour **exécution parallèle par plusieurs Claude Code** sans collision de fichiers.

| Phase | Tâches | Effort estimé | But | Phase verrou |
|---|---|---|---|---|
| 1 · Fondation | 8 | 10 jours | `/live` à parité dans Next.js, mobile, hero hybride, legacy supprimé | bloque 2 et 3 |
| 2 · Historique & contenu | 8 | 10 jours | Trail + scrubber, 4 hubs de campagne, glossaire enrichi | bloque 3 |
| 3 · Viralité & contribution | 8 | 12 jours | Pages incident auto, OG dynamiques, partage, formulaire, digest | terminal |

**Total** : 24 tâches, ~32 jours-homme, 5-7 semaines calendaires si 1 dev solo · 3-4 semaines si 2-3 instances Claude Code en parallèle bien orchestrées.

## Dépendances inter-phases

```
Phase 1 (fondation) ─────┐
                         │  bloque
                         ↓
                Phase 2 (historique) ─────┐
                                          │  bloque
                                          ↓
                                Phase 3 (viralité)
```

Chaque phase doit être 100% complétée avant de démarrer la suivante. À l'intérieur d'une phase, les tâches sont organisées en **vagues parallélisables**.

## Vagues d'exécution typiques (modèle)

Une phase est typiquement structurée ainsi :

```
Vague 0 (séquentielle) : tâche fondation (DS, types partagés, helpers)
        ↓
Vague 1 (parallèle, 3-4 instances) : composants/pages indépendants
        ↓
Vague 2 (parallèle, 2 instances) : intégration / assemblage
        ↓
Vague 3 (séquentielle) : nettoyage, suppression, suite
```

Le détail des vagues par phase est dans le `README.md` de chaque dossier `phase-N-*/`.

## Comment lancer une phase

### Solo (1 instance Claude Code)
```
/gsd:execute-phase docs/superpowers/specs/2026-04-28-krill-refonte/phase-1-fondation/
```

### Parallèle (plusieurs instances)
1. Une instance maître prépare la **vague 0** (tâche bloquante).
2. Quand vague 0 est `status: completed`, on lance N instances en simultané, chacune sur **une tâche distincte de la vague 1** (vérifier `parallelizable_with` dans le frontmatter).
3. On synchronise via le statut `completed` dans le frontmatter de chaque tâche.
4. Vague 2 démarre quand toutes les tâches de vague 1 sont completed.

Les conflits de fichiers sont **structurellement empêchés** par les `files_owned` : aucune tâche n'a le droit d'écrire dans un fichier qu'une autre tâche détient. Voir `CONVENTIONS.md`.

## Index des phases

- [phase-1-fondation/README.md](./phase-1-fondation/README.md) — vagues + 8 tâches
- [phase-2-historique/README.md](./phase-2-historique/README.md) — vagues + 8 tâches
- [phase-3-viralite/README.md](./phase-3-viralite/README.md) — vagues + 8 tâches

## Tableau de bord

État global (à mettre à jour à mesure que les tâches passent à `completed`) :

```
Phase 1  [░░░░░░░░] 0/8
Phase 2  [░░░░░░░░] 0/8
Phase 3  [░░░░░░░░] 0/8
```

## Hors-scope rappel (cf. spec § 8)

Sentinel-2 réel · Tor-whistleblower · API publique versionnée · embeds journalistes · ES/PT/JP · refonte backend.
