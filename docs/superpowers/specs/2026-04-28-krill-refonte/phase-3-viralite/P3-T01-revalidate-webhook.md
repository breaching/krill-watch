---
id: P3-T01
phase: 3
wave: 0
title: Webhook FastAPI ↔ Next.js revalidate + slug generator
status: in_progress
owner: alpha
depends_on: []
parallelizable_with: []
files_owned:
  - server/services/incident_emitter.py
  - server/api/incidents.py
  - web/app/api/revalidate/route.ts
  - web/lib/incident-slug.ts
  - tests/test_incident_emitter.py
files_read:
  - server/store/duckdb_store.py
  - src/zone_monitor.py
  - src/transhipment_detector.py
  - .env.example
estimated_hours: 6
---

# P3-T01 · Webhook FastAPI ↔ Next.js revalidate + slug generator

## Contexte

Pour que les pages `/incident/<slug>` soient auto-générées par le backend Python, on a besoin d'un canal de communication FastAPI → Next.js : quand `zone_monitor.py` détecte une violation, il crée un record d'incident dans DuckDB et envoie un webhook au Next.js qui regénère la page ISR.

Cette tâche pose les fondations : modèle d'incident, slug generator déterministe, endpoint REST côté Python pour lister/get incidents, route `/api/revalidate` côté Next.js.

## Deliverable

- DuckDB a une table `incidents` avec schéma stable.
- Endpoint `POST /api/internal/incident` (côté Python) qui crée un incident + déclenche webhook Next.js.
- Endpoint `GET /api/incidents/<slug>` côté Python qui retourne les détails.
- Endpoint `GET /api/incidents?limit=N` côté Python qui liste.
- Route `/api/revalidate` côté Next.js qui prend `{ slug, secret }` et appelle `revalidatePath('/[locale]/incident/<slug>')`.

## Spec détaillée

### Schéma DuckDB

```sql
CREATE TABLE IF NOT EXISTS incidents (
  slug VARCHAR PRIMARY KEY,
  detected_at TIMESTAMP NOT NULL,
  vessel_slug VARCHAR NOT NULL,
  vessel_name VARCHAR NOT NULL,
  vessel_flag VARCHAR,
  event_type VARCHAR NOT NULL,        -- ZONE_ENTERED, AIS_GAP_OPENED, TRANSHIPMENT_DETECTED
  zone_code VARCHAR,                  -- ex: 48.1, D1MPA, gulf-of-aden
  severity VARCHAR NOT NULL,          -- CRITICAL/SUSPICIOUS/WATCH
  score DOUBLE,                       -- if applicable (transhipment)
  position_lat DOUBLE,
  position_lon DOUBLE,
  details_json VARCHAR,               -- structured metadata
  sources_json VARCHAR,               -- list of source URLs/refs
  created_at TIMESTAMP DEFAULT now(),
  revalidated_at TIMESTAMP            -- when Next.js confirmed regen
);
CREATE INDEX IF NOT EXISTS idx_incidents_detected_at ON incidents(detected_at DESC);
CREATE INDEX IF NOT EXISTS idx_incidents_vessel ON incidents(vessel_slug);
```

### `web/lib/incident-slug.ts`

```ts
export function makeIncidentSlug(args: {
  vesselSlug: string;
  eventType: 'ZONE_ENTERED' | 'AIS_GAP_OPENED' | 'TRANSHIPMENT_DETECTED' | 'SEVERITY_CHANGED';
  zoneCode: string | null;
  detectedAt: Date;
}): string;
// ex: "2026-04-28-antarctic-endurance-zone-entered-48-1"
// idempotent: same args → same slug
```

Mêmes règles côté Python (`server/services/incident_emitter.py`) — implémentation jumelle, pour assurer cohérence.

### `server/services/incident_emitter.py`

```python
def make_slug(vessel_slug: str, event_type: str, zone_code: str | None, detected_at: datetime) -> str:
    """Match TS implementation."""

def upsert_incident(db: DuckDBConnection, payload: IncidentPayload) -> Incident:
    """Insert or update by slug. Returns the persisted incident."""

async def trigger_revalidate(slug: str) -> bool:
    """POST to NEXTJS_BASE_URL/api/revalidate with shared secret. Returns success."""
```

Variables `.env` à ajouter (et ajouter à `.env.example`) :
```
NEXTJS_BASE_URL=http://localhost:3000
KRILL_REVALIDATE_SECRET=<random>
```

### `server/api/incidents.py`

```python
@router.post("/api/internal/incident")
async def create_incident(payload: IncidentPayload, x_internal: str = Header(...)):
    """Internal endpoint, requires KRILL_INTERNAL_SECRET header. Used by zone_monitor."""

@router.get("/api/incidents/{slug}")
async def get_incident(slug: str): ...

@router.get("/api/incidents")
async def list_incidents(limit: int = 50, vessel: str | None = None, since: datetime | None = None): ...
```

### `web/app/api/revalidate/route.ts`

```ts
export async function POST(req: Request) {
  const { slug, secret } = await req.json();
  if (secret !== process.env.KRILL_REVALIDATE_SECRET) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  // Re-validate both locales of the incident page
  for (const locale of ['fr', 'en']) {
    revalidatePath(`/${locale}/incident/${slug}`);
  }
  return NextResponse.json({ revalidated: true });
}
```

## Verification

```bash
cd C:/Users/sca/Desktop/KRILL
pytest tests/test_incident_emitter.py -v
npm --prefix web run typecheck
```

Smoke test e2e :
```bash
# Démarrer FastAPI + Next.js dev
# Simuler un appel direct
curl -X POST http://127.0.0.1:8000/api/internal/incident \
  -H "X-Internal: $KRILL_INTERNAL_SECRET" \
  -H "Content-Type: application/json" \
  -d '{
    "vessel_slug": "antarctic-endurance",
    "vessel_name": "Antarctic Endurance",
    "vessel_flag": "NO",
    "event_type": "ZONE_ENTERED",
    "zone_code": "48.1",
    "severity": "CRITICAL",
    "score": 0.83,
    "position_lat": -53.96,
    "position_lon": -36.72,
    "detected_at": "2026-04-28T14:00:00Z"
  }'

# Vérifier que :
# 1. L'incident est en DB
# 2. /api/incidents le retourne
# 3. Le webhook Next.js a été appelé (logs Next.js)
# 4. /api/incidents/2026-04-28-antarctic-endurance-zone-entered-48-1 retourne le détail
```

## Cross-task notes

- Cette tâche est UNIQUEMENT le plumbing. La page `/incident/[slug]` (P3-T02), l'OG image (P3-T03), et le pipeline qui émet (P3-T07) consommeront ce que cette tâche pose.
- Si `KRILL_REVALIDATE_SECRET` n'est pas set, échouer explicitement au boot Python (mieux que échec silencieux).
