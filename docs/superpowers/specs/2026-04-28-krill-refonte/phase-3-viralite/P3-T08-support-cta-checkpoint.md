---
id: P3-T08
phase: 3
wave: 3
title: <SupportCTA> partout + i18n agrégé + checkpoint phase 3
status: completed
owner: alpha
depends_on: [P3-T02, P3-T03, P3-T04, P3-T05, P3-T06, P3-T07]
parallelizable_with: []
files_owned:
  - web/components/SupportCTA.tsx
  - web/i18n/locales/fr.json
  - web/i18n/locales/en.json
  - web/app/[locale]/page.tsx                          # ajout SupportCTA
  - web/app/[locale]/vessels/[slug]/page.tsx           # ajout ShareButton + SupportCTA
  - web/app/[locale]/campagnes/[slug]/page.tsx         # ajout ShareButton + SupportCTA
  - README.md                                           # mise à jour features livrées
files_read:
  - web/i18n/pending/*.json
  - web/components/share/ShareButton.tsx
estimated_hours: 8
---

# P3-T08 · `<SupportCTA>` partout + i18n agrégé + checkpoint phase 3

## Contexte

Vague terminale phase 3 :
1. Implémenter `<SupportCTA>` (bouton CPWF cohérent).
2. Intégrer `<ShareButton>` (P3-T04) sur les pages `/vessels/[slug]` et `/campagnes/[slug]` (qui n'avaient pas la place dans P2).
3. Agréger les `web/i18n/pending/P3-T*.json`.
4. Checkpoint qualité phase 3.
5. Mettre à jour le README global avec les features livrées.

## Deliverable

- Bouton "Soutenir CPWF" cohérent visuellement sur la home, dans le footer, sur les pages incident, vessel, campaign.
- Boutons partage opérationnels sur incident + vessel + campaign.
- README à jour avec les nouvelles routes/features.
- Checkpoint Lighthouse + smoke test passe.

## Spec détaillée

### `web/components/SupportCTA.tsx`

```tsx
type Props = {
  variant?: 'inline' | 'banner' | 'minimal';
  locale: 'fr' | 'en';
  className?: string;
};
```

- `inline` : bouton primary `<Button>` "Soutenir CPWF →" / "Support CPWF →" qui link vers `https://paulwatsonfoundation.org/donate?utm_source=krill-watch&utm_medium=<variant>`.
- `banner` : carte plus large avec contexte court ("Cette enquête est conduite par la Captain Paul Watson Foundation. Soutenez ses opérations en mer.") + bouton.
- `minimal` : juste un lien texte muted "Soutenir CPWF →".

### Intégrations

- `web/app/[locale]/page.tsx` : ajout `<SupportCTA variant="banner" />` après le block "Méthode et limites".
- `web/app/[locale]/vessels/[slug]/page.tsx` : `<ShareButton context={{type:'vessel', ...}} />` dans le header + `<SupportCTA variant="minimal" />` dans le footer du dossier.
- `web/app/[locale]/campagnes/[slug]/page.tsx` : `<ShareButton context={{type:'campaign', ...}} />` dans le hero + `<SupportCTA variant="banner" />` au-dessus du footer.
- `web/components/Footer.tsx` (ajouté à `files_read` car déjà pris par P2-T08) : ajouter une mention "Soutenir CPWF" en lien minimal — coordonné avec P2-T08, peut nécessiter un commit conjoint si conflit.

### Agrégation i18n

Lire et merger `web/i18n/pending/P3-T*.json` dans `fr.json` / `en.json`. Supprimer pending. Conflits → résoudre.

### Checkpoint phase 3

```bash
cd C:/Users/sca/Desktop/KRILL

# 1. Typecheck + build
npm --prefix web run typecheck
npm --prefix web run build

# 2. Tests Python
pytest tests/test_incident_emitter.py tests/test_zone_monitor_emit.py tests/test_transhipment_emit.py tests/test_contributions.py -v

# 3. E2E webhook → incident → page
curl -X POST http://127.0.0.1:8000/api/internal/incident -H "X-Internal: $KRILL_INTERNAL_SECRET" -d '{...}' # avec un payload synthétique
sleep 6  # attendre revalidate
curl -I http://localhost:3000/en/incident/<slug>  # doit retourner 200

# 4. OG image
curl -I http://localhost:3000/api/og/incident/<slug>     # 200, content-type image/png
curl -I http://localhost:3000/api/og/vessel/antarctic-endurance
curl -I http://localhost:3000/api/og/campaign/krill

# 5. Twitter Card Validator (manuel)
# Coller chaque URL dans https://cards-dev.twitter.com/validator

# 6. Lighthouse pages clés phase 3
npx lighthouse http://localhost:3000/en/incident/<slug> --form-factor=mobile --output=html --output-path=docs/superpowers/specs/2026-04-28-krill-refonte/phase-3-viralite/lighthouse-incident-mobile.html
npx lighthouse http://localhost:3000/en/contribuer --form-factor=mobile --output=html --output-path=docs/superpowers/specs/2026-04-28-krill-refonte/phase-3-viralite/lighthouse-contribute-mobile.html
npx lighthouse http://localhost:3000/en/digest/2026-W17 --form-factor=mobile --output=html --output-path=docs/superpowers/specs/2026-04-28-krill-refonte/phase-3-viralite/lighthouse-digest-mobile.html
```

Critères validation :
- [ ] OG images générées valides (200 + image/png).
- [ ] Twitter Card preview correct sur les 3 types.
- [ ] Webhook → page régénérée < 5s.
- [ ] Lighthouse perf ≥ 75, a11y ≥ 90.
- [ ] Tous pending i18n mergés.
- [ ] Soumission contribution avec photo fonctionne.
- [ ] CHECKPOINT.md créé.

### Mise à jour README

Ajouter une section "Features" avec :
- Live cockpit + mobile
- Historique satellite (trail + scrubber)
- 4 hubs de campagne bilingues
- Pages incident auto-générées
- OG images dynamiques
- Formulaire contribution
- Digest hebdo en route Next.js

Retirer toute référence à `frontend/` (déjà fait en P1-T08 normalement, mais re-vérifier).

## Verification

(voir Checkpoint ci-dessus)

## Cross-task notes

- Si l'intégration sur `/vessels/[slug]/page.tsx` entre en conflit avec P2-T04 owned, ouvrir un commit explicite "P3-T08: integrate ShareButton on vessel page" sur le fichier (qui a été release par P2-T04 fin phase 2).
- Si une feature ne passe pas le critère qualité, créer une sous-tâche P3-T09 fix avant de marker P3-T08 completed. Ne PAS bypass le checkpoint.
