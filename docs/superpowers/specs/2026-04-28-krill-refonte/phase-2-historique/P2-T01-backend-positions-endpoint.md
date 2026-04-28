---
id: P2-T01
phase: 2
wave: 0
title: Backend endpoint historical positions /api/vessels/<slug>/positions
status: in_progress
owner: alpha
depends_on: []
parallelizable_with: []
files_owned:
  - server/api/vessels.py                           # ou équivalent existant + extension
  - server/services/positions_history.py
  - tests/test_positions_history.py
files_read:
  - server/app.py
  - server/store/duckdb_store.py
  - data/krill_watch.duckdb (read-only schéma)
estimated_hours: 6
---

# P2-T01 · Backend endpoint historical positions

## Contexte

Pour rendre le trail cumulatif et le scrubber temporel, le frontend a besoin d'une API qui retourne les positions historiques d'un navire sur N jours, déjà downsamplées et enrichies de la sévérité instantanée à chaque point.

Le backend stocke déjà tous les events AIS dans DuckDB (`positions` ou table équivalente). Cette tâche **expose** ces données via une route REST.

## Deliverable

Endpoint `GET /api/vessels/{slug}/positions?days=N` qui retourne :

```jsonc
{
  "vessel": { "slug": "antarctic-endurance", "name": "Antarctic Endurance" },
  "range": {
    "from": "2026-03-29T00:00:00Z",
    "to":   "2026-04-28T14:32:00Z",
    "days": 30
  },
  "downsample": "15min",                       // ou null si < 1000 points
  "positions": [
    {
      "ts": "2026-03-29T00:15:00Z",
      "lat": -54.21, "lon": -36.78,
      "sog": 5.2, "cog": 145,
      "severity": "NORMAL",                    // calculée à ce moment
      "in_zones": ["48.2"],                    // CCAMLR subarea ou MPA
      "ais_gap_open": false
    },
    ...
  ],
  "events": [                                   // marqueurs pour le scrubber
    { "ts": "...", "type": "ZONE_ENTERED", "zone": "48.1", "severity": "CRITICAL" },
    { "ts": "...", "type": "AIS_GAP_OPENED" },
    ...
  ]
}
```

Contraintes performance :
- Si `days * positions_per_day > 1000`, downsampler en gardant 1 point par fenêtre temporelle (default 15 min).
- Réponse < 200 KB pour 30 jours, 1 navire.
- p95 latency < 300ms.
- Cache HTTP : `Cache-Control: max-age=60` (recalculé chaque minute).

## Spec détaillée

### `server/services/positions_history.py`

```python
def get_positions_history(
    db: DuckDBConnection,
    slug: str,
    days: int = 30,
    downsample_minutes: int = 15,
) -> PositionsHistory:
    """
    Returns downsampled positions + key events for a vessel over the past N days.
    """
```

Logique :
1. Query DuckDB pour les positions du navire ces N jours.
2. Si > 1000 points, group_by `time_bucket(downsample_minutes)` et garder le median par bucket (ou le dernier — à décider).
3. Pour chaque point, dériver `severity` instantanée :
   - Si in_zones contient un MPA → `CRITICAL`.
   - Si AIS gap > 6h dans la dernière heure → `SUSPICIOUS`.
   - Si in_zones contient un subarea de fishery → `WATCH`.
   - Sinon `NORMAL`.
4. Extraire les events clés (ZONE_ENTERED, ZONE_LEFT, AIS_GAP_OPENED, AIS_GAP_CLOSED) sur la même période.

### `server/api/vessels.py` (étendre)

Ajouter la route :

```python
@router.get("/api/vessels/{slug}/positions")
async def get_vessel_positions(
    slug: str,
    days: int = Query(30, ge=1, le=90),
    downsample: int = Query(15, ge=1, le=60),
):
    history = get_positions_history(db, slug, days, downsample)
    return JSONResponse(
        content=history.dict(),
        headers={"Cache-Control": "public, max-age=60"},
    )
```

404 si slug inconnu. 422 si paramètres invalides.

### Tests `tests/test_positions_history.py`

Au moins 4 tests :
1. Slug inconnu → 404.
2. Days=1 sur navire avec données → renvoie ≤ 96 positions (downsample 15min).
3. Days=30 sur navire avec dense data → ≤ 2880 positions.
4. Severity progression → un point in_zone MPA a `severity=CRITICAL`.

Utiliser pytest, fixtures DuckDB existantes du projet (cf. `tests/conftest.py`).

## Verification

```bash
cd C:/Users/sca/Desktop/KRILL
pytest tests/test_positions_history.py -v
```

Smoke test :
```bash
# avec API up
curl 'http://127.0.0.1:8000/api/vessels/antarctic-endurance/positions?days=30' | jq '.positions | length, .events | length'
# attendu : ≤ 2880 positions, ≥ 1 event si le navire a bougé
```

p95 latency manuel :
```bash
for i in {1..20}; do curl -s -o /dev/null -w "%{time_total}\n" 'http://127.0.0.1:8000/api/vessels/antarctic-endurance/positions?days=30'; done | sort -n
```
Le 19e ou 20e (p95) doit être < 0.3s.

## Cross-task notes

- Format JSON figé pour cette tâche. Toute évolution de schéma nécessite un coordinated change avec P2-T02 et P2-T04.
- Si DuckDB ne contient pas l'historique sur 30j actuellement (nouveau projet), utiliser un backfill mock pour le dev (`scripts/seed_positions.py` à créer si besoin — l'ajouter dans `files_owned` de cette tâche).
