# Phase 3 · Viralité & contribution

> **Objectif** : pages incident auto-générées par le pipeline + OG images dynamiques + boutons partage natifs + formulaire contribution public + digest hebdo en route Next.js.
> **Durée estimée** : 12 jours · 8 tâches · 4 vagues d'exécution
> **Bloqué par** : phase 2 100% completed
> **Phase terminale**

## Critère de succès

Quand `Antarctic Endurance` entre dans 48.1, en moins de 5 minutes une page `/incident/2026-04-28-antarctic-endurance-zone-entered-48-1` existe avec OG image, partageable sur Twitter avec preview parfait. Un random peut soumettre un signalement avec photo via formulaire `/contribuer`. Le digest hebdo est accessible via `/digest/2026-W17` en plus du HTML statique existant. Bouton `<SupportCTA>` cohérent partout.

## Vagues d'exécution

```
┌─ Wave 0 (1 instance, séquentiel)
│   P3-T01 · Webhook FastAPI → Next.js revalidate + slug generator
│
├─ Wave 1 (3 instances en parallèle)
│   P3-T02 · Page /incident/[slug] avec ISR
│   P3-T03 · OG images dynamiques (vercel/og endpoints)
│   P3-T04 · <ShareButton> composant + URLs intent
│
├─ Wave 2 (3 instances en parallèle)
│   P3-T05 · Formulaire contribution + storage
│   P3-T06 · Route digest hebdo
│   P3-T07 · Pipeline Python — émission événement incident
│
├─ Wave 3 (1 instance, séquentiel)
│   P3-T08 · <SupportCTA> intégration partout + checkpoint phase 3
```

## Tâches

| ID | Titre | Wave | Effort | Bloque | Bloqué par |
|---|---|---|---|---|---|
| [P3-T01](./P3-T01-revalidate-webhook.md) | Webhook FastAPI ↔ Next.js + slug generator | 0 | 6h | T02-T07 | — |
| [P3-T02](./P3-T02-incident-page.md) | Page `/incident/[slug]` avec ISR | 1 | 10h | T08 | T01 |
| [P3-T03](./P3-T03-og-images-dynamic.md) | OG images dynamiques edge endpoints | 1 | 10h | T08 | T01 |
| [P3-T04](./P3-T04-share-button.md) | `<ShareButton>` composant | 1 | 6h | T08 | — |
| [P3-T05](./P3-T05-contribution-form.md) | Formulaire contribution + storage | 2 | 12h | T08 | T01 |
| [P3-T06](./P3-T06-digest-route.md) | Route digest hebdo | 2 | 4h | T08 | — |
| [P3-T07](./P3-T07-pipeline-incident-emit.md) | Pipeline Python émission incident | 2 | 6h | T08 | T01 |
| [P3-T08](./P3-T08-support-cta-checkpoint.md) | `<SupportCTA>` partout + checkpoint | 3 | 8h | — | T02, T03, T04, T05, T06, T07 |

**Total** : 62 heures · ~12 jours-homme · ~6 jours calendaires si 3 instances bien orchestrées.

## Tableau de bord

```
P3-T01 [x] done — 7cb2679
P3-T02 [x] done — c6cdd0c
P3-T03 [x] done — 7f58947
P3-T04 [x] done — d249033
P3-T05 [x] done — 0b3aada
P3-T06 [x] done — 37a4d58
P3-T07 [x] done — df15c51
P3-T08 [x] done — checkpoint passed 2026-04-29
```
