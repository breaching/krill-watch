/**
 * Light wrapper over EventSource for the /api/stream feed. The server emits
 * `hello`, `position`, `event`, and `vessel` events; we reframe them as a
 * typed StreamEvent stream so the consumer doesn't have to know server
 * details.
 *
 * Reconnection: exponential backoff 1s → 2s → 4s → 8s → max 30s. After 5
 * consecutive failures we additionally start polling /api/positions/live
 * every 30s as a fallback so the map stays roughly current even when SSE
 * is being tunneled through a hostile proxy.
 */

export type FleetPositionUpdate = {
  mmsi: string;
  lat: number;
  lon: number;
  ts?: string | null;
  sog_knots?: number | null;
  cog_deg?: number | null;
  severity?: string;
  zones?: string[];
};

export type AmbientPositionUpdate = {
  mmsi: string;
  lat: number;
  lon: number;
  ts?: string | null;
};

export type VesselEvent = {
  ts?: string;
  vessel_slug?: string;
  vessel_name?: string;
  event_type?: string;
  zone_id?: string;
  zone_name?: string;
  severity?: string;
  lat?: number;
  lon?: number;
  payload?: Record<string, unknown>;
};

export type StreamEvent =
  | { type: "fleet_update"; positions: FleetPositionUpdate[] }
  | { type: "event"; event: VesselEvent }
  | { type: "ambient"; positions: AmbientPositionUpdate[] }
  | { type: "closures_changed" }
  | { type: "connection"; state: "connected" | "reconnecting" };

export type StreamOptions = {
  apiBase: string;
  onEvent: (e: StreamEvent) => void;
};

const POLL_INTERVAL_MS = 30_000;
const MAX_BACKOFF_MS = 30_000;
const MAX_FAILURES_BEFORE_POLLING = 5;

export function connectStream({ apiBase, onEvent }: StreamOptions): () => void {
  let cancelled = false;
  let source: EventSource | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let pollTimer: ReturnType<typeof setInterval> | null = null;
  let attempt = 0;
  let failures = 0;

  const url = `${apiBase}/api/stream`;

  const stopPolling = () => {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  };

  const startPolling = () => {
    if (pollTimer) return;
    const fetchOnce = async () => {
      try {
        const res = await fetch(`${apiBase}/api/positions/live?hours=24`, { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as {
          positions: Array<{
            mmsi: string;
            lat: number;
            lon: number;
            ts?: string;
            sog_knots?: number;
            cog_deg?: number;
          }>;
        };
        const positions: FleetPositionUpdate[] = (data.positions || []).map((p) => ({
          mmsi: p.mmsi,
          lat: p.lat,
          lon: p.lon,
          ts: p.ts ?? null,
          sog_knots: p.sog_knots ?? null,
          cog_deg: p.cog_deg ?? null,
        }));
        onEvent({ type: "fleet_update", positions });
      } catch {
        // silent - next tick retries
      }
    };
    pollTimer = setInterval(fetchOnce, POLL_INTERVAL_MS);
    fetchOnce();
  };

  const scheduleReconnect = () => {
    if (cancelled) return;
    failures += 1;
    if (failures >= MAX_FAILURES_BEFORE_POLLING) {
      startPolling();
    }
    const delay = Math.min(1000 * 2 ** attempt, MAX_BACKOFF_MS);
    attempt += 1;
    onEvent({ type: "connection", state: "reconnecting" });
    reconnectTimer = setTimeout(connect, delay);
  };

  const handleHello = () => {
    attempt = 0;
    failures = 0;
    stopPolling();
    onEvent({ type: "connection", state: "connected" });
  };

  const handlePosition = (e: MessageEvent) => {
    try {
      const p = JSON.parse(e.data) as FleetPositionUpdate;
      if (typeof p.mmsi !== "string" || typeof p.lat !== "number" || typeof p.lon !== "number") return;
      onEvent({ type: "fleet_update", positions: [p] });
    } catch {
      // malformed payload - drop silently
    }
  };

  const handleEvent = (e: MessageEvent) => {
    try {
      const ev = JSON.parse(e.data) as VesselEvent;
      onEvent({ type: "event", event: ev });
    } catch {
      // malformed payload - drop silently
    }
  };

  function connect() {
    if (cancelled) return;
    if (typeof EventSource === "undefined") {
      startPolling();
      return;
    }
    try {
      source = new EventSource(url);
    } catch {
      scheduleReconnect();
      return;
    }

    source.addEventListener("hello", handleHello);
    source.addEventListener("position", handlePosition as EventListener);
    source.addEventListener("event", handleEvent as EventListener);
    // 'vessel' kind is reserved for future status pushes from the bus; ignore for now
    source.addEventListener("vessel", () => {});

    source.onopen = () => {
      attempt = 0;
      failures = 0;
      stopPolling();
      onEvent({ type: "connection", state: "connected" });
    };

    source.onerror = () => {
      // Close + manually backoff. The browser's built-in auto-reconnect is too
      // eager (1s tight loop) and doesn't surface a reconnecting state.
      source?.close();
      source = null;
      scheduleReconnect();
    };
  }

  connect();

  return () => {
    cancelled = true;
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    stopPolling();
    source?.close();
    source = null;
  };
}
