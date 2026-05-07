# Screenshots

The PNGs in `docs/screenshots/` feed the README. Refresh them whenever the UI changes.

## Capture

`npm run dev` must be running (API on :8000, UI on :3000).

```bash
cd web
node scripts/capture-readme-screenshots.mjs
```

The script lives at [`web/scripts/capture-readme-screenshots.mjs`](../web/scripts/capture-readme-screenshots.mjs). It uses the Playwright Chromium binary already pulled by `web/` and writes PNGs to `docs/screenshots/`.

## What gets captured

| Slug | URL | Notes |
|---|---|---|
| `landing-fr` | `/fr` | Full page. Banner, hero, sources, video, missions, method, footer. |
| `landing-en` | `/en` | Full page. English copy. |
| `campaign-krill` | `/fr/campagnes/krill` | Full page. Legal frame, video, fleet, timeline, calendar, sources. |
| `vessels` | `/fr/vessels` | Above the fold. Fleet roster and map. |
| `live-tracker` | `/fr/live` | Above the fold. Filter panel and MapLibre map. |
| `transhipments` | `/fr/transhipments` | Above the fold. Filters and tier list. |
| `about` | `/fr/about` | Full page. Project description and glossary. |

## Settings

- Viewport 1440 by 900, device scale factor 2 for crisp text on Retina.
- Dark colour scheme.
- YouTube iframes are blanked to a flat dark colour so the layout is captured without third-party loading spinners.
- Pulsing animations are paused.

## Custom base URL

Useful for capturing a deployed environment.

```bash
SCREENSHOT_BASE_URL=https://krill-free.org node scripts/capture-readme-screenshots.mjs
```

## Commit policy

Regenerate, eyeball the diff, commit the PNGs in the same PR as the UI change. Don't ship a UI change without the matching screenshot refresh.
