# Tests manuels — krill-watch refonte

> Checklist exhaustive à passer avant push `origin/main` puis déploiement.
> **Setup** : API sur `127.0.0.1:8000`, Web sur `localhost:3000`. Les deux up et chargés (vérifié 2026-04-29).
> **Estimation totale** : 60-75 min en passe complète. Si tu manques de temps, fais au minimum les sections marquées 🔴 critical.

---

## 0. Préflight (2 min)

- [ ] `git log --oneline -3` → voir `f26cbe6`, `bc4b7c1`, `2350412`
- [ ] `git status` → working tree clean
- [ ] `curl -s http://127.0.0.1:8000/api/health` → `{"status":"ok",...}`
- [ ] `curl -s -o /dev/null -w '%{http_code}' http://localhost:3000/en` → `200`
- [ ] Ouvre Chrome (1440×900 par défaut), navigue à `http://localhost:3000/fr`

---

## 🔴 1. Quick smoke — chaque page rend (5 min)

Ouvre chacune dans un onglet, vérifie qu'il n'y a **pas de crash / pas de skeleton qui reste** :

- [ ] `/fr` — home FR avec hero hybride
- [ ] `/en` — home EN parité
- [ ] `/fr/live` — cockpit avec sidebar gauche + map + drawer fermé
- [ ] `/fr/vessels` — liste flotte
- [ ] `/fr/vessels/antarctic_endurance` — dossier navire avec block "Historique 30 jours"
- [ ] `/fr/campagnes` — index 4 cards
- [ ] `/fr/campagnes/krill` — hub Krill (hero + sections)
- [ ] `/fr/campagnes/whaling` — hub Whaling
- [ ] `/fr/campagnes/galapagos` — hub Galápagos
- [ ] `/fr/campagnes/west-africa` — hub West Africa
- [ ] `/fr/contribuer` — formulaire contribution
- [ ] `/fr/digest` — index des digests hebdo
- [ ] `/fr/about` — page explicative

Si une seule de ces pages échoue → STOP et repère le bug avant de continuer.

---

## 🔴 2. Lentille A — Activiste Sea Shepherd / CPWF (15 min)

**Persona primaire**. Tu arrives sur le site via un partage Twitter, tu veux comprendre ce qui se passe en zone protégée *maintenant*, partager une alerte, et soutenir CPWF.

### 2.1 Home `/fr`

- [ ] Hero affiche un **headline auto-généré** (pas un texte statique). Ex : "3 chalutiers industriels en zone protégée antarctique"
- [ ] Tag mono `● MAINTENANT · CCAMLR <zone>` cohérent avec la zone la plus chaude
- [ ] 3 stats sévérité visibles (`X CRITIQUES · Y SUSPECTES · Z SURVEILLÉES`) — chiffres > 0
- [ ] Click sur **"Voir la carte live →"** → navigue à `/fr/live`
- [ ] Click sur **"X CRITIQUES"** → `/fr/live?bucket=at-risk` (URL filtrée)
- [ ] Click sur la **mini-map preview** (à droite du hero) → navigue à `/fr/live`
- [ ] **LiveAlertsStrip** plus bas montre les 3 alertes les plus chaudes, avec drapeaux SVG
- [ ] **MissionStrip** : 4 cards cliquables vers `/fr/campagnes/<slug>`

### 2.2 Cockpit `/fr/live` (desktop)

- [ ] Map MapLibre charge (DARK CARTO par défaut)
- [ ] Top-right : zoom +/- + toggle DARK/SATELLITE (icône)
- [ ] Sidebar gauche : Sévérité legend (6 lignes) + Couches checkboxes + SearchBar + chips (Tous/À risque/Live/En MPA) + liste fleet
- [ ] Toggle **DARK → SATELLITE** : tiles ESRI World Imagery chargent (continent visible)
- [ ] Reload page → toggle persiste (localStorage)
- [ ] Click un navire dans la sidebar → drawer s'ouvre à droite (420px), URL devient `?v=<slug>`
- [ ] Drawer header : drapeau SVG + nom + sévérité badge + close
- [ ] Drawer onglets : **Identité / Activité / Alertes / Incidents / Fermetures / Journal** (6 onglets, switchables)
- [ ] Click backdrop ou ESC → drawer ferme + URL nettoyée (`?v=` disparaît)
- [ ] SearchBar : tape "antarctic" → liste filtrée (4-5 navires)
- [ ] Chip "À risque" → liste réduite, URL `?bucket=at-risk`
- [ ] Reload après filtre → état restauré depuis URL
- [ ] Toggle "TRACES 24 H" → traces apparaissent sur map (si data dispo)

### 2.3 Bouton partage

- [ ] Sur `/fr/incident/<slug>` (cherche un incident existant via `/api/incidents`) → bouton **Partager** dans le header
- [ ] Click → menu avec icônes Twitter/Bluesky/Mastodon/LinkedIn/Copy/Download
- [ ] Click "Copy link" → URL copiée + toast confirmation
- [ ] Click "Twitter" → ouvre `twitter.com/intent/tweet?text=...&url=...` dans nouvel onglet
- [ ] Click "Bluesky" → ouvre `bsky.app/intent/compose?...`
- [ ] Click "Mastodon" → prompt instance (ex: `mastodon.social`), persiste en localStorage
- [ ] Click "Download image" → fichier `<slug>.png` téléchargé (1200×630)

### 2.4 SupportCTA

- [ ] Sur la home (en bas, après méthode) → banner "Soutenir CPWF" cliquable → `paulwatsonfoundation.org/donate?utm_source=krill-watch&utm_medium=banner`
- [ ] Sur `/fr/campagnes/krill` (au-dessus du footer) → idem
- [ ] Sur `/fr/incident/<slug>` (en bas) → idem
- [ ] Sur `/fr/vessels/<slug>` (en bas, minimal) → lien texte "Soutenir CPWF →"
- [ ] Footer global : mention "Soutenir CPWF" en lien minimal

---

## 🔴 3. Lentille B — Random sans contexte (10 min)

**Persona secondaire**. Tu débarques via une recherche Google "krill antarctique pêche industrielle", tu veux comprendre en 2 minutes.

- [ ] Sur `/fr` : en 30 secondes, est-ce que tu comprends **qui** suit **quoi** et **pourquoi** ?
- [ ] Hero : phrase choc compréhensible sans jargon
- [ ] Click "Comprendre la méthode ↓" → scroll vers section méthode (3 étapes)
- [ ] Section méthode : Collecter / Détecter / Publier — claire ?
- [ ] Click sur acronyme dotted-underline (ex: "MPA", "AIS", "OSINT") → popover avec définition
- [ ] **Mobile** : tap sur un acronyme ouvre la popover, tap extérieur ferme
- [ ] Footer : liens "À propos", "Code source GitHub", "Sources" (CCAMLR, GFW, AISStream, Equasis)
- [ ] `/fr/about` : page complète "Le projet en détail" — narratif accessible
- [ ] `/fr/campagnes` : 4 cards lisibles, chaque mission = un objet d'enquête séparé
- [ ] `/fr/campagnes/krill` : section "Pourquoi krill-watch suit cette campagne" comprehensible
- [ ] Sources externes (CCAMLR.org, ASOC.org, etc.) : ouvrent dans nouvel onglet

---

## 🔴 4. Lentille C — Journaliste investigateur (10 min)

**Persona secondaire**. Tu écris un papier sur Aker BioMarine. Tu veux des sources solides et des permaliens citables.

### 4.1 Dossier navire (page de référence)

- [ ] `/fr/vessels/antarctic_endurance` : dossier complet, header avec sévérité + flag SVG
- [ ] Block "Historique 30 jours" rendu : map satellite ESRI + trail coloré (vert→orange→rouge)
- [ ] **Drag scrubber** au milieu (J-15) : trail visible jusqu'à ce point seulement
- [ ] **Drag scrubber** au début (J-30) : trail vide ou minimal
- [ ] Click bouton ▶ Play : trail s'anime
- [ ] Switch range "7j" → trail reframe sur 7 jours
- [ ] Markers events visibles sur la timeline (ZONE_ENTERED en rouge, AIS_GAP en orange)
- [ ] Click marker → scrubber jump à ce timestamp
- [ ] Section identité : Operator, IMO, MMSI, Built, Length, Type, Beneficial owner
- [ ] Section "Documented incidents" avec sources externes liées (mongabay, ccamlr, etc.)
- [ ] Bouton **Partager** → URL copiable stable `https://krill-watch.org/fr/vessels/antarctic_endurance`
- [ ] **A11y** : ←/→ clavier sur scrubber → recule/avance 1 min, Shift+←/→ → 10 min, Home/End → bornes, Space → play/pause

### 4.2 Page incident (preuve horodatée)

- [ ] `/api/incidents` retourne au moins 1 incident — note son slug
- [ ] `/fr/incident/<slug>` : page complète
- [ ] Headline auto-générée (`<vessel> entered <zone>`)
- [ ] Tag sévérité + timestamp UTC
- [ ] Map zoomée sur position de l'incident (trail 7j ± détection)
- [ ] Section "Sources" : 3-5 liens externes (AIS via AISStream, CCAMLR boundary, etc.)
- [ ] Click "Voir le navire" → `/fr/vessels/<slug>`
- [ ] Click "Voir la campagne" → `/fr/campagnes/<slug>` (selon flag du navire)
- [ ] **View page source** : meta `og:image` pointe vers `/api/og/incident/<slug>`
- [ ] **`curl -I` sur cet OG endpoint** → 200, content-type `image/png`
- [ ] **Coller l'URL incident dans https://opengraph.dev/** ou Twitter Card Validator (preview manquant car servi en localhost)

### 4.3 OG images (preuves visuelles partageables)

- [ ] `curl -o /tmp/og-incident.png http://localhost:3000/api/og/incident/<slug>` puis ouvrir → PNG 1200×630 lisible
- [ ] `curl -o /tmp/og-vessel.png http://localhost:3000/api/og/vessel/antarctic_endurance` → idem
- [ ] `curl -o /tmp/og-campaign.png http://localhost:3000/api/og/campaign/krill` → idem
- [ ] Visuellement : drapeau, nom, sévérité, krill-watch.org en footer

---

## 🟡 5. Lentille D — Lanceur d'alerte (5 min)

### 5.1 Formulaire contribution

- [ ] `/fr/contribuer` : formulaire affiche
- [ ] Sélectionner type : 🚢 "Observation directe d'un navire" → champs adaptés (IMO, position, photo)
- [ ] Sélectionner type : 🔄 "Transbordement suspect" → 2 navires + position
- [ ] Submit sans description → erreur validation "min 50 caractères"
- [ ] Remplir : type=observation, vessel name="Test Vessel", description=51 chars random, **NE PAS** cocher la case → submit échoue avec erreur claire
- [ ] Cocher la case + submit → page success "Merci. Signalement reçu (#<id>)"
- [ ] Vérifier en SQL : `python -c "import duckdb; print(duckdb.connect('data/krill_watch.duckdb').execute('SELECT id, category, vessel_name, status FROM contributions ORDER BY submitted_at DESC LIMIT 1').fetchone())"`
- [ ] Discord webhook (si `KRILL_ADMIN_DISCORD_WEBHOOK` configuré dans `.env`) : message reçu, **sans email** dans le payload

### 5.2 Photo upload

- [ ] Refaire le test avec une photo (jpg < 5MB)
- [ ] Vérifier `data/contributions/<uuid>/<filename>` existe sur disk
- [ ] Refaire avec un fichier > 5MB → erreur côté client avant submit
- [ ] Refaire avec un .pdf → erreur "format non supporté"

---

## 🟡 6. Mobile (DevTools Chrome 360×800 — 10 min)

Ouvre DevTools (F12) → Toggle device toolbar (Ctrl+Shift+M) → Sélectionne "iPhone SE" (375×667) ou custom 360×800.

- [ ] `/fr` : hero tient sur l'écran, mini-map cachée (responsive), 2 CTA empilés
- [ ] `/fr/live` : layout mobile dédié (PAS le desktop shrunk)
  - [ ] Top bar 60px (logo + counter + bouton ⚙)
  - [ ] Map plein écran
  - [ ] FAB bottom-right (🛰 / 🗺) — click switche les tiles
  - [ ] BottomSheet en bas snappée à 10vh (drag handle visible)
  - [ ] Drag sheet vers le haut → 50vh puis 90vh (3 snap points)
  - [ ] Click un navire dans la sheet → drawer plein écran avec ← retour
  - [ ] Click ← → retour à la sheet
- [ ] `/fr/vessels/antarctic_endurance` : scrubber tactile, drag fonctionne
- [ ] `/fr/campagnes/krill` : hero plein largeur, sections empilées, sources lisibles
- [ ] `/fr/contribuer` : formulaire utilisable au pouce (champs grands, submit visible)
- [ ] Acronyme tap (ex: "FOC") → popover ouverte, tap extérieur ferme

---

## 🟡 7. Edge cases & 404 (5 min)

- [ ] `/fr/vessels/ghost-vessel-12345` → 404 propre (pas de crash)
- [ ] `/fr/campagnes/inexistant` → 404 propre
- [ ] `/fr/incident/2099-W01-fake` → 404 propre
- [ ] `/fr/digest/2099-W01` → 404 propre
- [ ] `/api/og/incident/<slug-invalide>` → 404 ou fallback PNG
- [ ] `/zh/something` (locale invalide) → 404 ou redirect /fr ou /en
- [ ] Tuer l'API : `taskkill //F //PID 25156` (ou autre PID)
  - [ ] Reload `/fr` → page rend toujours, hero affiche fallback "VEILLE CONTINUE" ou similar
  - [ ] `/fr/live` : map rend, mais sidebar/drawer en état dégradé sans crash
  - [ ] Relancer `npm run dev:api` → tout se reconnecte

---

## 🟢 8. Webhook → revalidate end-to-end (5 min)

⚠ Test critique pour la phase 3 viralité. Vérifie que le pipeline auto-publie bien.

```bash
# 1. Récupère les secrets depuis .env
source .env

# 2. POST un incident synthétique (simule zone_monitor)
SLUG="2026-04-29-test-vessel-zone-entered-test-zone"
curl -X POST http://127.0.0.1:8000/api/internal/incident \
  -H "X-Internal: $KRILL_INTERNAL_SECRET" \
  -H "Content-Type: application/json" \
  -d '{
    "vessel_slug": "test-vessel",
    "vessel_name": "Test Vessel",
    "vessel_flag": "NO",
    "event_type": "ZONE_ENTERED",
    "zone_code": "TEST-ZONE",
    "severity": "CRITICAL",
    "score": 0.83,
    "position_lat": -53.96,
    "position_lon": -36.72,
    "detected_at": "2026-04-29T14:00:00Z",
    "sources": [{"url":"https://test","title":"Test source"}]
  }'

# 3. Attends 5 secondes
sleep 5

# 4. Vérifie que la page existe
curl -I http://localhost:3000/fr/incident/$SLUG
# Attendu : HTTP 200

# 5. Vérifie l'OG
curl -I http://localhost:3000/api/og/incident/$SLUG
# Attendu : HTTP 200, Content-Type: image/png
```

- [ ] L'incident apparaît dans `/api/incidents`
- [ ] `/fr/incident/<slug>` retourne 200 en < 5 secondes après le POST
- [ ] OG image retourne 200 + image valide
- [ ] Re-POST le même payload → idempotent (1 seul row dans DuckDB)

---

## 🟢 9. Performance (10 min)

```bash
# Lighthouse mobile sur les 5 pages clés
npx lighthouse http://localhost:3000/en --form-factor=mobile \
  --only-categories=performance,accessibility \
  --output=html --output-path=docs/superpowers/specs/2026-04-28-krill-refonte/phase-1-fondation/lighthouse-home-mobile.html

npx lighthouse http://localhost:3000/en/live --form-factor=mobile \
  --only-categories=performance,accessibility \
  --output=html --output-path=docs/superpowers/specs/2026-04-28-krill-refonte/phase-1-fondation/lighthouse-live-mobile.html

npx lighthouse http://localhost:3000/en/vessels/antarctic_endurance --form-factor=mobile \
  --only-categories=performance,accessibility \
  --output=html --output-path=docs/superpowers/specs/2026-04-28-krill-refonte/phase-2-historique/lighthouse-vessel-detail-mobile.html

npx lighthouse http://localhost:3000/en/campagnes/krill --form-factor=mobile \
  --only-categories=performance,accessibility \
  --output=html --output-path=docs/superpowers/specs/2026-04-28-krill-refonte/phase-2-historique/lighthouse-campaign-mobile.html

npx lighthouse http://localhost:3000/en/incident/<un-slug-réel> --form-factor=mobile \
  --only-categories=performance,accessibility \
  --output=html --output-path=docs/superpowers/specs/2026-04-28-krill-refonte/phase-3-viralite/lighthouse-incident-mobile.html
```

Seuils acceptables (selon checkpoints) :
- Home : perf ≥ 80, a11y ≥ 90
- Live : perf ≥ 70 (map lourde), a11y ≥ 90
- Vessel detail : perf ≥ 75 (trail + scrubber), a11y ≥ 90
- Campaign : perf ≥ 80, a11y ≥ 90
- Incident : perf ≥ 75, a11y ≥ 90

- [ ] Score ≥ seuil sur les 5 pages
- [ ] Si en-dessous → noter dans `docs/superpowers/specs/2026-04-28-krill-refonte/POST-MERGE-FINDINGS.md` (à créer)

---

## 🟢 10. Parité bilingue FR ↔ EN (5 min)

Pour chacune des pages clés, alterne FR/EN via le toggle nav ou en remplaçant `/fr/` par `/en/` :

- [ ] `/fr` ↔ `/en` : hero parité, stats parité
- [ ] `/fr/live` ↔ `/en/live` : labels sidebar (Severity/Layers/All/At-risk), tabs drawer
- [ ] `/fr/vessels/antarctic_endurance` ↔ `/en/vessels/antarctic_endurance` : sections, scrubber labels (24h/7d/30d/90d)
- [ ] `/fr/campagnes/krill` ↔ `/en/campagnes/krill` : contenu rédactionnel séparé (pas une traduction littérale, c'est intentionnel)
- [ ] `/fr/contribuer` ↔ `/en/contribuer` : formulaire labels + erreurs

---

## 11. Tests qui demandent un déploiement public (à différer)

Ces tests ne peuvent **pas** être faits en localhost — coche-les après push Vercel preview :

- [ ] Twitter Card Validator (https://cards-dev.twitter.com/validator) sur 3 URLs : 1 incident, 1 vessel, 1 campagne
- [ ] LinkedIn Post Inspector (https://www.linkedin.com/post-inspector/)
- [ ] Bluesky preview : poster un lien dans un post draft, voir le card preview
- [ ] OpenGraph.dev pour validation OG complète
- [ ] Lighthouse CI sur preview prod (vs localhost dev — différents scores)
- [ ] WAVE (https://wave.webaim.org/) accessibility audit
- [ ] Real-user mobile : vrai iPhone / Android avec navigator.share natif

---

## 12. Hors scope MVP — à valider à part

- [ ] OSINT human review des 4 MD éditoriaux campagnes (`web/data/campaigns/*.{fr,en}.md`) — étiquetés "draft"
- [ ] Backfill historique : exécuter `scripts/backfill_incidents.py` (à écrire) au cutover prod
- [ ] Modération UI des contributions : pour l'instant SQL-only (changer status pending → published manuellement)
- [ ] Newsletter : intégrer ou laisser un lien externe
- [ ] Sentinel-2 imagerie : phase ultérieure (cf. design § 8)

---

## Verdict final

Sections **🔴 critical** doivent toutes être ✅ avant push origin/main.
Sections **🟡 important** : tolérance 1-2 findings mineurs si documentés.
Sections **🟢 nice-to-have** : couvrir avant déploiement preview Vercel.

Si un bug bloquant est trouvé : reporter dans `POST-MERGE-FINDINGS.md`, ouvrir une branche `fix/post-merge-<id>`, fix, merge, **re-courir cette checklist** sur les sections impactées.
