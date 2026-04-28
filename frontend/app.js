/* krill-watch · frontend SPA
 * MapLibre GL JS + vanilla JS + CSS. No build step, no framework.
 *
 * Live updates use SSE (/api/stream) when available; we fall back to
 * polling if the stream errors out. Polling also seeds the initial
 * roster + zone shapes on boot.
 */

const POLL_MS = 30_000;             // safety-net polling cadence (SSE is the primary channel)
const TICKER_CAP = 40;              // max events kept in the live ticker
const MAX_TRACK_HOURS = 48;

const SEVERITY_COLOR = {
  CRITICAL: '#ff3860',
  SUSPICIOUS: '#ffb020',
  WATCH: '#c084fc',
  NORMAL: '#2ecc71',
  CPWF: '#00d1ff',
  UNKNOWN: '#6b7a8c',
  FISHING_ZONE: '#3b82f6',
  OPEN_WATER: '#6b7a8c',
};

const SEVERITY_LABEL = {
  CRITICAL: 'Critical (in MPA / penguin buffer)',
  SUSPICIOUS: 'Suspicious (signals + zone activity)',
  WATCH: 'Watch (anomalous behaviour)',
  NORMAL: 'Normal',
  CPWF: 'CPWF (friendly)',
  UNKNOWN: 'Unknown / no data',
};

const SEVERITY_ORDER = ['CRITICAL', 'SUSPICIOUS', 'WATCH', 'CPWF', 'NORMAL', 'UNKNOWN'];

// ISO-3166-1 alpha-3 → alpha-2 (only the codes our fleet uses; extend as needed).
const ALPHA3_TO_ALPHA2 = {
  NOR: 'NO', CHN: 'CN', HKG: 'HK', KOR: 'KR', CHL: 'CL', KNA: 'KN', NAM: 'NA',
  RUS: 'RU', UKR: 'UA', GBR: 'GB', USA: 'US', JPN: 'JP', PAN: 'PA', LBR: 'LR',
  MLT: 'MT', BHS: 'BS', VCT: 'VC', VUT: 'VU', BLZ: 'BZ', COM: 'KM',
  POL: 'PL', ESP: 'ES', PRT: 'PT', FRA: 'FR', DEU: 'DE',
};

const FLAG_NAME = {
  NO: 'Norway', CN: 'China', HK: 'Hong Kong', KR: 'South Korea', CL: 'Chile',
  KN: 'St. Kitts & Nevis', NA: 'Namibia', RU: 'Russia', UA: 'Ukraine',
  GB: 'United Kingdom', US: 'United States', JP: 'Japan', PA: 'Panama',
};

const BASEMAP = {
  dark: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
  satellite: {
    version: 8,
    sources: {
      'esri-imagery': {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 19,
        attribution:
          'Imagery: <a href="https://www.esri.com/">Esri</a>, Maxar, Earthstar Geographics, GIS User Community',
      },
      'carto-labels': {
        type: 'raster',
        tiles: ['https://basemaps.cartocdn.com/dark_only_labels/{z}/{x}/{y}.png'],
        tileSize: 256,
        attribution: '© OpenStreetMap, © CARTO',
      },
    },
    layers: [
      { id: 'imagery', type: 'raster', source: 'esri-imagery' },
      { id: 'labels', type: 'raster', source: 'carto-labels', paint: { 'raster-opacity': 0.85 } },
    ],
  },
};

let map;
let basemap = 'dark';
let allVessels = [];
let trackVisible = false;
let labelsVisible = true;
let activeSlug = null;
let activeFilter = 'all';
let searchTerm = '';
let evtSource = null;
let connState = 'connecting';
let lastHealth = null;        // most recent /api/health payload (drives empty-state copy)
let firstVesselsLoaded = false;
let closuresState = null;     // { metadata, count, closures } from /api/closures

// ---------- Utilities ---------------------------------------------------

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const fmtTs = (iso) => {
  if (!iso) return '—';
  try {
    const d = new Date(iso);
    return d.toISOString().slice(0, 16).replace('T', ' ') + 'Z';
  } catch { return iso; }
};

const fmtTsShort = (iso) => {
  if (!iso) return '—';
  try { return new Date(iso).toISOString().slice(5, 16).replace('T', ' '); }
  catch { return iso; }
};

const fmtTsHM = (iso) => {
  if (!iso) return '—';
  try { return new Date(iso).toISOString().slice(11, 16) + 'Z'; }
  catch { return iso; }
};

const escapeHtml = (s) =>
  String(s ?? '—').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])
  );

const tag = (sev) => `<span class="tag tag--${sev || 'UNKNOWN'}">${sev || 'UNKNOWN'}</span>`;

/** Convert an ISO-3 (or alpha-2) flag code to a 🇽🇽 emoji using regional indicator chars. */
function flagEmoji(code) {
  if (!code) return '🏳️';
  const c = String(code).toUpperCase();
  const a2 = c.length === 3 ? (ALPHA3_TO_ALPHA2[c] || '') : c;
  if (a2.length !== 2) return '🏳️';
  const A = 0x1F1E6; // regional indicator A
  return String.fromCodePoint(A + a2.charCodeAt(0) - 65, A + a2.charCodeAt(1) - 65);
}

/**
 * HTML <img> for a country flag using flagcdn.com (SVG renders reliably on
 * Windows where regional-indicator emoji do not). `code` may be alpha-2,
 * alpha-3, or 'CPWF'. Returns an empty string when no flag is known so the
 * caller can collapse the slot. The 🦐 fallback is rendered for CPWF only.
 */
function flagImg(code, size = 16) {
  if (!code) return '<span aria-hidden>🏳️</span>';
  const c = String(code).toUpperCase();
  if (c === 'CPWF') return '<span aria-hidden>🦐</span>';
  const a2 = c.length === 3 ? (ALPHA3_TO_ALPHA2[c] || '') : c;
  if (a2.length !== 2) return '<span aria-hidden>🏳️</span>';
  const w = size, h = Math.round(size * 0.75);
  const lc = a2.toLowerCase();
  return `<img class="flag-img" src="https://flagcdn.com/w40/${lc}.png" srcset="https://flagcdn.com/w80/${lc}.png 2x" width="${w}" height="${h}" alt="${a2}" style="display:inline-block;vertical-align:middle;border-radius:2px" />`;
}

function flagName(code) {
  if (!code) return 'Unknown';
  const c = String(code).toUpperCase();
  const a2 = c.length === 3 ? (ALPHA3_TO_ALPHA2[c] || '') : c;
  return FLAG_NAME[a2] || c;
}

function flagAlpha2(code) {
  if (!code) return '';
  const c = String(code).toUpperCase();
  return c.length === 3 ? (ALPHA3_TO_ALPHA2[c] || '') : c;
}

// Cache of which flag icons we've already requested so we don't refetch.
const _flagsRequested = new Set();

function ensureFlagImage(a2) {
  if (!a2 || a2.length !== 2) return;
  const key = `flag-${a2}`;
  if (_flagsRequested.has(key)) return;
  _flagsRequested.add(key);
  if (map && map.hasImage(key)) return;
  const img = new Image(40, 27);
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    if (!map.hasImage(key)) {
      try { map.addImage(key, img); } catch (_) { /* race; harmless */ }
      // Trigger a redraw so the new icon is picked up.
      if (map.getSource('vessels')) {
        const data = map.getSource('vessels')._data;
        if (data) map.getSource('vessels').setData(data);
      }
    }
  };
  img.onerror = () => { /* fall back to flag-XX via coalesce */ };
  img.src = `https://flagcdn.com/w40/${a2.toLowerCase()}.png`;
}

function preloadFleetFlags(vessels) {
  const codes = new Set();
  for (const v of vessels) {
    const a2 = flagAlpha2(v.flag);
    if (a2) codes.add(a2);
  }
  for (const a2 of codes) ensureFlagImage(a2);
}

async function api(path) {
  const r = await fetch(path, { headers: { 'Accept': 'application/json' } });
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return r.json();
}

// ---------- Graticule (lat/lon grid) -----------------------------------

function buildGraticule(stepLat = 5, stepLon = 10) {
  const features = [];
  for (let lon = -180; lon <= 180; lon += stepLon) {
    features.push({
      type: 'Feature',
      properties: { kind: 'meridian', value: lon },
      geometry: {
        type: 'LineString',
        coordinates: Array.from({ length: 73 }, (_, i) => [lon, -90 + i * 2.5]),
      },
    });
  }
  for (let lat = -85; lat <= 85; lat += stepLat) {
    features.push({
      type: 'Feature',
      properties: { kind: 'parallel', value: lat },
      geometry: {
        type: 'LineString',
        coordinates: Array.from({ length: 73 }, (_, i) => [-180 + i * 5, lat]),
      },
    });
  }
  return { type: 'FeatureCollection', features };
}

// ---------- Map setup ---------------------------------------------------

function initMap() {
  map = new maplibregl.Map({
    container: 'map',
    style: BASEMAP.dark,
    center: [-50, -60],
    zoom: 3,
    attributionControl: { compact: true },
  });
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');
  map.addControl(new maplibregl.ScaleControl({ unit: 'nautical' }), 'bottom-left');
  map.on('load', onMapLoad);
}

function onMapLoad() {
  installLayers();
  loadZones();
  bootstrap();
  setInterval(() => { refreshLive(); refreshStats(); }, POLL_MS);
  setInterval(refreshHealth, POLL_MS * 2);
}

function installLayers() {
  if (!map.getSource('zones')) {
    map.addSource('zones', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    map.addLayer({
      id: 'zone-fill', type: 'fill', source: 'zones',
      filter: ['all',
        ['==', ['geometry-type'], 'Polygon'],
        ['!=', ['get', 'category'], 'penguin_buffer'],
      ],
      paint: {
        'fill-color': ['match', ['get', 'category'],
          'mpa', '#ff3860',
          'buffer_zone', '#ffb020',
          'fishery_subarea', '#3b82f6',
          'convention_area', '#1e293b',
          '#666',
        ],
        'fill-opacity': ['match', ['get', 'category'],
          'mpa', 0.18,
          'buffer_zone', 0.15,
          'fishery_subarea', 0.06,
          'convention_area', 0.02,
          0.10,
        ],
      },
    });
    // MapLibre 4.x rejects data expressions on `line-dasharray`, so we split the
    // single `zone-outline` layer into one layer per category (each carries a
    // static dasharray). The first id stays `zone-outline` for back-compat with
    // visibility toggles below.
    map.addLayer({
      id: 'zone-outline', type: 'line', source: 'zones',
      filter: ['all',
        ['==', ['geometry-type'], 'Polygon'],
        ['==', ['get', 'category'], 'mpa'],
      ],
      paint: { 'line-color': '#ff3860', 'line-width': 1.6, 'line-dasharray': [1] },
    });
    map.addLayer({
      id: 'zone-outline-buffer', type: 'line', source: 'zones',
      filter: ['all',
        ['==', ['geometry-type'], 'Polygon'],
        ['==', ['get', 'category'], 'buffer_zone'],
      ],
      paint: { 'line-color': '#ffb020', 'line-width': 1.0, 'line-dasharray': [3, 2] },
    });
    map.addLayer({
      id: 'zone-outline-subarea', type: 'line', source: 'zones',
      filter: ['all',
        ['==', ['geometry-type'], 'Polygon'],
        ['==', ['get', 'category'], 'fishery_subarea'],
      ],
      paint: { 'line-color': '#3b82f6', 'line-width': 1.0, 'line-dasharray': [2, 2] },
    });
    map.addLayer({
      id: 'zone-outline-other', type: 'line', source: 'zones',
      filter: ['all',
        ['==', ['geometry-type'], 'Polygon'],
        ['!=', ['get', 'category'], 'mpa'],
        ['!=', ['get', 'category'], 'buffer_zone'],
        ['!=', ['get', 'category'], 'fishery_subarea'],
        ['!=', ['get', 'category'], 'penguin_buffer'],
      ],
      paint: {
        'line-color': ['match', ['get', 'category'], 'convention_area', '#475569', '#888'],
        'line-width': 0.8,
        'line-dasharray': [2, 2],
      },
    });
    map.addLayer({
      id: 'penguin-buffer-fill', type: 'fill', source: 'zones',
      filter: ['==', ['get', 'category'], 'penguin_buffer'],
      paint: {
        'fill-color': '#22d3ee',
        'fill-opacity': ['case', ['==', ['get', 'tier'], 'campaign'], 0.18, 0.08],
      },
    });
    // Same constraint: split into campaign vs other tiers for static dasharrays.
    map.addLayer({
      id: 'penguin-buffer-outline', type: 'line', source: 'zones',
      filter: ['all',
        ['==', ['get', 'category'], 'penguin_buffer'],
        ['==', ['get', 'tier'], 'campaign'],
      ],
      paint: { 'line-color': '#22d3ee', 'line-width': 1.4, 'line-dasharray': [1] },
    });
    map.addLayer({
      id: 'penguin-buffer-outline-other', type: 'line', source: 'zones',
      filter: ['all',
        ['==', ['get', 'category'], 'penguin_buffer'],
        ['!=', ['get', 'tier'], 'campaign'],
      ],
      paint: { 'line-color': '#22d3ee', 'line-width': 0.8, 'line-dasharray': [4, 3] },
    });
    map.addLayer({
      id: 'zone-label', type: 'symbol', source: 'zones',
      filter: ['all',
        ['==', ['geometry-type'], 'Polygon'],
        ['!=', ['get', 'category'], 'convention_area'],
        ['!=', ['get', 'category'], 'penguin_buffer'],
      ],
      layout: {
        'text-field': ['get', 'name'],
        'text-size': 11,
        'text-offset': [0, 0.5],
      },
      paint: { 'text-color': '#cfd6e0', 'text-halo-color': '#0b0e13', 'text-halo-width': 1.5 },
    });
    map.addLayer({
      id: 'penguin-colony-dot', type: 'circle', source: 'zones',
      filter: ['==', ['get', 'category'], 'penguin_colony'],
      paint: {
        'circle-radius': 4,
        'circle-color': '#22d3ee',
        'circle-stroke-color': '#0b0e13',
        'circle-stroke-width': 1.5,
      },
    });
    map.addLayer({
      id: 'penguin-colony-label', type: 'symbol', source: 'zones',
      filter: ['==', ['get', 'category'], 'penguin_colony'],
      layout: {
        'text-field': ['get', 'name'],
        'text-size': 10,
        'text-offset': [0, 1.0],
        'text-anchor': 'top',
      },
      paint: { 'text-color': '#bae6fd', 'text-halo-color': '#0b0e13', 'text-halo-width': 1.5 },
    });
  }

  if (!map.getSource('graticule')) {
    map.addSource('graticule', { type: 'geojson', data: buildGraticule() });
    map.addLayer({
      id: 'graticule-line', type: 'line', source: 'graticule',
      layout: { visibility: 'none' },
      paint: { 'line-color': '#7c8aa0', 'line-opacity': 0.35, 'line-width': 0.6 },
    });
  }

  if (!map.getSource('tracks')) {
    map.addSource('tracks', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    map.addLayer({
      id: 'track-line', type: 'line', source: 'tracks',
      layout: { visibility: 'none', 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['match', ['get', 'severity'],
          'CRITICAL', '#ff3860',
          'SUSPICIOUS', '#ffb020',
          'WATCH', '#c084fc',
          'CPWF', '#00d1ff',
          '#2ecc71',
        ],
        'line-width': 2,
        'line-opacity': 0.85,
      },
    });
  }

  // Inject a triangular COG arrow icon (registered before the layer that uses it).
  if (!map.hasImage('cog-arrow')) {
    const size = 14;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(size / 2, 1);
    ctx.lineTo(size - 1, size - 2);
    ctx.lineTo(1, size - 2);
    ctx.closePath();
    ctx.fill();
    map.addImage('cog-arrow', { width: size, height: size, data: ctx.getImageData(0, 0, size, size).data });
  }

  // Fallback flag (gray with question mark) so unknown codes still render.
  if (!map.hasImage('flag-XX')) {
    const w = 24, h = 16;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#3a4254';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#6b7a8c';
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
    ctx.fillStyle = '#cfd6e0';
    ctx.font = '700 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', w / 2, h / 2 + 1);
    map.addImage('flag-XX', { width: w, height: h, data: ctx.getImageData(0, 0, w, h).data });
  }

  if (!map.getSource('vessels')) {
    map.addSource('vessels', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });

    // Outer halo — pulses on critical, otherwise a quiet glow.
    map.addLayer({
      id: 'vessels-halo', type: 'circle', source: 'vessels',
      paint: {
        'circle-radius': ['case', ['==', ['get', 'severity'], 'CRITICAL'], 22, 14],
        'circle-color': ['get', 'color'],
        'circle-opacity': ['case', ['==', ['get', 'severity'], 'CRITICAL'], 0.30, 0.15],
        'circle-stroke-width': 0,
      },
    });

    // COG arrow — small triangle indicating heading; only when cog is set.
    map.addLayer({
      id: 'vessels-arrow', type: 'symbol', source: 'vessels',
      filter: ['has', 'cog'],
      layout: {
        'icon-image': 'cog-arrow',
        'icon-size': 0.7,
        'icon-rotate': ['get', 'cog'],
        'icon-rotation-alignment': 'map',
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
        'icon-offset': [0, -14],
      },
    });

    map.addLayer({
      id: 'vessels-dot', type: 'circle', source: 'vessels',
      paint: {
        'circle-radius': ['case', ['==', ['get', 'severity'], 'CRITICAL'], 8, 6.5],
        'circle-color': ['get', 'color'],
        'circle-stroke-color': '#fff',
        'circle-stroke-width': 1.5,
        'circle-opacity': 0.95,
      },
    });

    // Flag chip rendered above the vessel dot (real PNG icon — emoji glyphs
    // aren't in MapLibre's default font, so we bake actual flag images).
    map.addLayer({
      id: 'vessels-flag', type: 'symbol', source: 'vessels',
      layout: {
        'icon-image': ['coalesce',
          ['image', ['concat', 'flag-', ['get', 'flag_a2']]],
          ['image', 'flag-XX'],
        ],
        'icon-size': 0.85,
        'icon-offset': [0, -22],
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
    });

    map.addLayer({
      id: 'vessels-label', type: 'symbol', source: 'vessels',
      layout: {
        'text-field': ['get', 'name'],
        'text-size': 11,
        'text-offset': [0, 1.3],
        'text-anchor': 'top',
        'text-allow-overlap': false,
        'visibility': 'visible',
      },
      paint: { 'text-color': '#e3ecf6', 'text-halo-color': '#0b0e13', 'text-halo-width': 1.6 },
    });

    map.on('click', 'vessels-dot', (e) => {
      const f = e.features[0];
      openDetail(f.properties.slug);
    });
    map.on('mouseenter', 'vessels-dot', () => (map.getCanvas().style.cursor = 'pointer'));
    map.on('mouseleave', 'vessels-dot', () => (map.getCanvas().style.cursor = ''));
  }
}

async function loadZones() {
  try {
    const fc = await api('/api/zones');
    map.getSource('zones').setData(fc);
  } catch (err) {
    console.warn('zones load failed', err);
  }
}

// ---------- Bootstrap and polling -------------------------------------

async function bootstrap() {
  seedFleetSkeleton();
  await refreshHealth();
  await refreshVessels();
  await refreshLive();
  await refreshStats();
  await refreshEventStrip();
  await refreshClosures();
  openSSE();
}

async function refreshClosures() {
  try {
    closuresState = await api('/api/closures');
  } catch {
    closuresState = { metadata: {}, count: 0, closures: [] };
  }
  renderClosuresChip();
  renderClosuresTab();
}

function renderClosuresChip() {
  const chip = $('#closures-chip');
  const label = $('#closures-chip-label');
  if (!chip || !label) return;
  const list = closuresState?.closures || [];
  const today = new Date().toISOString().slice(0, 10);
  const active = list.filter((c) => {
    if (c.status === 'PROJECTED') return false;
    if (c.start_date > today) return false;
    if (c.end_date && c.end_date < today) return false;
    return c.status === 'ACTIVE' || c.status === 'CLOSED_PAST';
  });
  if (!list.length) {
    chip.classList.add('mission-chip--hidden');
    return;
  }
  chip.classList.remove('mission-chip--hidden');
  if (active.length) {
    label.textContent = `${active.length} closure${active.length === 1 ? '' : 's'} · ${active.map((c) => c.subarea).join(', ')}`;
    chip.classList.add('mission-chip--hot');
  } else {
    label.textContent = `${list.length} CCAMLR closure${list.length === 1 ? '' : 's'} on file`;
    chip.classList.remove('mission-chip--hot');
  }
}

function renderClosuresTab() {
  const el = $('#tab-closures');
  if (!el) return;
  const list = closuresState?.closures || [];
  if (!list.length) {
    el.innerHTML = `<div class="empty">No CCAMLR closures on file · curated entries live in <code>config/ccamlr_closures.json</code></div>`;
    return;
  }
  const sorted = list.slice().sort((a, b) => (b.start_date || '').localeCompare(a.start_date || ''));
  const today = new Date().toISOString().slice(0, 10);
  el.innerHTML = `<div class="event-list">${sorted.map((c) => {
    const sources = (c.source_urls || []).map((u) => {
      let host;
      try { host = new URL(u).hostname.replace(/^www\./, ''); }
      catch { host = u; }
      return `<a href="${escapeHtml(u)}" target="_blank" rel="noopener noreferrer">${escapeHtml(host)}</a>`;
    }).join(' · ');
    const isActive = c.status !== 'PROJECTED'
      && c.start_date <= today
      && (!c.end_date || c.end_date >= today)
      && (c.status === 'ACTIVE' || c.status === 'CLOSED_PAST');
    const status = `<span class="closure-status closure-status--${c.status.toLowerCase()}">${escapeHtml(c.status)}</span>`;
    const liveDot = isActive ? '<span class="closure-live" title="Active today"></span>' : '';
    const range = c.end_date ? `${c.start_date} → ${c.end_date}` : `${c.start_date} → open`;
    return `
      <div class="event">
        <div class="event__ts">${escapeHtml(range)}</div>
        <div>
          <div class="event__type">
            ${liveDot}
            ${status}
            <span class="closure-subarea">${escapeHtml(c.subarea)}</span>
            ${escapeHtml(c.title)}
          </div>
          <div class="event__detail">${escapeHtml(c.summary)}</div>
          <div class="event__sources">sources: ${sources}</div>
        </div>
      </div>`;
  }).join('')}</div>`;
}

/** Drop 8 placeholder rows into the fleet list while we wait for /api/vessels. */
function seedFleetSkeleton() {
  const list = $('#fleet-list');
  if (!list || firstVesselsLoaded) return;
  list.innerHTML = Array.from({ length: 8 }, () => `
    <li class="fleet__row--skel">
      <span class="skel skel-flag"></span>
      <span class="skel skel-name"></span>
      <span class="skel skel-tag"></span>
    </li>
  `).join('');
}

/** Format a duration in ms as "Xh Ym" (or "Xm" / "Ys" for short ones). */
function fmtETA(ms) {
  if (ms == null) return '—';
  const total = Math.max(0, Math.round(ms / 1000));
  if (total < 60) return `${total}s`;
  const m = Math.floor(total / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

/** Pull /api/health, cache it, and update the data banner. */
async function refreshHealth() {
  try {
    lastHealth = await api('/api/health');
  } catch {
    lastHealth = { _failed: true };
  }
  renderDataBanner();
}

function renderDataBanner() {
  const el = $('#data-banner');
  if (!el) return;
  const h = lastHealth || {};

  if (h._failed) {
    el.className = 'banner banner--critical';
    el.innerHTML = `<span class="banner__icon"></span>
      <span><span class="banner__title">API unreachable</span>
      <span class="banner__sep">·</span>
      <span class="banner__detail">retrying…</span></span>`;
    return;
  }

  const ais = h.ais_stream || {};
  const gfw = h.gfw || {};
  const cache = gfw.cache || {};
  const snapshotAt = gfw.snapshot_at ? new Date(gfw.snapshot_at) : null;
  const nextRefreshAt = gfw.next_refresh_at ? new Date(gfw.next_refresh_at) : null;
  const now = new Date();

  let kind = null;
  let title = null;
  let detail = null;

  if (cache.cache_only_mode && cache.entries === 0) {
    kind = 'critical';
    title = 'No upstream evidence yet';
    detail = 'GFW_API_KEY not set and the on-disk cache is empty — set the key in .env to ingest fresh data.';
  } else if (cache.cache_only_mode && cache.entries > 0 && cache.entries === cache.stale_entries) {
    kind = 'warn';
    title = 'Cache only — every entry is past the 7-day ceiling';
    detail = 'Set GFW_API_KEY to refresh; current evidence will not be served.';
  } else if (cache.cache_only_mode) {
    kind = 'warn';
    title = 'Cache only';
    const oldest = cache.oldest_age_seconds != null
      ? fmtETA(cache.oldest_age_seconds * 1000) : '—';
    detail = `No GFW_API_KEY · serving ${cache.entries} cached responses (oldest ${oldest} ago).`;
  } else if (!snapshotAt) {
    kind = 'info';
    title = 'Waiting for first GFW poll';
    detail = nextRefreshAt
      ? `Next attempt in ${fmtETA(nextRefreshAt - now)}.`
      : 'Refresher worker is starting up.';
  } else if (!ais.configured) {
    kind = 'info';
    title = 'AISStream not configured';
    detail = `Live positions disabled · GFW snapshot ${fmtETA(now - snapshotAt)} ago.`;
  }

  if (!kind) {
    el.className = 'banner banner--hidden';
    el.innerHTML = '';
    return;
  }
  el.className = `banner banner--${kind}`;
  el.innerHTML = `
    <span class="banner__icon"></span>
    <span>
      <span class="banner__title">${escapeHtml(title)}</span>
      <span class="banner__sep">·</span>
      <span class="banner__detail">${escapeHtml(detail)}</span>
    </span>
  `;
}

async function refreshVessels() {
  try {
    const data = await api('/api/vessels');
    allVessels = data.vessels;
    firstVesselsLoaded = true;
    preloadFleetFlags(allVessels);
    renderLegend(allVessels);
    renderFleetList();
    renderVesselsLayer();
    $('#status-vessels').textContent = `${data.count} vessels`;
    $('#status-updated').textContent = data.generated_at
      ? `GFW snapshot: ${fmtTs(data.generated_at)}`
      : 'GFW snapshot: pending';
  } catch (err) {
    console.error(err);
  }
}

async function refreshLive() {
  try {
    const data = await api('/api/positions/live?hours=24');
    const liveByMmsi = new Map(data.positions.map((p) => [p.mmsi, p]));

    allVessels = allVessels.map((v) => {
      const live = liveByMmsi.get(v.mmsi);
      if (!live) return v;
      return {
        ...v,
        last_position: { lat: live.lat, lon: live.lon, ts: live.ts, sog: live.sog_knots, cog: live.cog_deg },
        last_seen: live.ts,
      };
    });

    renderVesselsLayer();
    renderFleetList();
    $('#status-positions').textContent = livePositionsLabel(data.count);
    if (activeSlug) renderDetail(activeSlug);
  } catch (err) {
    console.warn('live refresh failed', err);
  }
}

/** Cause-aware label for the position counter — "0 live AIS reports" alone is poison. */
function livePositionsLabel(count) {
  if (count > 0) return `${count} live AIS reports`;
  if (lastHealth?.ais_stream && lastHealth.ais_stream.configured === false) {
    return '0 live AIS · stream not configured';
  }
  return '0 live AIS · waiting for first message';
}

async function refreshStats() {
  try {
    const s = await api('/api/stats');
    const tracked = s.tracked || 0;
    const inMpa = s.in_mpa || 0;
    const inBuf = s.in_penguin_buffer || 0;
    const inSub = s.in_ccamlr_subarea || 0;
    $('#status-vessels').textContent = `${s.fleet_size} fleet · ${tracked} tracked`;
    $('#kpi-fleet').textContent = s.fleet_size;
    $('#kpi-tracked').textContent = tracked;
    $('#kpi-mpa').textContent = inMpa;
    $('#kpi-buffer').textContent = inBuf;
    $('#kpi-ccamlr').textContent = inSub;

    const mpaTile = $('.kpi[data-kpi="mpa"]');
    const bufTile = $('.kpi[data-kpi="buffer"]');
    if (mpaTile) mpaTile.classList.toggle('kpi--hot', inMpa > 0);
    if (bufTile) bufTile.classList.toggle('kpi--hot', inBuf > 0);
  } catch { /* silent */ }
}

async function refreshEventStrip() {
  try {
    const data = await api('/api/events?limit=30');
    $('#status-events').textContent = recentEventsLabel(data.events.length);
    renderTickerSeed(data.events);
  } catch { /* silent */ }
}

function recentEventsLabel(count) {
  if (count > 0) return `${count} recent events`;
  if (lastHealth?.ais_stream && lastHealth.ais_stream.configured === false) {
    return '0 events · AIS feed offline';
  }
  return '0 events yet · awaiting zone transitions';
}

// ---------- SSE -------------------------------------------------------

function openSSE() {
  if (typeof EventSource === 'undefined') return;
  try {
    evtSource = new EventSource('/api/stream');
    setConn('connecting');
    evtSource.addEventListener('hello', () => setConn('live'));
    evtSource.addEventListener('position', (e) => {
      try {
        const p = JSON.parse(e.data);
        applyLivePosition(p);
      } catch { /* ignore */ }
    });
    evtSource.addEventListener('event', (e) => {
      try {
        const ev = JSON.parse(e.data);
        pushTicker(ev);
      } catch { /* ignore */ }
    });
    evtSource.addEventListener('vessel', (e) => {
      try {
        const v = JSON.parse(e.data);
        applyVesselUpdate(v);
      } catch { /* ignore */ }
    });
    evtSource.onerror = () => {
      setConn('error');
      // Browser auto-reconnects on errors; just surface state.
    };
    evtSource.onopen = () => setConn('live');
  } catch (err) {
    console.warn('SSE failed; falling back to polling only', err);
    setConn('error');
  }
}

function setConn(state) {
  connState = state;
  const dot = $('#status-dot');
  const txt = $('#status-conn');
  const tickerPulse = $('#ticker-pulse');
  dot.classList.remove('live', 'error');
  tickerPulse.classList.remove('live', 'alert');
  if (state === 'live') {
    dot.classList.add('live');
    tickerPulse.classList.add('live');
    txt.textContent = 'live';
  } else if (state === 'error') {
    dot.classList.add('error');
    txt.textContent = 'reconnecting';
  } else {
    txt.textContent = 'connecting';
  }
}

function applyLivePosition(p) {
  const idx = allVessels.findIndex((v) => v.mmsi === p.mmsi);
  if (idx < 0) return;
  const v = allVessels[idx];
  allVessels[idx] = {
    ...v,
    severity: p.severity || v.severity,
    current_zones: p.zones || v.current_zones,
    last_position: { lat: p.lat, lon: p.lon, ts: p.ts, sog: p.sog_knots, cog: p.cog_deg },
    last_seen: p.ts,
  };
  renderVesselsLayer();
  renderFleetList();
  if (activeSlug === v.slug) renderDetail(v.slug);
}

function applyVesselUpdate(_v) { /* future-proofing for explicit vessel-status pushes */ }

// ---------- Live ticker ----------------------------------------------

function renderTickerSeed(events) {
  const feed = $('#ticker-feed');
  feed.innerHTML = '';
  if (!events.length) {
    feed.innerHTML = `<span class="ticker__placeholder">${tickerEmptyCopy()}</span>`;
    return;
  }
  for (const ev of events.slice(0, 10).reverse()) addTickEl(ev, false);
}

function tickerEmptyCopy() {
  if (lastHealth?.ais_stream && lastHealth.ais_stream.configured === false) {
    return 'AIS stream not configured — set AISSTREAM_API_KEY for live zone events.';
  }
  if (lastHealth?.gfw && !lastHealth.gfw.snapshot_at) {
    return 'Awaiting first GFW poll — events appear once vessels cross a zone.';
  }
  return 'No zone transitions yet — the fleet is in open water.';
}

function pushTicker(ev) {
  const feed = $('#ticker-feed');
  if (feed.querySelector('.ticker__placeholder')) feed.innerHTML = '';
  addTickEl(ev, true);

  // Cap size — drop the oldest beyond TICKER_CAP.
  while (feed.children.length > TICKER_CAP) feed.removeChild(feed.firstChild);

  // Brief alert pulse on CRITICAL.
  if (ev.severity === 'CRITICAL') {
    const pulse = $('#ticker-pulse');
    pulse.classList.remove('live');
    pulse.classList.add('alert');
    setTimeout(() => {
      pulse.classList.remove('alert');
      if (connState === 'live') pulse.classList.add('live');
    }, 5000);
  }
}

function addTickEl(ev, prepend) {
  const feed = $('#ticker-feed');
  const el = document.createElement('span');
  el.className = 'tick';
  const sev = ev.severity || 'UNKNOWN';
  el.innerHTML = `
    <span class="tick__ts">${fmtTsHM(ev.ts)}</span>
    <span class="tick__name">${escapeHtml(ev.vessel_name || ev.vessel_slug || '—')}</span>
    ${tag(sev)}
    <span>${escapeHtml(ev.event_type || '')}${ev.zone_id ? ' · ' + escapeHtml(ev.zone_name || ev.zone_id) : ''}</span>
  `;
  el.addEventListener('click', () => ev.vessel_slug && openDetail(ev.vessel_slug));
  if (prepend) feed.insertBefore(el, feed.firstChild);
  else feed.appendChild(el);
}

// ---------- Vessels layer ---------------------------------------------

function renderVesselsLayer() {
  const features = allVessels
    .filter((v) => v.last_position && v.last_position.lat != null)
    .map((v) => {
      const a2 = flagAlpha2(v.flag);
      const props = {
        slug: v.slug,
        name: v.name,
        flag: v.flag,
        flag_a2: a2 || 'XX',
        flag_emoji: flagEmoji(v.flag),
        severity: v.severity,
        color: SEVERITY_COLOR[v.severity] || SEVERITY_COLOR.UNKNOWN,
        friendly: v.friendly,
      };
      if (v.last_position.cog != null) props.cog = v.last_position.cog;
      return {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [v.last_position.lon, v.last_position.lat] },
        properties: props,
      };
    });
  if (map.getSource('vessels')) {
    map.getSource('vessels').setData({ type: 'FeatureCollection', features });
  }
}

function renderLegend(vessels) {
  const counts = {};
  vessels.forEach((v) => { counts[v.severity] = (counts[v.severity] || 0) + 1; });
  const html = SEVERITY_ORDER
    .filter((sev) => counts[sev])
    .map((sev) => {
      const sw = `<span class="swatch" style="background:${SEVERITY_COLOR[sev]};color:${SEVERITY_COLOR[sev]}"></span>`;
      const lbl = `<label><input type="checkbox" data-sev="${sev}" checked /> ${escapeHtml(SEVERITY_LABEL[sev])}</label>`;
      const cnt = `<span class="count">${counts[sev]}</span>`;
      return sw + lbl + cnt;
    })
    .join('');
  $('#legend').innerHTML = html;

  $$('#legend input[type=checkbox]').forEach((cb) => {
    cb.addEventListener('change', applySeverityFilter);
  });
}

function applySeverityFilter() {
  const unchecked = $$('#legend input:not(:checked)').map((c) => c.dataset.sev);
  ['vessels-dot', 'vessels-halo', 'vessels-label', 'vessels-arrow', 'vessels-flag'].forEach((id) => {
    if (!map.getLayer(id)) return;
    if (!unchecked.length) {
      // For arrows, keep the inherent has(cog) filter.
      map.setFilter(id, id === 'vessels-arrow' ? ['has', 'cog'] : null);
    } else {
      const sevFilter = ['all', ...unchecked.map((s) => ['!=', ['get', 'severity'], s])];
      map.setFilter(id, id === 'vessels-arrow' ? ['all', ['has', 'cog'], sevFilter] : sevFilter);
    }
  });
}

// ---------- Fleet list -----------------------------------------------

function renderFleetList() {
  const list = $('#fleet-list');
  const sorted = [...allVessels].sort((a, b) => {
    const sa = SEVERITY_ORDER.indexOf(a.severity);
    const sb = SEVERITY_ORDER.indexOf(b.severity);
    if (sa !== sb) return sa - sb;
    return a.name.localeCompare(b.name);
  });
  const term = searchTerm.trim().toLowerCase();
  const filtered = sorted.filter((v) => {
    if (term) {
      const hay = `${v.name} ${v.imo || ''} ${v.mmsi || ''} ${v.flag || ''} ${v.operator || ''}`.toLowerCase();
      if (!hay.includes(term)) return false;
    }
    if (activeFilter === 'risky') {
      return ['CRITICAL', 'SUSPICIOUS', 'WATCH'].includes(v.severity);
    }
    if (activeFilter === 'tracked') {
      return v.last_position && v.last_position.lat != null;
    }
    if (activeFilter === 'mpa') {
      return (v.current_zones || []).some((z) => z.startsWith('MPA-'));
    }
    return true;
  });

  $('#fleet-count').textContent = `${filtered.length} / ${allVessels.length}`;

  list.innerHTML = filtered.map((v) => {
    const sev = v.severity || 'UNKNOWN';
    const sub = v.last_position
      ? `${v.last_position.lat.toFixed(2)}, ${v.last_position.lon.toFixed(2)} · ${fmtTsHM(v.last_position.ts)}`
      : (v.imo ? `IMO ${v.imo}` : (v.mmsi ? `MMSI ${v.mmsi}` : '—'));
    const ownerBadge = v.ownership_pending
      ? '<span class="fleet__owner-pending" title="Beneficial owner not publicly verified">owner?</span>'
      : '';
    return `
      <li class="fleet__row fleet__row--${sev} ${activeSlug === v.slug ? 'fleet__row--active' : ''}" data-slug="${escapeHtml(v.slug)}">
        <span class="fleet__flag" title="${escapeHtml(flagName(v.flag))}">${flagImg(v.flag, 18)}</span>
        <div style="min-width:0">
          <div class="fleet__name">
            <span class="fleet__pulse fleet__pulse--${sev}"></span>${escapeHtml(v.name)}${ownerBadge}
          </div>
          <div class="fleet__sub">${escapeHtml(sub)}</div>
        </div>
        <span class="fleet__sev tag tag--${sev}">${sev}</span>
      </li>`;
  }).join('');

  list.querySelectorAll('.fleet__row').forEach((row) => {
    row.addEventListener('click', () => {
      const slug = row.dataset.slug;
      const v = allVessels.find((x) => x.slug === slug);
      openDetail(slug);
      if (v && v.last_position) {
        map.flyTo({ center: [v.last_position.lon, v.last_position.lat], zoom: Math.max(map.getZoom(), 5.5), speed: 1.4 });
      }
    });
  });
}

// ---------- Detail panel ----------------------------------------------

async function openDetail(slug) {
  activeSlug = slug;
  $('#detail-panel').hidden = false;
  renderFleetList();
  await renderDetail(slug);
}

async function renderDetail(slug) {
  let data;
  try {
    data = await api(`/api/vessels/${slug}`);
  } catch (err) { console.error(err); return; }
  const s = data.summary;
  const flag = flagImg(s.flag, 22);
  $('#detail-name').innerHTML = `
    <span class="flag-emoji" title="${escapeHtml(flagName(s.flag))}">${flag}</span>
    <span>${escapeHtml(s.name)}</span>
    ${tag(s.severity)}
  `;
  $('#detail-meta').textContent =
    `${flagName(s.flag)} (${s.flag || '—'}) · IMO ${s.imo || '—'} · MMSI ${s.mmsi || '—'}`;

  // Hero: three top stats
  const last = s.last_position;
  const sog = last && last.sog != null ? `${(+last.sog).toFixed(1)} kn` : '—';
  const heroLastSeen = s.last_seen ? fmtTsHM(s.last_seen) : '—';
  const zones = (s.current_zones || []).length;
  $('#detail-hero').innerHTML = `
    <div class="stat"><div class="stat__label">Last seen</div><div class="stat__value">${heroLastSeen}</div></div>
    <div class="stat"><div class="stat__label">SOG</div><div class="stat__value">${sog}</div></div>
    <div class="stat"><div class="stat__label">Zones</div><div class="stat__value">${zones}</div></div>
  `;

  // Identity tab
  const ident = data.profile?.identity || s;
  const zonesNow = (s.current_zones || []).join(', ') || '—';
  const op = ident.operator || s.operator;
  const owner = ident.registered_owner || s.registered_owner || '—';
  const opCell = s.ownership_pending
    ? `${escapeHtml(op)} <span class="fleet__owner-pending" title="Beneficial owner not publicly verified">pending</span>`
    : escapeHtml(op);
  const ownerCell = s.ownership_pending && (!owner || /^tbd$/i.test(owner))
    ? '<span class="fleet__owner-pending" title="Beneficial owner not publicly verified">research pending</span>'
    : escapeHtml(owner);
  $('#tab-identity').innerHTML = `
    <dl class="kv">
      <dt>Operator</dt><dd>${opCell}</dd>
      <dt>Reg. owner</dt><dd>${ownerCell}</dd>
      <dt>Type</dt><dd>${escapeHtml(ident.vessel_type || s.vessel_type || '—')}</dd>
      <dt>Length</dt><dd>${ident.length_m ? ident.length_m + ' m' : '—'}</dd>
      <dt>Built</dt><dd>${ident.built || '—'}</dd>
      <dt>Status</dt><dd>${escapeHtml(ident.status || '—')}</dd>
      <dt>Flag state</dt><dd>${flag} ${escapeHtml(flagName(s.flag))}</dd>
      <dt>Zones now</dt><dd>${escapeHtml(zonesNow)}</dd>
      <dt>Last seen</dt><dd>${fmtTs(s.last_seen)}</dd>
      ${last ? `<dt>Last position</dt><dd>${last.lat?.toFixed(3)}, ${last.lon?.toFixed(3)}</dd>` : ''}
    </dl>
    ${ident.notes ? `<div class="section-title">Notes</div><div style="font-size:12px;line-height:1.45">${escapeHtml(ident.notes)}</div>` : ''}
  `;

  // Activity tab
  const act = data.profile?.activity || {};
  const risk = data.profile?.risk || {};
  const indicators = risk.indicators || [];
  const indicatorClass = (i) => {
    const s = i.toLowerCase();
    if (s.includes('iuu') || s.includes('sanction') || s.includes('mpa')) return 'high';
    if (s.includes('shutdown') || s.includes('encounter') || s.includes('loitering')) return 'med';
    return '';
  };
  const watchHits = (risk.watchlist_hits || []);

  // Severity scoring trace — externalized rules so we can answer "why?" honestly.
  const scoring = data.profile?.scoring;
  const scoreBlock = scoring && scoring.trace?.length
    ? `<details class="scoring">
         <summary><span class="scoring__sev tag tag--${scoring.severity}">${scoring.severity}</span>
           score ${scoring.score} · <span class="scoring__why">why?</span>
           <span class="scoring__rules">rules v${escapeHtml(scoring.rules_version || '?')}</span></summary>
         <ul class="scoring__list">
           ${scoring.trace.map((t) => `
             <li class="scoring__item ${t.critical ? 'scoring__item--crit' : ''}">
               <span class="scoring__points">${t.critical ? 'CRIT' : '+' + t.score}</span>
               <span class="scoring__reason">${escapeHtml(t.reason)}</span>
               <span class="scoring__id">${escapeHtml(t.id)}</span>
             </li>`).join('')}
         </ul>
       </details>`
    : '';

  const encounters = act.encounters || [];
  const reeferHits = risk.reefer_hits || [];
  const encounterBlock = encounters.length
    ? `<div class="section-title">Encounters & counterparties</div>
       <div class="event-list">${encounters.slice(0, 10).map((e) => {
         const cp = e.counterparty;
         const m = e.reefer_match;
         const cpTitle = cp
           ? `${escapeHtml(cp.name || cp.id || 'unidentified counterparty')}${cp.imo ? ' · IMO ' + escapeHtml(cp.imo) : ''}${cp.flag ? ' · ' + escapeHtml(cp.flag) : ''}`
           : 'Counterparty not exposed by GFW';
         const mTag = m
           ? `<span class="reefer-tag" title="${escapeHtml(m.operator || '')}">REEFER · ${escapeHtml(m.matched_field)}</span>`
           : '';
         return `
           <div class="event">
             <div class="event__ts">${fmtTsShort(e.start)}</div>
             <div>
               <div class="event__type">${mTag}${cpTitle}</div>
               <div class="event__detail">
                 ${e.lat?.toFixed?.(2) ?? '—'}, ${e.lon?.toFixed?.(2) ?? '—'}
                 ${m ? ' · likely transshipment with ' + escapeHtml(m.operator || m.name) : ''}
               </div>
             </div>
           </div>`;
       }).join('')}</div>
       ${encounters.length > 10 ? `<div class="empty">…${encounters.length - 10} more encounters not shown</div>` : ''}`
    : '';

  $('#tab-activity').innerHTML = `
    <div class="metrics">
      <div class="metric"><div class="metric__label">Fishing hours (90d)</div><div class="metric__value">${act.fishing_hours ?? '—'}</div></div>
      <div class="metric"><div class="metric__label">Encounters</div><div class="metric__value">${act.encounter_count ?? '—'}</div></div>
      <div class="metric"><div class="metric__label">Loitering</div><div class="metric__value">${act.loitering_count ?? '—'}</div></div>
      <div class="metric"><div class="metric__label">AIS gaps</div><div class="metric__value">${risk.ais_gaps_total ?? '—'}</div></div>
      <div class="metric ${reeferHits.length ? 'metric--hot' : ''}"><div class="metric__label">Reefer encounters</div><div class="metric__value">${act.reefer_encounter_count ?? 0}</div></div>
    </div>
    ${scoreBlock}
    <div class="section-title">Risk indicators</div>
    ${indicators.length
      ? `<ul class="indicator-list">${indicators.map((i) => `<li class="${indicatorClass(i)}">${escapeHtml(i)}</li>`).join('')}</ul>`
      : `<div class="empty">No flags from the offline scoring</div>`}
    ${watchHits.length
      ? `<div class="section-title">Watchlist hits</div>
         <ul class="indicator-list">${watchHits.map((h) => `<li class="high">${escapeHtml(h.list)} · ${escapeHtml(h.reason || '')}</li>`).join('')}</ul>`
      : ''}
    ${encounterBlock}
  `;

  // Alerts tab — AIS gap alerts from the GFW profile
  const alerts = data.profile?.alerts || [];
  $('#tab-alerts').innerHTML = alerts.length
    ? `<div class="event-list">${alerts.map((a) => `
        <div class="event">
          <div class="event__ts">${fmtTsShort(a.start)}</div>
          <div>
            <div class="event__type">${tag(a.severity)} GAP · ${a.duration_hours.toFixed(1)}h</div>
            <div class="event__detail">
              ${a.start_lat?.toFixed(2) ?? '—'}, ${a.start_lon?.toFixed(2) ?? '—'} → ${a.end_lat?.toFixed(2) ?? '—'}, ${a.end_lon?.toFixed(2) ?? '—'}
              ${a.zones_entered?.length ? `<br/>zones: ${escapeHtml(a.zones_entered.join(', '))}` : ''}
            </div>
          </div>
        </div>`).join('')}</div>`
    : `<div class="empty">No AIS gap alerts in the lookback window</div>`;

  // Incidents tab — curated, source-cited timeline (vessel-specific + fleet-wide).
  const incidents = data.incidents || [];
  $('#tab-incidents').innerHTML = incidents.length
    ? `<div class="event-list">${incidents.map((i) => {
        const sources = (i.source_urls || []).map((u) => {
          let host;
          try { host = new URL(u).hostname.replace(/^www\./, ''); }
          catch { host = u; }
          return `<a href="${escapeHtml(u)}" target="_blank" rel="noopener noreferrer">${escapeHtml(host)}</a>`;
        }).join(' · ');
        const scope = i.vessel_slug
          ? '<span class="incident__scope incident__scope--vessel">vessel</span>'
          : '<span class="incident__scope incident__scope--fleet">fleet-wide</span>';
        return `
          <div class="event">
            <div class="event__ts">${escapeHtml(i.date)}</div>
            <div>
              <div class="event__type">
                ${scope}
                <span class="incident__conf incident__conf--${(i.confidence || 'LOW').toLowerCase()}">${escapeHtml(i.confidence)}</span>
                ${escapeHtml(i.title)}
              </div>
              <div class="event__detail">${escapeHtml(i.summary)}</div>
              <div class="event__sources">sources: ${sources}</div>
            </div>
          </div>`;
      }).join('')}</div>`
    : `<div class="empty">No documented incidents yet · curated entries live in <code>config/incidents.json</code></div>`;

  // Event log tab
  const events = data.events || [];
  $('#tab-events').innerHTML = events.length
    ? `<div class="event-list">${events.map((e) => `
        <div class="event">
          <div class="event__ts">${fmtTsShort(e.ts)}</div>
          <div>
            <div class="event__type">${escapeHtml(e.event_type)}${e.zone_id ? ' · ' + escapeHtml(e.zone_name || e.zone_id) : ''}</div>
            <div class="event__detail">
              ${e.severity ? tag(e.severity) + ' ' : ''}
              ${e.lat != null ? `${e.lat.toFixed(2)}, ${e.lon.toFixed(2)}` : ''}
              ${e.payload?.from ? `· ${escapeHtml(e.payload.from)} → ${escapeHtml(e.payload.to)}` : ''}
            </div>
          </div>
        </div>`).join('')}</div>`
    : `<div class="empty">No live events recorded for this vessel yet</div>`;

  if (trackVisible) updateTrack(slug);
}

async function updateTrack(slug) {
  try {
    const data = await api(`/api/vessels/${slug}/track?hours=${MAX_TRACK_HOURS}`);
    if (data.points.length < 2) {
      map.getSource('tracks').setData({ type: 'FeatureCollection', features: [] });
      return;
    }
    map.getSource('tracks').setData({
      type: 'FeatureCollection',
      features: [{
        type: 'Feature',
        properties: { slug, severity: allVessels.find((v) => v.slug === slug)?.severity || 'NORMAL' },
        geometry: { type: 'LineString', coordinates: data.points.map((p) => [p.lon, p.lat]) },
      }],
    });
  } catch (err) { console.warn('track load failed', err); }
}

// ---------- Tab switching --------------------------------------------

function bindTabs() {
  $$('.tab').forEach((btn) =>
    btn.addEventListener('click', () => {
      const t = btn.dataset.tab;
      $$('.tab').forEach((b) => b.classList.toggle('tab--active', b === btn));
      $$('.tab-panel').forEach((p) =>
        p.classList.toggle('tab-panel--active', p.dataset.tab === t)
      );
    })
  );
  $('#detail-close').addEventListener('click', () => {
    $('#detail-panel').hidden = true;
    activeSlug = null;
    renderFleetList();
  });

  const closuresChip = $('#closures-chip');
  if (closuresChip) {
    closuresChip.addEventListener('click', () => {
      // Open the detail panel on the Closures tab without forcing a vessel selection.
      $('#detail-panel').hidden = false;
      $$('.tab').forEach((b) => b.classList.toggle('tab--active', b.dataset.tab === 'closures'));
      $$('.tab-panel').forEach((p) => p.classList.toggle('tab-panel--active', p.dataset.tab === 'closures'));
      renderClosuresTab();
      // If no vessel was selected, blank the header so it doesn't read like the chip belongs to a vessel.
      if (!activeSlug) {
        $('#detail-name').textContent = 'CCAMLR closures';
        $('#detail-meta').textContent = `${closuresState?.count || 0} on file · ${closuresState?.metadata?.last_updated || ''}`;
        $('#detail-hero').innerHTML = '';
      }
    });
  }
}

// ---------- Map controls ---------------------------------------------

function bindControls() {
  $$('.control-group .ctrl').forEach((btn) =>
    btn.addEventListener('click', () => {
      const target = btn.dataset.basemap;
      if (target === basemap) return;
      $$('.control-group .ctrl').forEach((b) => b.classList.toggle('ctrl--active', b === btn));
      basemap = target;
      map.setStyle(BASEMAP[target]);
      map.once('style.load', () => {
        installLayers();
        loadZones();
        renderVesselsLayer();
        if ($('#toggle-graticule').checked) {
          map.setLayoutProperty('graticule-line', 'visibility', 'visible');
        }
        if (!$('#toggle-zones').checked) {
          ['zone-fill', 'zone-outline', 'zone-outline-buffer', 'zone-outline-subarea', 'zone-outline-other', 'zone-label'].forEach((id) =>
            map.getLayer(id) && map.setLayoutProperty(id, 'visibility', 'none')
          );
        }
        if (!$('#toggle-d1mpa').checked) {
          ['penguin-buffer-fill', 'penguin-buffer-outline', 'penguin-buffer-outline-other', 'penguin-colony-dot', 'penguin-colony-label'].forEach((id) =>
            map.getLayer(id) && map.setLayoutProperty(id, 'visibility', 'none')
          );
        }
        if (!labelsVisible) {
          map.setLayoutProperty('vessels-label', 'visibility', 'none');
        }
      });
    })
  );

  $('#toggle-graticule').addEventListener('change', (e) => {
    if (!map.getLayer('graticule-line')) return;
    map.setLayoutProperty('graticule-line', 'visibility', e.target.checked ? 'visible' : 'none');
  });

  $('#toggle-zones').addEventListener('change', (e) => {
    const vis = e.target.checked ? 'visible' : 'none';
    ['zone-fill', 'zone-outline', 'zone-outline-buffer', 'zone-outline-subarea', 'zone-outline-other', 'zone-label'].forEach((id) => {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', vis);
    });
  });

  $('#toggle-d1mpa').addEventListener('change', (e) => {
    const vis = e.target.checked ? 'visible' : 'none';
    ['penguin-buffer-fill', 'penguin-buffer-outline', 'penguin-buffer-outline-other', 'penguin-colony-dot', 'penguin-colony-label'].forEach((id) => {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', vis);
    });
  });

  $('#toggle-tracks').addEventListener('change', (e) => {
    trackVisible = e.target.checked;
    if (!map.getLayer('track-line')) return;
    map.setLayoutProperty('track-line', 'visibility', trackVisible ? 'visible' : 'none');
    if (trackVisible && activeSlug) updateTrack(activeSlug);
  });

  $('#toggle-labels').addEventListener('change', (e) => {
    labelsVisible = e.target.checked;
    if (map.getLayer('vessels-label')) {
      map.setLayoutProperty('vessels-label', 'visibility', labelsVisible ? 'visible' : 'none');
    }
  });

  // Search + filter
  $('#fleet-search').addEventListener('input', (e) => {
    searchTerm = e.target.value;
    renderFleetList();
  });
  $('#fleet-filters').addEventListener('click', (e) => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    activeFilter = btn.dataset.filter;
    $$('#fleet-filters .chip').forEach((c) => c.classList.toggle('chip--active', c === btn));
    renderFleetList();
  });

  // Collapse buttons
  $$('.panel__collapse').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.collapse;
      const panel = document.getElementById(id);
      if (!panel) return;
      panel.classList.toggle('panel--collapsed');
      btn.textContent = panel.classList.contains('panel--collapsed') ? '+' : '−';
    });
  });
}

// ---------- Boot ------------------------------------------------------

document.addEventListener('DOMContentLoaded', () => {
  bindTabs();
  bindControls();
  initMap();
});
