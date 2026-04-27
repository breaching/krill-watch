"""Build the standalone interactive dashboard (MapLibre GL JS) and GeoJSON export.

Output:
    - ``output/dashboard.html``      — fully self-contained, opens in any browser.
    - ``output/krill_fleet.geojson`` — feature collection for QGIS / journalists.
"""
from __future__ import annotations

import json
from collections.abc import Iterable
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

DARK_STYLE_URL = "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json"


def _severity_for(profile: dict[str, Any]) -> str:
    """Pick the highest-severity tag for a profile."""
    if profile.get("identity", {}).get("friendly"):
        return "CPWF"
    risk = profile.get("risk", {})
    if risk.get("ais_gaps_critical", 0) > 0:
        return "CRITICAL"
    if risk.get("ais_gaps_suspicious", 0) > 0:
        return "SUSPICIOUS"
    return "NORMAL"


def _vessel_feature(profile: dict[str, Any]) -> dict[str, Any] | None:
    """Build a single GeoJSON Point feature from an OSINT profile."""
    pos = profile.get("activity", {}).get("last_position")
    if not pos or pos.get("lat") is None or pos.get("lon") is None:
        return None

    ident = profile.get("identity", {})
    risk = profile.get("risk", {})
    severity = _severity_for(profile)
    slug = ident.get("name", "vessel").lower().replace(" ", "_")

    return {
        "type": "Feature",
        "geometry": {"type": "Point", "coordinates": [pos["lon"], pos["lat"]]},
        "properties": {
            "name": ident.get("name"),
            "imo": ident.get("imo"),
            "mmsi": ident.get("mmsi"),
            "flag": ident.get("flag"),
            "operator": ident.get("operator"),
            "severity": severity,
            "gaps_total": risk.get("ais_gaps_total", 0),
            "gaps_suspicious": risk.get("ais_gaps_suspicious", 0),
            "gaps_critical": risk.get("ais_gaps_critical", 0),
            "last_seen": pos.get("ts"),
            "report_url": f"reports/{slug}_{datetime.now(UTC):%Y%m%d}.html",
            "fishing_hours": profile.get("activity", {}).get("fishing_hours", 0),
        },
    }


def build_geojson(profiles: Iterable[dict[str, Any]]) -> dict[str, Any]:
    """Convert profiles → FeatureCollection of vessel positions."""
    features = [f for f in (_vessel_feature(p) for p in profiles) if f]
    return {"type": "FeatureCollection", "features": features}


def _html_template() -> str:
    """Return the dashboard HTML template (string format)."""
    return r"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>krill-watch — Antarctic krill fleet monitor</title>
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <link rel="stylesheet" href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css" />
  <style>
    :root {
      --bg: #0b0e13;
      --fg: #d6e2ee;
      --muted: #6b7a8c;
      --critical: #ff3860;
      --suspicious: #ffb020;
      --normal: #2ecc71;
      --cpwf: #00d1ff;
    }
    html, body { margin: 0; height: 100%; font-family: -apple-system, "Segoe UI", Roboto, sans-serif; background: var(--bg); color: var(--fg); }
    #map { position: absolute; top: 0; bottom: 0; left: 0; right: 0; }
    .panel {
      position: absolute; top: 14px; left: 14px; z-index: 1;
      background: rgba(11, 14, 19, 0.92); padding: 14px 16px; border-radius: 8px;
      border: 1px solid rgba(255,255,255,0.08); max-width: 320px;
      box-shadow: 0 8px 24px rgba(0,0,0,0.45);
    }
    .panel h1 { margin: 0 0 4px; font-size: 16px; letter-spacing: 0.5px; }
    .panel .sub { color: var(--muted); font-size: 11px; margin-bottom: 10px; }
    .legend { display: grid; grid-template-columns: 14px 1fr auto; gap: 6px 8px; align-items: center; font-size: 12px; }
    .legend .swatch { width: 12px; height: 12px; border-radius: 50%; }
    .legend .count { color: var(--muted); font-variant-numeric: tabular-nums; }
    .timestamp { position: absolute; bottom: 12px; right: 14px; z-index: 1;
      background: rgba(11,14,19,0.85); padding: 6px 10px; border-radius: 6px;
      color: var(--muted); font-size: 11px; }
    .popup { color: #111; font-size: 12px; min-width: 220px; }
    .popup h3 { margin: 0 0 4px; font-size: 14px; }
    .popup .row { display: flex; justify-content: space-between; gap: 12px; }
    .popup .row span:first-child { color: #555; }
    .popup .severity { display: inline-block; padding: 2px 6px; border-radius: 3px; font-weight: 600; font-size: 10px; letter-spacing: 0.5px; color: #fff; }
    .popup a { color: #0066cc; text-decoration: none; }
    .popup a:hover { text-decoration: underline; }
    .toggle { display: flex; align-items: center; gap: 6px; cursor: pointer; user-select: none; }
    .toggle input { accent-color: var(--fg); }
  </style>
</head>
<body>
  <div id="map"></div>
  <div class="panel">
    <h1>🦐 krill-watch</h1>
    <div class="sub">Antarctic krill fleet monitor • CPWF Krill Wars</div>
    <div class="legend" id="legend"></div>
    <div style="margin-top:10px; font-size:11px; color: var(--muted);">
      Click a vessel for details. Toggle layers above.
    </div>
  </div>
  <div class="timestamp" id="ts"></div>

  <script src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js"></script>
  <script>
    const VESSELS = __VESSELS_GEOJSON__;
    const ZONES = __ZONES_GEOJSON__;
    const GENERATED_AT = "__GENERATED_AT__";
    document.getElementById('ts').textContent = "Last updated: " + GENERATED_AT;

    const SEVERITY_COLOR = {
      CRITICAL: '#ff3860',
      SUSPICIOUS: '#ffb020',
      NORMAL: '#2ecc71',
      CPWF: '#00d1ff',
    };

    const map = new maplibregl.Map({
      container: 'map',
      style: '__STYLE_URL__',
      center: [-50, -60],
      zoom: 3,
    });

    map.on('load', () => {
      // CCAMLR zones
      map.addSource('zones', { type: 'geojson', data: ZONES });
      map.addLayer({
        id: 'zone-fill', type: 'fill', source: 'zones',
        paint: {
          'fill-color': [
            'match', ['get', 'category'],
            'mpa', '#ff3860',
            'buffer_zone', '#ffb020',
            'fishery_subarea', '#3b82f6',
            '#666',
          ],
          'fill-opacity': 0.08,
        },
      });
      map.addLayer({
        id: 'zone-outline', type: 'line', source: 'zones',
        paint: {
          'line-color': [
            'match', ['get', 'category'],
            'mpa', '#ff3860',
            'buffer_zone', '#ffb020',
            'fishery_subarea', '#3b82f6',
            '#888',
          ],
          'line-width': 1.2,
          'line-dasharray': [2, 2],
        },
      });
      map.addLayer({
        id: 'zone-label', type: 'symbol', source: 'zones',
        layout: {
          'text-field': ['get', 'name'],
          'text-size': 11,
          'text-offset': [0, 0.5],
        },
        paint: { 'text-color': '#aab', 'text-halo-color': '#0b0e13', 'text-halo-width': 1 },
      });

      // Vessel points
      map.addSource('vessels', { type: 'geojson', data: VESSELS });
      ['CRITICAL', 'SUSPICIOUS', 'NORMAL', 'CPWF'].forEach(sev => {
        map.addLayer({
          id: 'vessels-' + sev,
          type: 'circle',
          source: 'vessels',
          filter: ['==', ['get', 'severity'], sev],
          paint: {
            'circle-radius': sev === 'CRITICAL' ? 9 : 7,
            'circle-color': SEVERITY_COLOR[sev],
            'circle-stroke-color': '#fff',
            'circle-stroke-width': 1.2,
            'circle-opacity': 0.92,
          },
        });
      });

      // Popups
      map.on('click', (e) => {
        const feats = map.queryRenderedFeatures(e.point, {
          layers: ['vessels-CRITICAL', 'vessels-SUSPICIOUS', 'vessels-NORMAL', 'vessels-CPWF'],
        });
        if (!feats.length) return;
        const p = feats[0].properties;
        const sevColor = SEVERITY_COLOR[p.severity] || '#666';
        const html = `
          <div class="popup">
            <h3>${p.name}</h3>
            <div style="margin-bottom:6px"><span class="severity" style="background:${sevColor}">${p.severity}</span></div>
            <div class="row"><span>Flag</span><span>${p.flag || '—'}</span></div>
            <div class="row"><span>IMO</span><span>${p.imo || '—'}</span></div>
            <div class="row"><span>MMSI</span><span>${p.mmsi || '—'}</span></div>
            <div class="row"><span>Operator</span><span>${p.operator || '—'}</span></div>
            <div class="row"><span>Gaps (90d)</span><span>${p.gaps_total} (${p.gaps_critical} crit / ${p.gaps_suspicious} susp)</span></div>
            <div class="row"><span>Fishing hours</span><span>${p.fishing_hours}</span></div>
            <div class="row"><span>Last seen</span><span>${p.last_seen ? new Date(p.last_seen).toISOString().slice(0,16).replace('T',' ')+'Z' : '—'}</span></div>
            <div style="margin-top:6px"><a href="${p.report_url}" target="_blank">Open evidence report →</a></div>
          </div>`;
        new maplibregl.Popup({ closeOnClick: true, maxWidth: '320px' })
          .setLngLat(feats[0].geometry.coordinates)
          .setHTML(html)
          .addTo(map);
      });
      map.on('mouseenter', 'vessels-CRITICAL', () => map.getCanvas().style.cursor = 'pointer');
      map.on('mouseleave', 'vessels-CRITICAL', () => map.getCanvas().style.cursor = '');

      // Build legend with toggles + counts
      const counts = { CRITICAL: 0, SUSPICIOUS: 0, NORMAL: 0, CPWF: 0 };
      VESSELS.features.forEach(f => { counts[f.properties.severity] = (counts[f.properties.severity] || 0) + 1; });
      const legend = document.getElementById('legend');
      const labels = {
        CRITICAL: 'Critical (gap >24h in MPA)',
        SUSPICIOUS: 'Suspicious (gap >6h in S. Ocean)',
        NORMAL: 'Normal',
        CPWF: 'CPWF (friendly)',
      };
      Object.keys(labels).forEach(sev => {
        const sw = `<span class="swatch" style="background:${SEVERITY_COLOR[sev]}"></span>`;
        const lbl = `<label class="toggle"><input type="checkbox" checked data-sev="${sev}" /> ${labels[sev]}</label>`;
        const cnt = `<span class="count">${counts[sev] || 0}</span>`;
        legend.insertAdjacentHTML('beforeend', sw + lbl + cnt);
      });
      legend.querySelectorAll('input[type=checkbox]').forEach(cb => {
        cb.addEventListener('change', () => {
          const sev = cb.dataset.sev;
          map.setLayoutProperty('vessels-' + sev, 'visibility', cb.checked ? 'visible' : 'none');
        });
      });
    });
  </script>
</body>
</html>
"""


def build_dashboard(
    profiles: list[dict[str, Any]],
    zones_path: str | Path = "config/ccamlr_areas.geojson",
    out_html: str | Path = "output/dashboard.html",
    out_geojson: str | Path = "output/krill_fleet.geojson",
) -> Path:
    """Render the dashboard HTML and the GeoJSON export.

    Returns the path to the dashboard HTML file.
    """
    fc = build_geojson(profiles)
    with Path(zones_path).open("r", encoding="utf-8") as fh:
        zones = json.load(fh)

    template = _html_template()
    html = (
        template
        .replace("__VESSELS_GEOJSON__", json.dumps(fc))
        .replace("__ZONES_GEOJSON__", json.dumps(zones))
        .replace("__GENERATED_AT__", datetime.now(UTC).strftime("%Y-%m-%d %H:%M UTC"))
        .replace("__STYLE_URL__", DARK_STYLE_URL)
    )

    out_html_p = Path(out_html)
    out_html_p.parent.mkdir(parents=True, exist_ok=True)
    out_html_p.write_text(html, encoding="utf-8")

    out_gj_p = Path(out_geojson)
    out_gj_p.parent.mkdir(parents=True, exist_ok=True)
    with out_gj_p.open("w", encoding="utf-8") as fh:
        json.dump(fc, fh, ensure_ascii=False, indent=2)

    return out_html_p
