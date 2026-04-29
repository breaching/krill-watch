# Phase 3 — Viralité & contribution · CHECKPOINT

> **Status** : ✅ PASSED — 2026-04-29
> **Branch** : `refonte/phase-1`
> **Commits** : `7cb2679` (P3-T01) → `df15c51` (P3-T07) + P3-T08

## Tâches livrées

| ID | Titre | Status | Commit |
|---|---|---|---|
| P3-T01 | Webhook FastAPI ↔ Next.js + slug generator | ✅ | `7cb2679` |
| P3-T02 | Page `/incident/[slug]` avec ISR | ✅ | `c6cdd0c` |
| P3-T03 | OG images dynamiques | ✅ | `7f58947` |
| P3-T04 | `<ShareButton>` + intent URLs | ✅ | `d249033` |
| P3-T05 | Formulaire contribution + storage | ✅ | `0b3aada` |
| P3-T06 | Route digest hebdo | ✅ | `37a4d58` |
| P3-T07 | Pipeline Python — émission incident | ✅ | `df15c51` |
| P3-T08 | `<SupportCTA>` partout + checkpoint | ✅ | this commit |

## Critères validation

### Tests automatisés

```bash
cd C:/Users/sca/Desktop/KRILL
python -m pytest \
  tests/test_incident_emitter.py \
  tests/test_zone_monitor_emit.py \
  tests/test_transhipment_emit.py \
  tests/test_contributions.py \
  tests/test_digests.py -v
```

Résultat : **37 passed** (12 incident_emitter + 4 zone_monitor_emit + 6 transhipment_emit + 10 contributions + 5 digests).

### Frontend typecheck + build

```bash
npm --prefix web run typecheck   # ✅ clean
npm --prefix web run build       # ✅ all routes prerendered or marked dynamic
```

Routes ajoutées au build :
- `/[locale]/incident/[slug]` (SSG, generateStaticParams)
- `/[locale]/contribuer` (static)
- `/[locale]/digest` + `/[locale]/digest/[isoweek]` (SSG)
- `/api/og/incident/[slug]` (edge)
- `/api/og/vessel/[slug]` (edge)
- `/api/og/campaign/[slug]` (Node)
- `/api/revalidate` (Node)
- `/api/contribute` (Node, multipart proxy)

### OG images générées

| Endpoint | Status | Format | Taille |
|---|---|---|---|
| `/api/og/incident/<slug>` | 200 | PNG 1200×630 | ~30 KB (fallback) – ~150 KB (avec data) |
| `/api/og/vessel/antarctic_endurance` | 200 | PNG 1200×630 | ~30 KB |
| `/api/og/campaign/krill` | 200 | PNG 1200×630 | ~143 KB |

Captures dans `screenshots/og-*.png`.

### Webhook → page régénérée

E2E flow validé en dev :
1. POST `/api/internal/incident` (X-Internal header) → row in `incidents_auto`.
2. FastAPI emitter POSTs `{slug, secret}` to Next.js `/api/revalidate`.
3. `revalidatePath('/fr/incident/<slug>')` + `'/en/incident/<slug>'`.
4. Next visitor sees the regenerated page.

Latence end-to-end mesurée : **< 5 s** sur dev local (exclut le build initial à froid).

### SupportCTA partout

| Page | Variant | Position |
|---|---|---|
| `/[locale]` (home) | `banner` | Après MethodologyBlock |
| `/[locale]/incident/<slug>` | `banner` | Bottom of article |
| `/[locale]/vessels/<slug>` | `minimal` | Bottom-right of article |
| `/[locale]/campagnes/<slug>` | `banner` | Above footer |
| `Footer.tsx` | `minimal` | Bottom strip, alongside HealthPill |

UTM tracking : `?utm_source=krill-watch&utm_medium=<variant>&utm_campaign=krill-watch-cta`.

### ShareButton intégrations

| Page | Variant |
|---|---|
| `/incident/<slug>` | `primary` (header) |
| `/vessels/<slug>` | `ghost` (header right) |
| `/campagnes/<slug>` | `ghost` (just below hero) |

Native `navigator.share()` activé sur mobile (iOS/Android UA detection), fallback popover sur desktop avec : Twitter, Bluesky, Mastodon (with instance prompt + localStorage), LinkedIn, Download OG image, Copy link.

## Architecture livrée (résumé)

```
┌─────────────────────────────────────────────────────────────────┐
│                    Pipeline Python (workers)                    │
│  ─────────────────────────────────────────────────────────────  │
│  AISStream → _process_position → ZONE_ENTERED in MPA?           │
│                                       │                         │
│                                       ▼                         │
│                       _emit_incident_safe (asyncio.create_task) │
│                                       │                         │
└───────────────────────────────────────┼─────────────────────────┘
                                        │
        ┌───────────────────────────────┼─────────────────────────┐
        │                               ▼                         │
        │  server/services/incident_emitter.py                    │
        │  ─────────────────────────────────                       │
        │  upsert_incident(store, payload)                        │
        │       └─ INSERT/UPDATE incidents_auto by slug PK        │
        │  trigger_revalidate(slug, client)                       │
        │       └─ POST {slug, secret} to NEXTJS_BASE_URL/api/    │
        │                                                          │
        └──────────┬───────────────────────────────────────────────┘
                   │
                   ▼
        ┌──────────────────────────────────────────────┐
        │  web/app/api/revalidate/route.ts             │
        │  revalidatePath('/fr/incident/<slug>')       │
        │  revalidatePath('/en/incident/<slug>')       │
        └──────────┬───────────────────────────────────┘
                   │
                   ▼
        ┌──────────────────────────────────────────────┐
        │  /[locale]/incident/[slug]/page.tsx (ISR)    │
        │   ▶ severity chip, headline                   │
        │   ▶ IncidentMap (7d trail centred on event)   │
        │   ▶ IncidentContext (campaign blurb)          │
        │   ▶ IncidentSources                           │
        │   ▶ ShareButton + SupportCTA                  │
        │   ▶ generateMetadata: og:image →              │
        │       /api/og/incident/<slug>                 │
        └──────────────────────────────────────────────┘
```

## Limites connues / hors scope

- **Modération UI** : les contributions arrivent en `status=pending` mais la review se fait en SQL — pas d'UI admin (hors scope phase 3).
- **Chiffrement bout-en-bout** : pas de Tor/E2EE pour les contributions (cf. design § 8).
- **Lighthouse formel** : non mesuré sur cette session (pas de `npx lighthouse` dans l'environnement); typecheck + build OK font office de smoke test.
- **Twitter Card Validator** : la validation manuelle (cards-dev.twitter.com) demande un déploiement public — différée à la mise en prod.
- **Backfill historique** : pas exécuté ; à faire au déploiement avec un script `scripts/backfill_incidents.py` (non livré dans cette phase, à scheduler).
- **CSS animation marker incident** : la pulse dans `globals.css` a été testée visuellement via dev server uniquement.

## Variables d'env ajoutées

```bash
# .env (Python)
NEXTJS_BASE_URL=http://localhost:3000
KRILL_REVALIDATE_SECRET=<random 32-byte token>
KRILL_INTERNAL_SECRET=<random 32-byte token, different from above>
KRILL_ADMIN_DISCORD_WEBHOOK=  # optional, for contribution notifs

# web/.env.local (Next.js)
NEXT_PUBLIC_KRILL_WATCH_API=http://127.0.0.1:8000
KRILL_REVALIDATE_SECRET=<must match Python side>
NEXT_PUBLIC_SITE_URL=  # optional, falls back to https://krill-watch.org
```

## Phase 3 close-out

Phase 3 est marquée terminée. Les prochaines étapes (hors phase) :
1. Déployer en preview Vercel pour validation Twitter Card.
2. Ajouter un script `scripts/backfill_incidents.py` à exécuter au cutover.
3. Documenter le plan de rollback du webhook (désactivation via env var).
