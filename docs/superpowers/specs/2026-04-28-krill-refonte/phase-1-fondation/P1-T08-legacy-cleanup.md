---
id: P1-T08
phase: 1
wave: 3
title: Suppression legacy frontend/ + intégration mobile + checkpoint phase 1
status: in_progress
owner: alpha
depends_on: [P1-T05, P1-T07]
parallelizable_with: []
files_owned:
  - web/app/[locale]/live/LivePageClient.tsx     # intégration mobile switch
  - server/app.py                                  # supprimer mount StaticFiles frontend/
  - frontend/                                      # suppression complète du dossier
  - README.md                                      # mise à jour des sections frontend
  - .env.example                                   # nettoyage si vars liées au legacy
files_read:
  - web/components/live/LiveMobileLayout.tsx
  - templates/
  - npm scripts
estimated_hours: 4
---

# P1-T08 · Suppression legacy frontend/ + intégration mobile + checkpoint phase 1

## Contexte

Vague 3 finale : on intègre le switch mobile/desktop dans `LivePageClient.tsx`, on supprime tout le code legacy `frontend/`, on met à jour la config FastAPI pour ne plus servir les fichiers statiques, et on exécute le **checkpoint** de fin de phase (build prod, typecheck, Lighthouse smoke).

## Deliverable

- `LivePageClient.tsx` switche correctement entre desktop et mobile selon le breakpoint.
- Le dossier `frontend/` n'existe plus.
- FastAPI ne mount plus `/` sur `frontend/`. La racine `127.0.0.1:8000/` retourne soit un 404, soit redirige vers `localhost:3000` en dev.
- Build production passe sans erreur.
- Lighthouse ≥ 90 a11y et ≥ 80 perf sur `/`, `/live`, `/vessels`.

## Spec détaillée

### Étape 1 — intégration mobile switch (5 min)

Editer `web/app/[locale]/live/LivePageClient.tsx` :

```tsx
import { LiveLayoutSwitch } from '@/components/live/LiveLayoutSwitch';
// ...
return (
  <LiveLayoutSwitch
    desktopLayout={<DesktopLayout {...props} />}
    mobileLayout={<LiveMobileLayout {...props} />}
  />
);
```

Vérifier que le composant `<LiveLayoutSwitch>` est bien fourni par P1-T07 (sinon : blocker T07).

### Étape 2 — suppression legacy (15 min)

```bash
git rm -r frontend/
```

Recherche d'usages restants :
```bash
rg "frontend/" --hidden -g '!node_modules' -g '!.next' -g '!docs/superpowers'
rg "frontend\\" -g '!node_modules' -g '!.next' -g '!docs/superpowers'
```

Mettre à jour :
- `README.md` : retirer la section "Static frontend (legacy)".
- `package.json` (root) : retirer le script `dev:web-only` s'il n'est plus pertinent.
- `.env.example` : retirer les vars exclusivement liées au legacy.
- `.gitignore` : retirer les patterns `frontend/.cache/` etc.

### Étape 3 — config FastAPI (15 min)

`server/app.py` :
- Retirer `app.mount("/", StaticFiles(directory="frontend", html=True))` (ou équivalent).
- Si on veut garder un endpoint racine pour les redirects, ajouter :
  ```python
  @app.get("/", include_in_schema=False)
  async def root_redirect():
      return RedirectResponse(url=settings.WEB_BASE_URL or "/docs", status_code=302)
  ```
- Vérifier que tous les endpoints `/api/*` continuent à fonctionner.

### Étape 4 — checkpoint phase 1 (1h)

```bash
cd C:/Users/sca/Desktop/KRILL

# 1. Typecheck
npm --prefix web run typecheck

# 2. Build prod
npm --prefix web run build

# 3. Lancer en prod
npm --prefix web run start &

# 4. Lighthouse (mobile + desktop)
npx lighthouse http://localhost:3000/en --form-factor=mobile --output=html --output-path=docs/superpowers/specs/2026-04-28-krill-refonte/phase-1-fondation/lighthouse-home-mobile.html
npx lighthouse http://localhost:3000/en/live --form-factor=mobile --output=html --output-path=docs/superpowers/specs/2026-04-28-krill-refonte/phase-1-fondation/lighthouse-live-mobile.html
npx lighthouse http://localhost:3000/en/vessels --form-factor=mobile --output=html --output-path=docs/superpowers/specs/2026-04-28-krill-refonte/phase-1-fondation/lighthouse-vessels-mobile.html

# 5. SSE smoke
curl -N http://127.0.0.1:8000/api/stream | head -c 1000
# attendu : reçoit des events JSON

# 6. Vérification fonctionnelle manuelle
# - charger /en/live, attendre 30s, vérifier que les positions changent (SSE)
# - sélectionner un navire, vérifier que tous les onglets affichent du contenu
# - mobile emulation : vérifier la BottomSheet, le FAB satellite, le drawer
```

Si Lighthouse < 80 perf ou < 90 a11y : ouvrir des sous-tâches de fix avant de marquer T08 completed. Documenter les scores obtenus dans `docs/superpowers/specs/2026-04-28-krill-refonte/phase-1-fondation/CHECKPOINT.md`.

## Verification

Critères pour status: completed :
- [ ] `frontend/` n'existe plus (`git ls-files frontend` retourne vide).
- [ ] FastAPI démarre sans erreur sans le mount static.
- [ ] `npm --prefix web run build` passe.
- [ ] `npm --prefix web run typecheck` passe.
- [ ] `/en/live` est fonctionnel desktop + mobile.
- [ ] Tous les fichiers `web/i18n/pending/*.json` sont supprimés (mergés par P1-T06).
- [ ] CHECKPOINT.md créé avec scores Lighthouse.

## Cross-task notes

- Si le checkpoint Lighthouse échoue, ne PAS bypass — créer P1-T09 (fix perf) ou réouvrir une des tâches précédentes.
- Garder `templates/` (Jinja2 weekly report HTML) — c'est utilisé par le pipeline transhipment-review hors web/.
