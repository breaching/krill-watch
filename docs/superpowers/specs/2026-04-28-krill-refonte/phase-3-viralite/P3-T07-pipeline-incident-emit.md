---
id: P3-T07
phase: 3
wave: 2
title: Pipeline Python — émission événement incident
status: completed
owner: alpha
depends_on: [P3-T01]
parallelizable_with: [P3-T05, P3-T06]
files_owned:
  - src/zone_monitor.py                       # extend with emit
  - src/transhipment_detector.py              # extend with emit
  - src/notifier.py                           # extend with incident hook
  - tests/test_zone_monitor_emit.py
  - tests/test_transhipment_emit.py
files_read:
  - server/services/incident_emitter.py
  - server/api/incidents.py
estimated_hours: 6
---

# P3-T07 · Pipeline Python — émission événement incident

## Contexte

Le pipeline détecte déjà les violations (`zone_monitor.py` pour les entrées en zone protégée, `transhipment_detector.py` pour les transbordements suspects). Cette tâche **branche** ces détections sur l'incident emitter de P3-T01 pour que chaque détection génère automatiquement une page `/incident/<slug>`.

## Deliverable

Quand `zone_monitor` détecte une violation, l'emitter est appelé. Idem pour `transhipment_detector`. Idempotence : un même incident détecté plusieurs fois (par re-run) écrit le même slug et update plutôt que duplicate.

## Spec détaillée

### Modifications `src/zone_monitor.py`

Identifier la fonction qui détecte les `ZONE_ENTERED` events (probablement `_emit_zone_change` ou équivalent). Y ajouter un appel à `incident_emitter.upsert_incident(...)` quand la sévérité est ≥ WATCH ET la zone est de catégorie `mpa` ou `penguin_buffer`.

```python
from server.services.incident_emitter import upsert_incident, IncidentPayload

def _on_zone_entered(self, vessel: Vessel, zone: Zone, position: Position):
    severity = self._calculate_severity(vessel, zone)
    if severity in ('CRITICAL', 'SUSPICIOUS', 'WATCH') and zone.category in ('mpa', 'penguin_buffer'):
        upsert_incident(self.db, IncidentPayload(
            vessel_slug=vessel.slug,
            vessel_name=vessel.name,
            vessel_flag=vessel.flag,
            event_type='ZONE_ENTERED',
            zone_code=zone.code,
            severity=severity,
            position_lat=position.lat,
            position_lon=position.lon,
            detected_at=position.ts,
            sources=[
                { 'url': f'https://www.ccamlr.org/', 'title': 'CCAMLR' },
                { 'url': '/about', 'title': 'krill-watch method' },
            ],
        ))
    # … existing event log path
```

### Modifications `src/transhipment_detector.py`

Idem pour les transhipments — quand le score ≥ 0.50 (FLAGGED) ou ≥ 0.75 (CRITICAL), émettre un incident.

```python
if result.score >= 0.50:
    upsert_incident(self.db, IncidentPayload(
        vessel_slug=result.primary_vessel_slug,
        vessel_name=result.primary_vessel_name,
        vessel_flag=result.primary_vessel_flag,
        event_type='TRANSHIPMENT_DETECTED',
        zone_code=None,  # transhipment is point-of-encounter, not necessarily in a zone
        severity='CRITICAL' if result.score >= 0.75 else 'SUSPICIOUS',
        score=result.score,
        position_lat=result.encounter_lat,
        position_lon=result.encounter_lon,
        detected_at=result.encounter_ts,
        details={'partner_vessel_slug': result.partner_slug, 'reefer': result.is_reefer, 'duration_h': result.duration_h, ...},
        sources=[...],
    ))
```

### Modifications `src/notifier.py`

Le notifier envoie déjà des messages Discord/Slack pour certaines alertes. Étendre pour qu'à chaque incident émis, le message Discord/Slack inclut le **lien vers la page incident** (`{NEXTJS_BASE_URL}/en/incident/<slug>`) — c'est ça qui rend la viralité concrète.

```python
def _format_incident_message(incident: Incident) -> str:
    return f"⚠ [{incident.severity}] {incident.vessel_name} → {incident.event_type}\n{NEXTJS_BASE_URL}/en/incident/{incident.slug}"
```

### Tests

`tests/test_zone_monitor_emit.py` : mock incident_emitter, vérifier qu'une zone-enter en MPA déclenche un upsert.

`tests/test_transhipment_emit.py` : idem pour transhipment scores ≥ 0.50.

Idempotence : appeler le détecteur 2× sur les mêmes données → 1 seul incident en DB.

## Verification

```bash
cd C:/Users/sca/Desktop/KRILL
pytest tests/test_zone_monitor_emit.py tests/test_transhipment_emit.py -v
```

E2E :
1. Backfill zone_monitor sur les dernières 24h : doit créer N incidents en DB.
2. Vérifier en SQL : `SELECT count(*) FROM incidents`.
3. Vérifier que la page `/en/incident/<slug>` répond 200 pour chacun.
4. Vérifier qu'un message Discord est envoyé (si webhook configuré) avec le lien.

## Cross-task notes

- Coordination forte avec P3-T01 (incident_emitter doit être stable avant de brancher). Si P3-T01 modifie le payload Pydantic, mettre à jour ici.
- Le backfill est manuel (pas d'auto-trigger sur des données passées). Documenter dans le README phase 3 comment lancer un backfill quand on déploie.
