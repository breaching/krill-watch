# Stack Notes — krill-watch

**Date:** 2026-04-28  
**Scope:** Python FastAPI backend + Next.js 15 App Router frontend

---

## Architecture at a glance

```
FastAPI (uvicorn)          Next.js 15 (App Router)
  DuckDB (single file)  ←→   web/lib/krill-watch.ts
  Shapely (geospatial)       MapLibre GL JS (map)
  pytest (92 tests)          TypeScript strict
```

**API surface** — 10 endpoints on the Python side:

| Endpoint | Notes |
|---|---|
| `GET /api/health` | Schema version, GFW cache status |
| `GET /api/zones` | GeoJSON FeatureCollection (CCAMLR areas) |
| `GET /api/vessels` | Fleet list with severity |
| `GET /api/vessels/{slug}` | Detail + recent events |
| `GET /api/vessels/{slug}/track` | Position history |
| `GET /api/positions/live` | Latest position per vessel |
| `GET /api/positions/in-zone` | Positions inside a named CCAMLR zone |
| `GET /api/events` | Event log (all vessels) |
| `GET /api/incidents` | IUU incident summaries |
| `GET /api/stats` | Fleet aggregate stats |
| `GET /api/stream` | Server-Sent Events live position stream |

---

## Friction points (priority order)

### 1. Schema drift between FastAPI and TypeScript — drift gate + response models landed

✅ **CI gate** — `npm --prefix web run gen:types` regenerates
`web/lib/api-types.ts` from the live `/openapi.json`. The `api-contract`
job in `.github/workflows/ci.yml` boots the API, regenerates, and fails if
the committed file is stale. Updated 2026-05-07.

✅ **Response models** (2026-05-09) — `server/models.py` declares
permissive (`extra="allow"`) Pydantic models for the six high-traffic
endpoints feeding the SSR fetch helpers: `/api/health` → `HealthResponse`,
`/api/stats` → `StatsResponse`, `/api/vessels` → `VesselsListResponse`,
`/api/vessels/{slug}` → `VesselDetailResponse`, `/api/positions/live` →
`LivePositionsResponse`, `/api/events` → `EventsResponse`. Each route
now declares `response_model=` so `/openapi.json` carries usable
schemas. `openapi-typescript` regenerates `web/lib/api-types.ts` with
real field-level types instead of the previous `{[key: string]: unknown}`.

✅ **First wave migrated (2026-05-10).** The four hand-rolled types whose
schemas match the Pydantic response models 1:1 are now type aliases over
`components["schemas"]["…"]`:

- `KrillWatchStats` → `StatsResponse`
- `KrillWatchHealth` → `HealthResponse`
- `LivePosition` → `LivePositionModel`
- `VesselEvent` → `VesselEventModel`

Surface-area: zero — the 28 consumer files still import the same names
from `@/lib/krill-watch`. tsc clean, 221 pytest pass, smoke-tested live
on /en, /en/live, /en/vessels, /en/vessels/{slug} (no console errors,
DOM matches expected counts).

✅ **Second wave migrated (2026-05-11).** `VesselSummary` is now a type
alias over `components["schemas"]["VesselSummaryModel"]`. The blocker
was `HomePortPosition.lat`/`lon` being declared `float | None`; the
backend never actually emits a position block with `null` coords (when
neither AIS nor a home port exists, the whole `last_position` wrapper
is `null`), so the model was over-permissive. Closed by:

1. Tightening `server/models.py` — `lat: float` / `lon: float` required,
   renamed the model `LastPosition` so it covers both the AIS and the
   home-port cases (the name `HomePortPosition` no longer matched the
   AIS use). Pydantic still permits extra keys via `extra="allow"`.
2. Regenerating `web/lib/api-types.ts` from the live `/openapi.json`.
3. Replacing the hand-rolled `VesselSummary` declaration with the
   schema alias. tsc surfaced three callsites where the schema's
   wider `position_source: string | null` clashed with a local
   `"ais" | "home_port" | null` narrowing — widened `LiveFleetVessel`
   to match the schema (the only consumers compare against
   `"home_port"` literally, no narrowing was load-bearing), and
   widened `FleetRow.formatRelative` to accept `string | null | undefined`
   so the now-optional `last_position.ts` flows through.

221 pytest + 136 vitest + tsc clean. Smoke-tested live on /en, /en/live,
/en/vessels (no console errors, /api/vessels emits the new shape).

✅ **Third wave migrated (2026-05-11).** `VesselDetail.summary` is now
`VesselSummary` (i.e. the schema alias from wave 2). The two were
already in sync at the server boundary — `VesselDetailResponse.summary`
declares `VesselSummaryModel` — so this collapsed a duplicate
declaration that had drifted slightly (the old inline shape required
`last_position.ts: string` even though the wire payload accepts
`null`). All vessel-detail tab consumers were already defensive against
optional fields (`VesselActivityTab` only reads `lat`/`lon` from
`last_position`, `VesselIdentityTab` already declared `flag`/`imo`/
`mmsi` as optional+nullable). tsc surfaced zero new errors. Smoke-tested
on /en/vessels/antarctic_endurance — all 6 sections (history, context,
last position, incidents, operator background, sanctions) render.

✅ **Fourth wave landed on the server side (2026-05-11).**
`VesselDetailResponse.events` is now `list[VesselEventModel]` and
`VesselDetailResponse.incidents` is now `list[Incident]` (the curated
Pydantic model in `src/incidents.py`, surfaced as a new
`#/components/schemas/Incident` in `/openapi.json`). The regenerated
`web/lib/api-types.ts` now carries field-level types for both arrays —
``components["schemas"]["Incident"]`` includes the literal-union
``incident_type`` enum and the ``HIGH | MEDIUM | LOW`` confidence
enum.

✅ **Fifth wave landed on the web side (2026-05-11).** `Incident` in
`@/lib/krill-watch` is now an alias over the schema. Two consumers
(`IncidentList`, `VesselIncidentsTab`) had to add `?? []` defaults on
`source_urls` and `tags` reads because Pydantic's default-factory
serialised those fields as `string[] | undefined` in the JSON Schema.
The same four `?? []` callsites also keep the prior runtime behaviour
when an older client/cached payload omits the keys entirely. tsc clean,
136 vitest pass; smoke-tested both /en and /fr vessel-detail — the
3 documented incidents on Antarctic Endurance still render with their
FR translations, tags and source links.

✅ **Sixth wave landed (2026-05-11).**
`/api/vessels/{slug}/sanctions` and `/api/vessels/{slug}/operator-background`
now carry `response_model=` declarations:

- `SanctionsMatch` + `VesselSanctionsResponse` for sanctions. The match
  uses `entity_schema` with a `Field(alias="schema")` so the JSON key
  stays `schema` while the Python attribute no longer shadows
  `BaseModel.schema`.
- `OperatorBackground` + `VesselOperatorBackgroundResponse` for the
  Wikidata + Wikipedia payload. All 17 background fields stay optional
  so the renderer's truthy guards still work.

Web side: `VesselSanctionsResponse`, `SanctionsMatchPayload`,
`OperatorBackgroundPayload`, `VesselOperatorBackgroundResponse` are now
schema aliases. The migration was a zero-callsite touch — both
`SanctionsSection` and `OperatorBackgroundSection` were already
defensive against optional fields, and `topics`/`datasets` stay
required arrays in the schema because the Pydantic field uses
`= []` (not `Field(default_factory=list)`), which JSON-Schema-emits as
required-with-default.

✅ **Seventh wave landed (2026-05-11).** `/api/firms/recent` now
declares `response_model=FirmsResponse` with a `FirmsDetectionModel`
per row. Web-side `FirmsDetection` and `FirmsResponse` collapse onto
the schema aliases — zero callsite touch (the VesselsMapClient
already guarded `detections?.length`).

✅ **Eighth + tenth + eleventh waves (2026-05-11).** Three more routes
joined the typed-response club:

- `/api/auto-incidents` (list) + `/api/auto-incidents/{slug}` (detail)
  now declare `AutoIncidentsListResponse` / `AutoIncidentModel`. Each
  source citation has its own permissive `AutoIncidentSource`. Wave 9
  collapsed the web-side `WireIncident` shape in `lib/incidents.ts`
  onto the new schema.
- `/api/incidents` (curated timeline) declares `IncidentsListResponse`,
  which surfaces the existing `IncidentMetadata` and `Incident`
  models from `src/incidents.py` directly.
- `/api/digests` + `/api/digests/{isoweek}` declare `DigestsListResponse`
  / `DigestDetailResponse`. Web side now imports
  `WireDigestSummary`/`WireDigestDetail` from `api-types` for the
  snake-case wire cast, dropping two inline anonymous type
  declarations.

Remaining hand-rolled types in `@/lib/krill-watch`: only the
`profile.activity` / `profile.identity` sub-shapes inside
`VesselDetailResponse.profile` — those still come from a route field
typed as `dict[str, Any]` because the on-disk profile JSON is
heterogeneous. Migrating that needs splitting the per-vessel profile
into typed sub-models.

Routes still emitting bare `dict[str, Any]`: `/api/zones`,
`/api/positions/in-zone` (both GeoJSON, heterogeneous on purpose),
`/api/vessels/{slug}/{track,positions,timeline}` (point arrays),
`/api/transhipments`, `/api/closures`, `/api/contributions` (POST,
multipart-form-shaped). The first two stay untyped by design — the
GeoJSON contract is FeatureCollection-flavoured. The others are
follow-up candidates.

### 2. DuckDB single-writer constraint

DuckDB allows only one writer process at a time. The threading lock in
`server/store.py` serialises writes inside uvicorn, but running any external
script (`scripts/seed_synthetic.py`, `scripts/seed_for_screenshots.py`) while the
server process holds the write connection will either block or raise a lock error,
depending on DuckDB version and timeout settings.

**Current workaround:** Run seed scripts before starting uvicorn.  
**Better fix:** Seed scripts should open DuckDB with `read_only=False` and a
connection timeout, or use the FastAPI server's own `/api/...` endpoints to POST
seed data so everything goes through the single writer. Alternatively, switch seed
scripts to write to a separate staging table and merge, using DuckDB's multi-reader
safe mode.

### 3. MapLibre GL JS — SSR incompatibility

MapLibre accesses `window` and `document` at import time. In Next.js App Router,
server components render on the server where neither exists. The workaround in
`web/components/map/FleetMap.tsx` is a dynamic `import('maplibre-gl')` inside a
`useEffect`, which works but means the map is not present in SSR output. Users on
slow connections see a blank placeholder until JS hydrates.

This is the standard pattern for MapLibre + Next.js and has no simple fix without
switching to a server-safe wrapper. Acceptable as-is for the campaign site use case.

### 4. i18n single-file dictionary

`web/lib/i18n.ts` holds both EN and FR dictionaries in one ~300-line TypeScript
file. The `Dict` type enforces structural parity between locales at compile time
(a real strength), but adding new UI text requires editing a single large file.
This is fine at the current scale (~50 keys). If the site expands to 10+ pages,
consider splitting into `web/locales/en.ts` and `web/locales/fr.ts` with the
shared `Dict` type in a third file.

### 5. `/api/stream` SSE — heartbeat + disconnect detection landed

✅ **Resolved.** The endpoint at `server/app.py:1399` now emits
`: keepalive\n\n` every 15 s when the bus is quiet and short-circuits via
`await request.is_disconnected()` so a client tab close drops the
subscription instead of leaking the queue. Verified 2026-05-07 — kept the
note as a reminder of the design intent.

### 6. No frontend tests — vitest scaffolded (2026-05-10)

✅ **Resolved.** Vitest + happy-dom + @testing-library/react now run via
`npm --prefix web test` and are wired into the `web` CI job (after the
type-check step, before `next build`). 19 tests in two files:

- `web/__tests__/fleet-filtering.test.ts` — 12 cases over the pure
  helpers in `web/lib/fleet-filtering.ts`: bucket filtering (all, at-risk,
  live, in-mpa), text search across name/IMO/MMSI/flag/slug, `live`
  window edge cases (stale, never-seen, unparseable timestamp), severity
  ordering with intra-tier alphabetic tiebreak, and `countBySeverity`
  behaviour including the empty-severity → UNKNOWN fallback.
- `web/__tests__/EventLogWithFilters.test.tsx` — 7 cases that render the
  client component end-to-end: empty state, label dictionary, filter
  chips appearing only for present event types, click-filter narrowing
  the visible list, the active chip's `(N)` counter, fr↔en label parity,
  severity-chip rendering.

The `VesselsMapClient` toggle stays Playwright-only — it depends on
`useSearchParams` + a MapLibre client we don't want to mount in
happy-dom. The existing `web/e2e/vessels-loads.spec.ts` already covers
the user-visible behaviour.

Add new tests under `web/__tests__/`. Setup file at `web/vitest.setup.ts`
(jest-dom matchers + `cleanup()` after each test). Config in
`web/vitest.config.ts` — uses `@vitejs/plugin-react` and aliases `@/` to
the web root.

---

## API surface coherence assessment

**Good:**
- REST shape is consistent (`vessels`, `events`, `incidents`, `zones` as resources)
- All list endpoints return `{<resource>: [...]}` envelopes — predictable
- `slug` is the shared key between static `VESSELS` data and the API — no ID mismatch
- GeoJSON from `/api/zones` is directly consumable by MapLibre without transformation

**Rough edges:**
- `/api/positions/live` and `/api/positions/in-zone` are parallel but inconsistently
  named: one is `live`, the other is `in-zone` (different naming axis). Consider
  `/api/positions?zone=&live=true` for consistency, though a rename now would break
  the TS client.
- `/api/stream` is SSE but is listed alongside REST endpoints. If a REST-to-event
  gateway is ever added, the mixed protocol surface will need versioning.
- ~~No pagination on any list endpoint.~~ **Resolved 2026-05-09** for `/api/events`:
  the route now accepts `?limit=&offset=` and surfaces `total` / `has_more` so a
  paginating UI can advance through the log without race conditions. `Store.count_events`
  fronts the count query. The other list endpoints (`/api/vessels`, `/api/incidents`)
  return bounded fleet data and don't need pagination yet.

---

## Recommendation

The stack is well-matched to the use case: a small team of investigators who need
live AIS data, geospatial filtering, and a public-facing campaign site from a
single repo. The Python/Next.js split earns its complexity only because the OSINT
logic (Shapely, DuckDB, AIS stream parsing) would be painful in TypeScript.

**Single highest-priority action:** Add `openapi-typescript` codegen to CI.
Schema drift is the most likely source of a silent production bug, and it is
completely preventable at near-zero cost.
