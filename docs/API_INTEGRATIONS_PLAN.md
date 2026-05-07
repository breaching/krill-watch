# Plan d'intégration — 3 APIs prioritaires

**Contexte** : suite à l'audit UX/UI complet (PR audit/p0-p3-fixes), trois APIs ont été identifiées comme high-leverage pour combler les stubs documentés dans le README et débloquer les campagnes Galápagos / West Africa actuellement sous-exploitées.

**Persona cible** : journaliste / activiste préparant un dossier IUU/krill avec sources vérifiables.

**État au 2026-05-07** : Sprints 1 + 2 ✅ livrés (commits `6380b1e`
OpenSanctions et `8a3e59b` Marine Regions). Sprint 3 Skylight reste
bloqué sur l'approbation NGO (admin lag 1-2 semaines). Cf. les sections
ci-dessous pour le détail livré.

---

## Sprint 1 — OpenSanctions ✅ livré (1 jour)

### Pourquoi
README documente comme stub : « OFAC Dec 2022 PRC-IUU 157 vessel IMOs not yet extracted; operator-pattern fallback only ». Le scorer `transhipment_detector.py` v0.4.2 a un signal `iuu_or_sanctions_hit` pondéré 0.20 mais sans données réelles → tous les scores sont des bornes inférieures et les rapports affichent un warning banner.

### Source
- **OpenSanctions API** ([api.opensanctions.org](https://api.opensanctions.org))
- Free tier : 100 req/min, sans clé pour `/match/default`, clé optionnelle pour `/search`
- Couvre : OFAC SDN, EU consolidated, UK HMT/OFSI, ONU, ITF FOC, NCP-IUU listes RFMO, PEPs

### Architecture cible
```
src/
  sanctions_client.py       Nouveau module — fetch + cache 24h dans data/cache/sanctions/
  transhipment_detector.py  Hook le client dans signal_iuu_or_sanctions_hit()
config/
  ofac_fishing_sanctions.json  Snapshot manuel actuel — gardé en fallback
data/cache/sanctions/        Réponses /match indexées par IMO+name
```

### Endpoint principal
`POST /match/default` avec body :
```json
{"queries": {"vessel_X": {"schema": "Vessel", "properties": {"imoNumber": ["9806079"], "name": ["Antarctic Endurance"]}}}}
```
Retourne match scores 0.0-1.0 et entités liées (sanctions IDs, dates, programmes).

### Tâches
1. **src/sanctions_client.py** : `match_vessel(imo, name) -> SanctionsMatch | None` avec cache disque TTL 24h
2. **src/transhipment_detector.py** : remplacer `_check_sanctions_stub()` par appel client + tier confidence (HIGH si OFAC/EU, MEDIUM si NCP-IUU, LOW si propagation pattern)
3. **server/app.py** : nouvelle route `/api/vessels/{slug}/sanctions` pour la fiche
4. **web/app/[locale]/vessels/[slug]/page.tsx** : nouvelle section SANCTIONS avec source link OpenSanctions + date d'inscription + programme
5. **tests/** : test_sanctions_client.py avec fixtures (Pingtan-affiliated reefer expected match, Aker BioMarine expected no match)
6. **docs/** : retirer le warning banner dans `transhipment_report.html` quand le client a tourné < 7 jours

### Acceptance criteria
- Antarctic Endurance → no sanctions match (control)
- Pingtan-affiliated reefers → match avec OFAC SDN Dec 2022 designation
- Score `iuu_or_sanctions_hit` passe de stub à signal réel calibré
- Fiche vessel affiche : « Sanctioned : OFAC SDN, 9 Dec 2022 — Counter Narcotics & IUU Fishing »

### Risque / mitigation
- Rate limiting → cache local 24h + retry exponentiel
- Match flou (operator vs vessel) → exiger score > 0.85 pour HIGH confidence

---

## Sprint 2 — Marine Regions ✅ livré (1 jour)

### Pourquoi
Les campagnes **Galápagos** et **West Africa** existent en frontend mais n'ont aucune zone détectable côté backend. Les ZEE de Sénégal/Mauritanie/Guinée ne sont pas dans `config/ccamlr_areas.geojson` (qui ne contient que CCAMLR Convention Area). La GMR Galápagos (60 nm) idem. Conséquence : aucun event `ZONE_ENTERED` ne peut être émis pour ces campagnes → aucune alerte CRITICAL → aucun incident page auto-généré.

### Source
- **Marine Regions** ([marineregions.org](https://www.marineregions.org/))
- WFS endpoint + GeoJSON downloads
- Maritime Boundaries v12 (2024) — EEZ, territorial waters, contiguous zones
- World EEZ : 250+ pays côtiers
- Free, attribution requise (déjà en footer via "Sources")

### Architecture cible
```
config/
  maritime_zones/
    eez_senegal.geojson          ZEE Sénégal
    eez_mauritania.geojson       ZEE Mauritanie
    eez_guinea.geojson           ZEE Guinée
    eez_galapagos_gmr.geojson    Galápagos Marine Reserve (60 nm)
    eez_japan_sanctuary.geojson  IWC Southern Ocean Whale Sanctuary
scripts/
  fetch_marine_regions.py        Téléchargement initial + refresh trimestriel
server/
  zones.py                       Étendre _load_zones() pour merger les nouveaux GeoJSON
src/
  severity.py                    Mapping zone_code → mission tag (galapagos | west_africa)
```

### Tâches
1. **scripts/fetch_marine_regions.py** : appel WFS pour les 5 zones, save GeoJSON dans config/maritime_zones/
2. **server/zones.py** : étendre l'index Shapely pour multiplexer plusieurs fichiers, garder la perf < 50 ms par lookup
3. **src/severity.py** : ajouter règles `gmr_breach`, `senegal_eez_breach`, `mauritania_eez_breach`, `iwc_sanctuary_breach`
4. **config/severity_rules.json** : nouvelle entrée par zone avec seuils CRITICAL / SUSPICIOUS
5. **web/components/live/FleetSidebar.tsx** : nouveaux toggles layer "GMR Galápagos", "Sénégal/Mauritanie EEZ", "IWC Sanctuary"
6. **web/components/map/LiveTrackerMap.tsx** : rendu des polygones par campagne (couleur mission)
7. **tests/test_zones.py** : assertion sur Lurong Yuanyu 956 lat/lon test → inside Mauritania EEZ

### Acceptance criteria
- /api/positions/in-zone retourne maintenant les events Galápagos / West Africa / IWC quand les vaisseaux y sont
- Fiche campaign Galápagos affiche la GMR sur la map
- Premier event ZONE_ENTERED Galápagos auto-génère un incident page → OG image livrable

### Risque / mitigation
- Polygones complexes → simplifier à tolérance 0.001° pour client (full résolution backend uniquement)
- Surcharge des layers → toggle off par défaut sauf si campagne active dans le filtre fleet

---

## Sprint 3 — Skylight ⏸️ bloqué sur accès NGO (3-4 jours d'effort une fois débloqué)

### Pourquoi
Le scorer transhipment a un signal `ais_gap_during_encounter` (poids 0.20) mais aucun moyen de **vérifier ce que faisait le vaisseau** pendant la coupure AIS. Skylight (Allen Institute) détecte les vaisseaux par radar SAR (Sentinel-1) → c'est exactement ce qui transforme « 36 h sans AIS » en « 36 h sans AIS + détection SAR à 23 nm dans la ZEE mauritanienne ». C'est ce que les autorités utilisent (NOAA, Equasis, Trygg Mat). Crédibilité décuplée pour usage presse.

### Source
- **Skylight** ([skylight.global](https://www.skylight.global/))
- Free pour ONG (CPWF qualifie largement comme NGO)
- API REST + tile service pour l'overlay carte
- Données : SAR detections (Sentinel-1), VIIRS night lights (vessels with engines on at night), AIS coverage gaps

### Architecture cible
```
src/
  skylight_client.py           Nouveau module — auth OAuth + fetch detections
  ais_monitor.py               Étendre _enrich_gap() pour appeler Skylight pendant les gaps
server/
  app.py                       Nouvelle route /api/vessels/{slug}/dark-detections
  workers.py                   Background job qui fetch SAR detections quotidiennement
config/
  skylight.json                Région d'intérêt pré-défini : CCAMLR + Galápagos + W.Africa
web/
  components/map/DarkVesselLayer.tsx   Nouveau layer cartes pour SAR detections
  app/[locale]/vessels/[slug]/page.tsx Section "AIS gaps cross-checked" sur fiche vessel
```

### Tâches
1. **Auth & onboarding** : demander accès NGO à Skylight (~3-5 jours admin), stocker creds dans `.env`
2. **src/skylight_client.py** : wrapper sur l'API SAR detections, cache 1h (les passes Sentinel-1 ne sont pas plus fréquentes)
3. **src/ais_monitor.py** : à chaque AIS gap > 6h, fetch Skylight detections dans un cylindre [last_known_position ± 50 nm, gap_window]. Si match : enrich event avec `dark_detection_at` + `dark_detection_confidence`
4. **server/app.py** : `/api/vessels/{slug}/dark-detections?since=...` retourne array de detections enrichies
5. **server/workers.py** : nightly job qui balaye les zones d'intérêt sans dépendre d'un AIS gap (pour repérer dark vessels jamais signalés)
6. **web/components/map/DarkVesselLayer.tsx** : layer points rouge avec timestamp + confidence + lien Skylight
7. **web/app/[locale]/vessels/[slug]/page.tsx** : nouvelle section "AIS Gap Cross-Verification" sous Event Log
8. **web/lib/share-urls.ts** : enrichir buildShareTitle pour incidents avec dark detections (« Antarctic Endurance — 36h AIS gap with SAR detection at -54.2°, -36.8° »)
9. **tests/test_skylight_integration.py** : mock fixtures pour reproductibilité CI

### Acceptance criteria
- Auto-incident page « X entered Y zone after 18 h AIS gap, dark detection confirmed at Z » devient possible
- Score `ais_gap_during_encounter` upgrade : LOW si gap seul, HIGH si gap + SAR detection
- Fiche vessel affiche map overlay des dark detections du dernier mois
- Weekly digest §1 (CRITICAL) priorise les incidents avec dark detection confirmée

### Risque / mitigation
- Approval NGO Skylight peut prendre 1-2 semaines → demande à initier en parallèle de Sprint 1+2
- Volume de données SAR (raster tiles) → tile cache CDN, ne pas servir depuis le backend
- Faux positifs SAR (icebergs, plateformes) → filtrer par taille estimée du vessel (Skylight donne `length_m`)

---

## Tableau récap

| Sprint | API | Effort | Débloque | Crédibilité ajoutée |
|---|---|---|---|---|
| 1 | OpenSanctions | 1j | Stub OFAC SDN, scorer signal `sanctions_hit` réel | « Pingtan-affiliated reefer sanctioned by OFAC since 9 Dec 2022 » |
| 2 | Marine Regions | 1j | Campagnes Galápagos + West Africa actuellement vides | « Lurong Yuanyu 956 spent 47 % of April 2026 inside Mauritania EEZ » |
| 3 | Skylight | 3-4j | AIS gaps non vérifiables → dark vessel detection | « 36 h AIS gap + SAR detection at 23 nm inside MPA — independent SAR confirmation » |

## Ordre d'exécution recommandé

1. **Demander accès Skylight aujourd'hui** (admin lag 3-5j)
2. **Sprint 1 OpenSanctions** (1j) — déploie immédiatement, score scorer corrigé pour le rapport hebdomadaire suivant
3. **Sprint 2 Marine Regions** (1j) — premier auto-incident Galápagos / West Africa probable dans la semaine
4. **Sprint 3 Skylight** dès accès NGO accordé — feature avec le plus gros effet de levier presse

## Stubs README aussi adressés

Une fois ces 3 sprints livrés, retirer du README :
- ✅ « CM 10-09 authorized reefer list is empty » → OpenSanctions remplace via match negative
- ✅ « OFAC fishing sanctions stub » → OpenSanctions
- ✅ « CCAMLR transhipment zone polygons not yet in config » → Marine Regions a les zones de pêche RFMO

Le README sera retitré « Status : production-ready OSINT pipeline » au lieu de « Known stubs ».
