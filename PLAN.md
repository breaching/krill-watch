# krill-watch — Plan de construction

> Maritime OSINT dashboard pour la campagne CPWF Krill Wars.
> Suivi de la flotte de pêche au krill antarctique en temps quasi-réel via sources publiques.

**Stack finale** : Python 3.11+ • httpx async • DuckDB • MapLibre GL JS (export GeoJSON) • Jinja2 • WeasyPrint • AISStream.io (WebSocket live) + Global Fishing Watch API (historique) • CCAMLR shapefiles officiels.

---

## Phases

### Phase 0 — Setup projet ✅
- [x] Arborescence de dossiers
- [x] PLAN.md (ce fichier)
- [x] `requirements.txt` (versions pinnées)
- [x] `.env.example` (clés documentées)
- [x] `.gitignore`
- [x] `README.md` (intro + setup + sections "How this helps" / "On-vessel")
- [x] `LICENSE` (GPL-3)

### Phase 1 — Base de données navires ✅
- [x] `config/krill_fleet.json` — 12 navires (3 NOR Aker, 5 CHN, 2 KOR placeholders, 1 CHL placeholder, Bandero CPWF)
- [x] `config/ccamlr_areas.geojson` — Subareas 48.1/48.2/48.3 + MPA-SOISS + buffer manchots (envelopes simplifiées, à remplacer par shapefiles officiels)
- [x] `src/vessel_db.py` — loader + Pydantic v2 (validation IMO 7 digits / MMSI 9 digits)

### Phase 2 — Client Global Fishing Watch ✅
- [x] `src/gfw_client.py` — async httpx, cache JSON, fallback cache-only sans clé
  - [x] `search_vessel(imo|mmsi)`
  - [x] `get_ais_gaps`, `get_fishing_events`, `get_encounters`, `get_loitering`
  - [x] Retry exponentiel via tenacity (4 tentatives, backoff)
  - [x] Cache TTL configurable (défaut 6h)
- [x] Mode dégradé si pas de clé : cache existant + warning

### Phase 3 — AIS Gap Monitor + Live tracking ✅
- [x] `src/ais_monitor.py` — classification SUSPICIOUS / CRITICAL / NORMAL via Shapely + bbox Southern Ocean
- [x] `src/aisstream_client.py` — WebSocket AISStream.io → DuckDB (table `ais_positions` indexée par mmsi+ts), reconnexion automatique avec backoff

### Phase 4 — OSINT Profiler ✅
- [x] `src/osint_profiler.py` — agrège identité + GFW activity + alertes; écrit `data/profiles/{slug}.json`
  - [x] Indicateurs auto : `ais_gap_in_protected_zone`, `repeated_ais_shutdowns`, `at_sea_encounters_detected`, `frequent_loitering`

### Phase 5 — Map Builder (MapLibre) ✅
- [x] `src/map_builder.py` — `output/dashboard.html` standalone (CDN MapLibre, style CartoDB dark-matter)
  - [x] Layers togglables CRITICAL / SUSPICIOUS / NORMAL / CPWF
  - [x] Polygones CCAMLR (zones colorées par catégorie : MPA rouge, buffer orange, fishery bleu)
  - [x] Popups cliquables → liens vers reports
  - [x] Légende avec compteurs + timestamp "Last updated"
- [x] Export `output/krill_fleet.geojson` (QGIS-ready)

### Phase 6 — Report Generator ✅
- [x] `src/report_generator.py` — Jinja2 print-quality (4 sections + narrative auto-générée + footer sources/legal)
- [x] PDF optionnel via WeasyPrint (flag `--pdf`)

### Phase 7 — Main CLI + Watch mode ✅
- [x] `main.py` avec 5 modes : `full`, `map`, `report --vessel`, `alerts`, `watch --interval`
- [x] Output Rich (tables d'alertes colorées, summary final)
- [x] `src/notifier.py` — webhooks Discord + Slack pour alertes CRITICAL

### Phase 8 — Polish ✅
- [x] Docstrings + type hints sur tous les modules
- [x] Tests pytest gap detection (`tests/test_ais_monitor.py` — 5 cas : NORMAL / SUSPICIOUS / CRITICAL / tri / events malformés)
- [x] Compile-check Python : ALL OK
- [x] Screenshots dashboard (`screenshots/`, `output/dashboard.html`, OG cards générées)
- [x] CI GitHub Actions : lint + tests + web build (`.github/workflows/ci.yml`)
- [x] Suite tests étendue : 207 pytest + tsc + next build clean

### Phase 9 — Live dashboard hostable ✅
- [x] `server/store.py` — DuckDB persistence (positions, events, status, profiles cache, sequence-backed PK)
- [x] `server/zones.py` — index Shapely des polygones CCAMLR
- [x] `server/workers.py` — worker AISStream (zone-entry detection live) + refresher GFW (toutes les 6h)
- [x] `server/app.py` — FastAPI : `/api/health`, `/api/zones`, `/api/vessels`, `/api/vessels/{slug}`, `/api/vessels/{slug}/track`, `/api/positions/live`, `/api/events`
- [x] Bootstrap `seed_profiles_from_disk` : la DB est peuplée au démarrage à partir de `data/profiles/*.json` pour que la page ne soit jamais vide
- [x] Severity scoring enrichi : AIS gaps + encounters + loitering → CRITICAL / SUSPICIOUS / WATCH / NORMAL (Sae In Leader et Sejong remontent maintenant SUSPICIOUS)
- [x] `frontend/index.html` + `style.css` + `app.js` — SPA MapLibre, polling 10s, panneau d'onglets (Identity / Activity / Alerts / Event log)
- [x] Toggles : basemap dark ↔ satellite (Esri World Imagery), graticule lat/lon, polygones CCAMLR, tracks 24h
- [x] `Dockerfile` + `fly.toml` (volume DuckDB persistant) prêts à `fly deploy`
- [x] Smoke test local OK : `uvicorn server.app:app` → 14 vessels, severity SUSPICIOUS/WATCH/NORMAL/CPWF, endpoints API tous 200

---

## Sources de données

| Source | Usage | Auth | Coût |
|---|---|---|---|
| Global Fishing Watch API | Historique gaps/fishing/encounters | API key | Gratuit (tier dev) |
| AISStream.io | AIS temps réel WebSocket | API key | Gratuit |
| CCAMLR data portal | Zones + flotte autorisée | - | Gratuit |
| IMO GISIS | Registry vessels | Compte | Gratuit |
| MarineTraffic | Cross-check (scraping prudent) | - | Public pages |

## Notes contexte

- Confrontation CPWF vs Antarctic Endurance : mars 2026
- CPWF Bandero a percuté Antarctic Sea le 31 mars 2026
- Aujourd'hui : 2026-04-27 — données récentes disponibles
- License : GPL-3 (cohérent avec écosystème AIS-catcher)

## Avancement

- 🟢 Phases 0-7 : complètes — pipeline fonctionnel et validé en live
- 🟢 Phase 1 (vessels) : 14/14 IMO+MMSI vérifiés contre GFW (`scripts/verify_fleet.py`)
- 🟢 Pipeline en prod : 1er run live → 14 navires, 11 positions, données fishing/encounters/loitering réelles
- 🟢 Phase 8 : CI GitHub Actions livrée (`.github/workflows/ci.yml` — pytest + Next build + Playwright e2e + Lighthouse + axe-core).
- 🟢 TODO opérationnel — fait :
  - **Score risque enrichi** : `config/severity_rules.json` v2 incorpore désormais `encounter_count`, `loitering_count`, `reefer_encounter_count`, `fishing_regions.events_in_mpa` (SUSPICIOUS) et `events_in_mpa_no_take` (CRITICAL hard). Sae In Leader / Sejong sortent maintenant `SUSPICIOUS` sans dépendre des gaps AIS.
  - **`regions.fao` + `regions.mpa`** : exploités via `_summarise_event_regions` dans `osint_profiler.py`. Profils exposent `activity.fishing_regions.{events_in_mpa, events_in_mpa_no_take, events_in_ccamlr, fao_zones, rfmos}`.
  - **Yong Li / Fu Xing Hai pas de position** : résolu par le fallback `home_port` (commit `7906a26`) — chaque vaisseau de la flotte a maintenant une position publiée (via AIS si possible, sinon port d'attache annoté).
- ⚪ TODO opérationnel — restant :
  - **Polygones CCAMLR officiels** : remplacer les bbox simplifiés par les shapefiles depuis data.ccamlr.org. Mitigation actuelle : les `regions.mpa` GFW-native font autorité quand un event GFW existe ; les bbox ne servent que pour la zone-classification d'AIS gaps (path mineur).
  - Screenshot dashboard pour README + GIF démo

- 🟢 TODO opérationnel — clos en 2026-05-08 :
  - **Antarctic Sea retourne 0 events** : non-bug. Le vesselId GFW est bien résolu (`b030b3c3b-bf13-de92-a11c-dd1ad26d46e2` via IMO 9160358), mais GFW classe le navire comme `CARRIER` dans `combinedSourcesInfo`/`geartypes` (pas `FISHING`). Conséquence attendue : `get_fishing_events` renvoie 0. Les datasets `encounters`/`loitering` côté CARRIER restent vides aussi côté GFW. Cohérent avec le rôle réel du navire (krill trawler/processor classé carrier dans la catégorisation GFW). Ce n'est donc pas un bug de pipeline mais une donnée GFW.

## Résultats du 1er run live (2026-04-27)

| Vessel | Flag | Fish hours 90j | Encounters | Loitering | Severity |
|---|---|---:|---:|---:|---|
| Sae In Leader | KOR | 1558 | **10** | **60** | NORMAL* |
| Sejong | KOR | 1192 | 2 | 39 | NORMAL* |
| Long Fa | CHN | 1386 | **6** | 0 | NORMAL* |
| Hua Xiang 9 | CHN | 1450 | 4 | 0 | NORMAL |
| Fu Yuan Yu 9199 | CHN | **1737** | 0 | 0 | NORMAL |
| Shen Lan | CHN | 1706 | 1 | 0 | NORMAL |
| Antarctic Endurance | NOR | 1611 | 1 | 0 | NORMAL |
| Antarctic Endeavour | CHL | 1549 | 1 | 0 | NORMAL |
| More Sodruzhestva | NAM | 1392 | 0 | 2 | NORMAL |
| Saga Sea | NOR | 986 | 1 | 5 | NORMAL |
| Antarctic Sea, Yong Li, Fu Xing Hai, Bandero | — | — | — | — | no-position |

\* Comportements suspects (encounters / loitering élevés) à intégrer dans le scoring de severity — voir TODO.

## Lancement

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt    # ou requirements-core.txt si WeasyPrint pose souci sur Windows
cp .env.example .env                # remplir GFW_API_KEY (+ AISSTREAM_API_KEY pour le live)
python main.py --mode full          # -> output/dashboard.html
```

```bash
# Vérifier la flotte contre le dataset GFW vessel-identity
python -m scripts.verify_fleet
```
