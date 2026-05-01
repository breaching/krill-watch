// k6 load test for the krill-watch FastAPI backend.
//
// Why this script exists
// ----------------------
// Production runs on a 512 MB / 1 CPU fly.io machine. We do not yet know
// the SSE concurrency cap of that profile, nor whether `/api/positions/live`
// (the polled hot-path) starts to time out under press-launch traffic.
// PROD_READINESS.md item #10 calls for a measurement before the URL is
// shared publicly; this is that measurement.
//
// What it covers
// --------------
//   * /api/health       — cheap probe, sanity-check the deployment is up
//   * /api/vessels      — the public roster, served on the home page
//   * /api/positions/live — the hot-path polled by the live tracker
//   * /api/zones        — GeoJSON, served on first map load
//   * /api/incidents    — curated incident timeline (vessel detail page)
//
// Default profile
// ---------------
// Three stages mimicking a press-launch shape: ramp-up, plateau, ramp-down.
// Plateau holds 200 VUs for 30 s — that is the 'launch hour' target.
// Override with the env vars VUS / DURATION / TARGET_HOST.
//
// Thresholds
// ----------
// p(95) HTTP duration must stay under 1500 ms.
// HTTP failure rate must stay under 1 %.
// These are intentionally generous for a fly.io 512 MB tier — tighten
// after the first measurement if the headroom turns out to be larger.
//
// Usage
// -----
//   docker run --rm -i grafana/k6 run \
//     -e TARGET_HOST=https://api.krill-free.org \
//     - < scripts/loadtest.k6.js
//
//   # local stack:
//   k6 run -e TARGET_HOST=http://127.0.0.1:8000 scripts/loadtest.k6.js
//
//   # smoke (10 VUs / 30 s) — fast feedback while hacking on the API:
//   k6 run -e VUS=10 -e DURATION=30s scripts/loadtest.k6.js

import http from "k6/http";
import { check, group, sleep } from "k6";
import { Rate } from "k6/metrics";

const TARGET_HOST = __ENV.TARGET_HOST || "http://127.0.0.1:8000";
const PROFILE = __ENV.PROFILE || "press-launch";

const errorRate = new Rate("errors");

// Profile presets — pick with PROFILE=press-launch | smoke | sustained.
const PROFILES = {
  smoke: {
    stages: [
      { duration: "10s", target: 5 },
      { duration: "20s", target: 10 },
      { duration: "5s", target: 0 },
    ],
  },
  "press-launch": {
    stages: [
      { duration: "30s", target: 50 },
      { duration: "60s", target: 200 },
      { duration: "30s", target: 0 },
    ],
  },
  sustained: {
    stages: [
      { duration: "1m", target: 100 },
      { duration: "5m", target: 100 },
      { duration: "1m", target: 0 },
    ],
  },
};

const stages = PROFILES[PROFILE] || PROFILES["press-launch"];

export const options = {
  stages,
  thresholds: {
    "http_req_duration{name:vessels}": ["p(95)<1500"],
    "http_req_duration{name:live}": ["p(95)<1500"],
    "http_req_duration{name:health}": ["p(95)<500"],
    http_req_failed: ["rate<0.01"],
    errors: ["rate<0.02"],
  },
  noConnectionReuse: false,
  // Discard response bodies — these endpoints emit JSON, we only care
  // about latency and status. Saves ~30% client-side memory.
  discardResponseBodies: true,
};

export default function () {
  group("read paths", () => {
    const r1 = http.get(`${TARGET_HOST}/api/health`, {
      tags: { name: "health" },
    });
    check(r1, { "health 200": (r) => r.status === 200 }) || errorRate.add(1);

    const r2 = http.get(`${TARGET_HOST}/api/vessels`, {
      tags: { name: "vessels" },
    });
    check(r2, { "vessels 200": (r) => r.status === 200 }) || errorRate.add(1);

    const r3 = http.get(`${TARGET_HOST}/api/positions/live`, {
      tags: { name: "live" },
    });
    check(r3, { "live 200": (r) => r.status === 200 }) || errorRate.add(1);
  });

  // Less hot — once every few iterations.
  if (Math.random() < 0.3) {
    const r4 = http.get(`${TARGET_HOST}/api/zones`, {
      tags: { name: "zones" },
    });
    check(r4, { "zones 200": (r) => r.status === 200 }) || errorRate.add(1);
  }

  if (Math.random() < 0.2) {
    const r5 = http.get(
      `${TARGET_HOST}/api/incidents?vessel=antarctic_endurance`,
      { tags: { name: "incidents" } },
    );
    check(r5, { "incidents 200": (r) => r.status === 200 }) ||
      errorRate.add(1);
  }

  sleep(Math.random() * 1.5 + 0.5);
}
