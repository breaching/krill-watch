/**
 * Map / satellite basemap toggle. Extracted from FleetMap.tsx so the live
 * tracker can reuse the same persisted preference (`krillMapStyle` in
 * localStorage) and the same control look-and-feel.
 *
 * The control itself is position-agnostic; callers pass the result of
 * pickControlPosition() (or a fixed string) to map.addControl() to choose
 * placement. On mobile the toggle goes bottom-left so it avoids the thumb
 * collision with the navigation control in the top-right.
 */

import type { IControl } from "maplibre-gl";

export type StyleMode = "map" | "satellite";

export const STYLE_KEY = "krillMapStyle";

export function getInitialStyle(): StyleMode {
  if (typeof window === "undefined") return "map";
  try {
    const saved = window.localStorage.getItem(STYLE_KEY);
    return saved === "satellite" ? "satellite" : "map";
  } catch {
    return "map";
  }
}

export function persistStyle(mode: StyleMode): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STYLE_KEY, mode);
  } catch {
    // private mode / quota — silently ignore
  }
}

export type StyleToggleOptions = {
  initialMode: StyleMode;
  onToggle: (next: StyleMode) => void;
  locale: "fr" | "en";
};

export function makeStyleToggleControl(opts: StyleToggleOptions): IControl {
  let current: StyleMode = opts.initialMode;
  let container: HTMLDivElement | null = null;
  let button: HTMLButtonElement | null = null;

  const labels = opts.locale === "fr"
    ? { map: "Vue carte", satellite: "Vue satellite" }
    : { map: "Map view", satellite: "Satellite view" };

  const render = () => {
    if (!button) return;
    const next: StyleMode = current === "map" ? "satellite" : "map";
    button.textContent = next === "satellite" ? "🛰" : "🗺";
    button.title = labels[next];
    button.setAttribute("aria-label", labels[next]);
    button.setAttribute("aria-pressed", current === "satellite" ? "true" : "false");
  };

  return {
    onAdd() {
      container = document.createElement("div");
      container.className = "maplibregl-ctrl maplibregl-ctrl-group";

      button = document.createElement("button");
      button.type = "button";
      button.style.fontSize = "18px";
      button.style.lineHeight = "1";
      button.addEventListener("click", () => {
        current = current === "map" ? "satellite" : "map";
        persistStyle(current);
        opts.onToggle(current);
        render();
      });
      container.appendChild(button);

      render();
      return container;
    },
    onRemove() {
      if (container?.parentNode) container.parentNode.removeChild(container);
      container = null;
      button = null;
    },
  };
}

/**
 * Mobile-aware control placement. Top-right collides with thumb reach on
 * narrow screens, so we put the toggle bottom-left where it can't conflict
 * with NavigationControl (top-right) or scale (bottom-right).
 */
export function pickControlPosition(): "top-right" | "bottom-left" {
  if (typeof window === "undefined") return "top-right";
  return window.innerWidth >= 768 ? "top-right" : "bottom-left";
}

/**
 * Localise the post-mount NavigationControl tooltips. MapLibre's built-in
 * locale option requires the full key catalogue to be present; we just want
 * to flip ``Zoom in`` / ``Zoom out`` for the FR build, so we patch the two
 * buttons directly. No-op when the map element doesn't carry the controls
 * yet (or when the locale is ``en`` — the default labels are already EN).
 */
export function localizeNavigationControl(
  mapContainer: HTMLElement,
  locale: "fr" | "en",
): void {
  if (locale !== "fr") return;
  const zin = mapContainer.querySelector<HTMLButtonElement>(".maplibregl-ctrl-zoom-in");
  const zout = mapContainer.querySelector<HTMLButtonElement>(".maplibregl-ctrl-zoom-out");
  if (zin) {
    zin.title = "Zoom avant";
    zin.setAttribute("aria-label", "Zoom avant");
  }
  if (zout) {
    zout.title = "Zoom arrière";
    zout.setAttribute("aria-label", "Zoom arrière");
  }
}
