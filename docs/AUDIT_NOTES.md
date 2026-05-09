# krill-watch — Full UX/UI Audit (activist/journalist persona)

**Status** : All P0 + P1 + P2 + most P3 items closed in commits 9b4cf36, 8059569, then the audit P3 batch landed in commits `edc6da2`/`c1ee3be`/`954e68f`/`1099815`/`1d46577`/`7906a26` on 2026-05-04. The same 2026-05-04 sweep also caught a regression where `/en/{contribuer,legal,privacy,terms}` shipped `<html lang="fr">` because of `force-static` (closed in `0b00010` — see Resolution log entry #20). See "Resolution log" at the bottom for what shipped and where.

**Date** : 2026-04-29
**Stack tested** : FastAPI 8000 (workers AISStream OK, GFW cache 65 entries) + Next.js 15 / Turbopack 3000
**Methodology** : DOM inspection (`preview_inspect`/`preview_snapshot`/`preview_eval`), network tracing (`preview_network`), console + server log capture, HTTP smoke for all routes (fr+en), backend API probes. Real on-page interactions where possible. Screenshots unreliable on this MCP (capture cropped at ~110px regardless of viewport) — falling back to DOM evidence per Claude Preview docs which prefer snapshot/inspect anyway.

**Persona** : journaliste d'investigation maritime préparant un dossier IUU/krill. Priorités : crédibilité des données, drill-down enquête, traçabilité des sources, partage, bilinguisme, tip-line pour sources.

**Verdict global** : **excellent foundation** with serious editorial maturity (real sources, NGO citation, OG production-grade) but **5 categories of bugs** prevent the "all features perfectly functional" criterion the user demanded. None of them break core OSINT, but several damage credibility for a journalist or hurt screen-reader/SEO.

---

## Per-page audit

### 1. Home `/en` & `/fr`
**Verdict : ✅ Functional, ⚠ i18n leaks**

✅ Hero hook journalistique solide : "3 industrial trawlers inside protected Antarctic waters." (EN) / "3 chalutiers industriels en zone protégée antarctique." (FR)
✅ Compteurs sévérité (1 CRITICAL · 3 SUSPICIOUS · 5 ON WATCH) cohérents avec `/api/stats`
✅ Live krill-watch summary card (11 vessels tracked, 1 CRITICAL, 0 in MPA, "1d ago")
✅ Active alerts list affiche vrais vaisseaux : Antarctic Endurance NOR/CRITICAL/CCAMLR-48.1, Antarctic Sea NOR/SUSPICIOUS, Sae In Leader KOR/SUSPICIOUS
✅ MPA acronym + `<abbr title="…">` tooltip définition
✅ 4 campagnes liées avec card editorial
✅ Section "Method and limits" (Collect/Detect/Publish) — transparency
✅ Footer cite : CCAMLR, Global Fishing Watch, AISStream, Equasis (sources)
✅ CPWF donate CTA avec UTM tracking
✅ 0 console error / 0 failed network / 0 server error sur /
✅ Mobile 375px : nav 2 lignes propre, 0 overflow horizontal

🐛 **`<html lang="fr">` sur la page /en** — accessibilité screen reader / SEO
🐛 **`<title>` en français sur /en** : "krill-free — exposez l'industrie du krill antarctique"
🐛 **`<meta name="description">` en français sur /en**
🐛 **Aucun `<link rel="alternate" hreflang>`** (README "Hreflang fr↔en across the whole site" → faux)
🐛 **`<meta property="og:image">` absent** sur /en home (présent sur incident page)
🐛 **`<meta property="og:locale">` absent**
⚠ `/contribuer`, `/digest`, `/live` invisibles depuis nav et footer — un visiteur casual ne saura pas qu'on peut soumettre un tip ou consulter les digests
⚠ Quelques mots EN qui leakent en FR : "tracker", "Fishing"

### 2. Catalogue `/vessels`
**Verdict : ✅ Functional, ⚠ mission grouping affaiblit l'éditorial campagne**

✅ 16 vaisseaux affichés en 3 sections : KRILL FISHING (CCAMLR) ×7, COMMERCIAL WHALING (IWC SANCTUARIES) ×3, IUU FISHING ×6
✅ Toggle "SHOW AMBIENT TRAFFIC" (UX investigator, contexte third-party AIS)
✅ Fleet map MapLibre 982×478 chargée, contrôles zoom/rotate/satellite
✅ Cartes vaisseaux riches : flag icon, opérateur, IMO, build year, descriptifs éditoriaux (GFW fishing hours, refit history, confrontations Bandero du 31 mars 2026)
✅ M/V Bandero (CPWF intervention vessel) inclus avec badge CPWF
✅ FR identique structure ; HTTP 200 sur fr+en

⚠ **Galápagos et West Africa fusionnés sous "IUU FISHING"** — alors que home + campagnes + README les présentent comme campagnes distinctes. Un journaliste cherchant "la flotte Galápagos" doit lire les sublines (3 squid jiggers CN) et identifier West Africa (3 super-trawlers : 2 CN + 1 RU) à travers les descriptifs. Reorganisation par 4 sous-sections recommandée pour cohérence éditoriale.

### 3. Vessel detail `/vessels/{slug}`
**Verdict : ⚠ Excellent contenu, MAIS bugs React critiques**

✅ Header complet : flag, nom, opérateur, IMO 9827891, MMSI 257400000, flag NOR, severity CRITICAL, zone CCAMLR-48.1, bouton SHARE
✅ 30-DAY HISTORY map (CARTO Dark Matter d'après attribution incident page)
✅ Time scrubber tabs **24 H / 7 D / 30 D / 90 D** + playback **▶ 1× / 10× / 100× / 1000×** — outil sérieux pour visualiser une route
✅ Event log filtré (All / Zone entered / Severity changed) — 2 events Antarctic Endurance : ZONE_ENTERED CCAMLR-48.1 (27 Apr 22:29) + SEVERITY_CHANGED (28 Apr 04:29)
✅ LAST POSITION : -53.9600°, -36.7160° / 28 Apr 2026, 08:29 UTC + lien external **MarineTraffic** (cross-verification)
✅ DOCUMENTED INCIDENTS (3) avec narrative + bullet points + SOURCES numérotées et liens externes :
   - "Domain 1 MPA proposal blocked at CCAMLR" → Mongabay, ASOC PDF
   - "Aker BioMarine: documented humpback / minke entanglements 2020-2024" → Sea Shepherd, Mongabay
   - "Five Chinese trawlers reported fishing past Subarea 48.1 closure" → Mongabay, ASOC
✅ Bouton SHARE → menu propre : X (Twitter), Bluesky, Mastodon, LinkedIn, Download OG image, Copy link. Hashtags `#krillwatch #OSINT` pré-remplis.
✅ FR : titres traduits (HISTORIQUE 30 JOURS, JOURNAL D'ÉVÉNEMENTS, PARTAGER, tabs J)

🐛 **CRITIQUE — Hydration mismatch sur `<TimelineScrubber>`** (EN + FR) :
   - `aria-valuemin/max/now` SSR vs client divergent ~150ms (le slider utilise `Date.now()` au render initial)
   - `width: 100%` (SSR) vs `99.9999999228395%` (client)
   - Message React : *"This won't be patched up"* → branche d'hydratation abandonnée
   - **Impact** : la barre de progression peut afficher un état serveur figé pendant ~200ms avant que le client ne reprenne. Sur prod ce sera moins visible que dev mais l'erreur subsiste.
   - **Fix** : initialiser `now` dans `useEffect` (`useState(null)` + setter au mount) ou wrapper le slider avec `'use client'` + `suppressHydrationWarning` localement.

🐛 **CRITIQUE — Duplicate React keys dans event log** (×30+ logs) :
   - Clés `1-2026-04-27T22:29:00`, `2-2026-04-28T04:29:00` dupliquées
   - Risque : React peut omettre/dupliquer un item au re-render (un journaliste pourrait manquer un événement de zone).
   - **Fix** : combiner timestamp + event_id ou un UUID unique.

🐛 **"30 j" leak FR sur /en** sous le scrubber : la version EN devrait afficher "30 d" mais le label est `j` (jours, non localisé).

🐛 **Encoding mojibake** sur titres sources backend : ex `"CCAMLR â€” D1 MPA decision"` = mojibake UTF-8 d'em-dash. Présent dans `/api/auto-incidents` → potentiellement dans `data/incidents.json` ou la chaîne d'encodage Jinja.

🐛 **Titres + body des "Documented incidents" restent en EN sur /fr** — le contenu source (incidents.json) n'a pas de variantes FR. Pour un journaliste FR, le dossier d'enquête n'est pas pleinement traduit.

### 4. Live tracker `/live`
**Verdict : ✅ Functional, ⚠ "LIVE: 0" alarmant**

✅ Sidebar SEVERITY (chips colorés CRITICAL 1, SUSPICIOUS 3, WATCH 5, CPWF 1, NORMAL 4, UNKNOWN 9 — total 23)
✅ LAYERS toggles : LAT/LON GRID, CCAMLR ZONES, PROPOSED D1MPA, 24 H TRACKS, VESSEL LABELS
✅ Search vessels + tabs ALL/AT-RISK/LIVE/IN MPA avec compteurs
✅ Liste 23 vaisseaux avec coords, age, severity badge (Antarctic Endurance CRITICAL, Sejong KOR, Sae In Leader KOR, Antarctic Endeavour CHL, Bandero CPWF, etc.)
✅ Mobile 375px : map ~373px wide, sidebar collapse 52px, 0 overflow

⚠ **Tab `LIVE: 0`** — aucun vaisseau n'a de position fraîche < 1h alors que AISStream est connecté (14 MMSIs trackés). Soit le filtre "LIVE" est trop strict (devrait être < 6h ?), soit aucun ping n'arrive — dans ce cas, **un banner "AIS feed quiet for X hours"** serait critique pour informer le journaliste qui s'attend à du temps réel.

### 5. Campaigns hub `/campagnes` + `/campagnes/{slug}`
**Verdict : ✅ Production-grade pour usage journalistique**

✅ Index : 4 hubs (krill, whaling, galapagos, west-africa) tous HTTP 200 fr+en
✅ Hub `/campagnes/krill` (test détaillé) : 6 sections — légal frame ("CCAMLR conservation measure 51-07"), tracked fleet, 90-day timeline, seasonal calendar, sources & registries, CPWF
✅ Sources externes : ccamlr.org, asoc.org, news.mongabay.com (krill section), scar.org (Scientific Committee on Antarctic Research)
✅ "Everything is publicly verifiable" — exactement le ton qu'un journaliste cite
✅ CPWF donate CTA avec UTM tracking

⚠ Page incident → "Campaign context" affiche raw markdown : `## Why krill-watch tracks this campaign` non rendu (placé dans `<p>` sans markdown parser).

### 6. Incident page `/incident/{slug}` (auto-generated)
**Verdict : ✅ Production-grade**

Test sur `2026-04-28-antarctic-endurance-zone-entered-d1mpa` (1 incident dans la DB) :

✅ H1 "Antarctic Endurance entered D1MPA"
✅ Severity CRITICAL avec tooltip ("Inside a protected area or matching a sanctions list. Requires immediate verification.")
✅ Header "PROTECTED ZONE ENTRY · DETECTED AT 2026-04-28 14:00 UTC"
✅ Vessel chip : NO · Antarctic Endurance · Score 0.83 · -53.96°, -36.72°
✅ Boutons SHARE + VIEW VESSEL → + VIEW ON LIVE TRACKER → + BACK TO LIVE TRACKER
✅ Map CARTO Dark Matter avec scale 50 nm
✅ Section "Sources for this detection" : CCAMLR + AISStream
✅ `<meta property="og:image" content="https://krill-free.org/api/og/incident/...">` ✓
✅ `<meta name="twitter:card" content="summary_large_image">` ✓

🐛 Markdown raw `## Why krill-watch tracks this campaign` non rendu sous Campaign context
⚠ **Domaine OG inconsistant** : og:image utilise `krill-free.org`, mais SHARE menu vessel utilise `krill-watch.org`. Choisir une source unique.

### 7. OG image endpoints `/api/og/{vessel|campaign|incident}/{slug}`
**Verdict : ✅ Production-grade**

✅ Tous trois retournent `200` PNG `1200×630` avec headers cache `s-maxage=3600, stale-while-revalidate=86400`
✅ **Vessel OG (Antarctic Endurance)** : NOR flag chip, "TRACKED VESSEL" tag, nom en gros sans, IMO/MMSI/flag, severity CRITICAL, zone, brand mark "KRILL-WATCH", glow rouge subtil (105 KB)
✅ **Incident OG** : CRITICAL badge + UTC timestamp, nom de l'événement en gros, vessel chip en bas-gauche avec score/coords, **radar stylisé avec target rouge** en bas-droite. Editorial design quality.
✅ Campaign OG : 1200×630 OK (visuel non vérifié en détail)

✅ `/api/og/default` rend une OG card générique 1200×630 PNG (edge runtime, cache 24 h) — utilisable comme fallback share target pour la home et les pages sans dossier dédié. Shipped 2026-05-05.

### 8. Contribute form `/contribuer`
**Verdict : ✅ Functional, ⚠ UX security communication**

✅ 4 catégories radios : Direct vessel sighting / Suspected at-sea transhipment / AIS anomaly / Other (cohérent avec backend `vessel-sighting`/`transhipment`/`ais-anomaly`/`other`)
✅ Champs : VESSEL NAME, IMO, MMSI, OBSERVATION DATE & TIME (datetime-local UTC), LATITUDE / LONGITUDE (number)
✅ Description textarea required + counter "50 more character(s) required" (excellent UX)
✅ File upload `accept="image/jpeg,image/png,image/webp,image/heic"`, limite 5 MB documentée
✅ EMAIL + NAME optionnels
✅ Truthfulness checkbox obligatoire avant submit
✅ Submit button disabled tant que validation incomplète
✅ Privacy notice présente : *"we only store what you enter. If you provide an email, it stays internal (never published). No tracking cookies, no third-party analytics."*
✅ Limits notice : *"krill-watch publishes OSINT, not verdicts. Before publication, every contribution is cross-checked against other public sources. Abusive or defamatory submissions are discarded."*
✅ Backend `/api/contributions` validation propre : 422 avec catégorie autorisée listée
✅ Proxy `/api/contribute` exige multipart/form-data (415 sinon) — propre

⚠ **Privacy notice placée après le bouton SUBMIT** — un activiste passant un tip d'une source sensible voudrait voir cette garantie AVANT de remplir. Déplacer en haut.
⚠ Pas de CAPTCHA / honeypot anti-spam visible (la checkbox de véracité aide mais n'arrête pas un bot).
⚠ Pas de lien explicite "for sensitive sources, use SecureDrop / Signal +XXX" — un journaliste passant à des sources whistleblower aimerait voir une voie offline.

### 9. Digest `/digest`
**Verdict : ✅ Empty state propre**

H1 "Weekly digests" + description + message : "No digest available yet. The first weekly publications will appear here." — pas de layout cassé. Backend `/api/digests` renvoie `{count:0, digests:[]}`.

### 10. Bilingual fr↔en parity
**Verdict : ⚠ Functional but uneven**

✅ Toutes les routes répondent 200 sur `/fr/*` et `/en/*`
✅ Severity translatée : CRITICAL → CRITIQUE, SUSPICIOUS → SUSPECT
✅ Nav traduit : Vessels → Navires, Campaigns → Campagnes, About → À propos, SHARE → PARTAGER
✅ Vessel detail FR : HISTORIQUE 30 JOURS, JOURNAL D'ÉVÉNEMENTS, INCIDENTS DOCUMENTÉS, DERNIÈRE POSITION, tabs 24H/7J/30J/90J ✓

🐛 **Le site est designed-FR-first** : sur `/en`, `<html lang="fr">`, `<title>` français, meta-desc française → chaîne d'i18n n'override pas ces props
🐛 Aucun `<link rel="alternate" hreflang>` malgré la promesse README
🐛 "ON WATCH" pas traduit en FR (devrait être "EN VEILLE" ou "SOUS SURVEILLANCE")
🐛 "30 j" (FR) sur /en au lieu de "30 d"
🐛 Body des incidents documentés reste en EN sur /fr (incidents.json mono-lang)

### 11. SSE live stream `/api/stream`
**Verdict : ✅ Functional**

✅ `event: hello\ndata: {"ts": "..."}\n\n` — protocole SSE correct, connexion ouverte ; pas d'event pendant le test (normal, rien ne s'est passé)

### 12. Console / server errors
**Verdict : ⚠ Vessel detail polluée**

✅ `/`, `/vessels`, `/live`, `/campagnes/krill`, `/contribuer`, `/digest`, `/incident/...` : 0 erreur console
✅ Server logs : 0 server-side error
🐛 `/vessels/{slug}` : hydration mismatch + duplicate keys (voir section 3)

---

## Récapitulatif bugs ordonnés par priorité

| # | Sévérité | Page | Bug | Effort fix |
|---|---|---|---|---|
| 1 | 🔴 P0 | /vessels/{slug} | Hydration mismatch TimelineScrubber (Date.now() au render) | S — `useState(null)` + setter dans `useEffect` |
| 2 | 🔴 P0 | /vessels/{slug} | Duplicate React keys event log | XS — utiliser `event.id` ou `${type}-${ts}-${idx}` |
| 3 | 🟠 P1 | /en (toutes pages) | `<html lang="fr">` au lieu de `lang="en"` | XS — `RootLayout` lire `params.locale` |
| 4 | 🟠 P1 | /en | `<title>` + `<meta description>` en français | XS — Metadata API par locale |
| 5 | 🟠 P1 | site-wide | `<link rel="alternate" hreflang>` absent | S — Metadata API `alternates.languages` |
| 6 | 🟠 P1 | /en home | `og:image` absent (présent sur incident OK) | XS — fallback default OG |
| 7 | 🟠 P1 | /en | "30 j" leak FR sous slider | XS — i18n key `units.dayShort` |
| 8 | 🟠 P1 | nav/footer | /contribuer, /digest, /live, /transhipments invisibles | XS — ajouter au footer |
| 9 | 🟡 P2 | /vessels | Galápagos + West Africa fusionnés sous "IUU FISHING" | M — split en 4 missions |
| 10 | 🟡 P2 | /incident/{slug} | Markdown `##` raw dans Campaign context | XS — `<ReactMarkdown>` ou plain text |
| 11 | 🟡 P2 | API /api/auto-incidents | Mojibake em-dash (`â€"`) dans titre source | S — fixer encoding source incidents.json |
| 12 | 🟡 P2 | /transhipments | URL absente côté front (404) malgré README | M — ajouter route + page |
| 13 | 🟡 P2 | /contribuer | Privacy notice après submit | XS — déplacer haut de page |
| 14 | 🟡 P2 | /fr vessel detail | Incidents documentés en EN | M — ajouter `title_fr`/`body_fr` à incidents.json |
| 15 | 🟢 P3 | /live | Tab "LIVE: 0" sans banner explicatif | S — ajouter "AIS quiet for Xh" |
| 16 | 🟢 P3 | /fr | "ON WATCH" non traduit | XS |
| 17 | 🟢 P3 | site | Inconsistance domaine `krill-watch.org` vs `krill-free.org` (SHARE menu vs OG) | XS |
| 18 | 🟢 P3 | /contribuer | Pas de CAPTCHA / SecureDrop alternative pour sources whistleblower | M |
| 19 | 🟢 P3 | /fr | "tracker", "Fishing" non traduits sporadiquement | XS |

**P0 (2)** : bugs React qui causent comportement instable du composant le plus utile à un journaliste (timeline d'enquête).
**P1 (6)** : régression i18n / SEO / découvrabilité — chaque pageview sur `/en` envoie `<html lang="fr">` et un `<title>` français.
**P2 (6)** : usability / éditorial.
**P3 (5)** : polish.

---

## Verdict pour le persona "activiste/journaliste"

**Tu peux préparer un dossier d'investigation avec krill-watch ? OUI**, avec ces réserves :

✅ Toutes les sources sont vérifiables externes (CCAMLR, ASOC, Mongabay, GFW, AISStream, MarineTraffic, Sea Shepherd, SCAR)
✅ Les incidents documentés ont titre + narrative + sources numérotées + liens externes
✅ Le drill-down map → vessel → incident fonctionne
✅ Les OG images sont production-grade pour partage social
✅ Le tip-line existe avec garanties privacy claires (mais mal placées)

❌ La timeline d'enquête (TimelineScrubber + event log) a des bugs React qui peuvent fausser le rendu d'événements
❌ Un lecteur francophone reçoit la version FR mais un lecteur anglophone tombe sur une page `<html lang="fr">` — confusion + impact SEO
❌ La page transhipments documentée dans le README n'existe pas côté UI (404)
❌ Pour un tip whistleblower vraiment sensible, pas de SecureDrop / Signal alternative

**Si on corrige les 2 bugs P0 + les 6 bugs P1, le produit passe de "solid foundation with rough edges" à "ship-ready for an investigative outlet to cite as primary OSINT source"**.

---

## Resolution log

| # | Bug | Status | Where |
|---|---|---|---|
| 1 | Hydration mismatch TimelineScrubber | ✅ shipped | `web/components/timeline/TimelineScrubber.tsx` — `now` stays `null` until first effect |
| 2 | Duplicate React keys event log | ✅ shipped | `web/components/vessels/EventLogWithFilters.tsx` — `key={ev.id}` |
| 3 | `<html lang="fr">` on /en | ✅ shipped (revisited — see #20 below) | `web/app/layout.tsx` derives `lang` from `x-pathname` header set in `web/middleware.ts`. NB: the lang fix only worked for dynamic pages — see entry #20 for the regression that hit `force-static` routes. |
| 4 | `<title>` + meta-desc per locale | ✅ shipped | `web/app/[locale]/layout.tsx` `META_BY_LOCALE` |
| 5 | hreflang alternates | ✅ shipped | `[locale]/layout.tsx` `alternates.languages` + per-page metadata |
| 6 | og:image fallback /en home | ✅ shipped | `[locale]/layout.tsx` openGraph.images defaults to `/api/og/campaign/krill` |
| 7 | "30 j" leak FR on /en | ✅ shipped | `TimelineScrubber.STRINGS.en.rangeLabels` localised |
| 8 | /contribuer, /digest, /live invisible | ✅ shipped | `Footer.tsx` carries all four; `Nav.tsx` now exposes `Live` (with pulse dot) + `Contribute` |
| 9 | Galápagos/West-Africa fused | ✅ shipped | `web/app/[locale]/vessels/page.tsx` — `MISSION_ORDER` renders 4 sections + i18n labels |
| 10 | Markdown `##` raw in Campaign context | ✅ shipped | `IncidentContext.tsx` strips heading via regex |
| 11 | Mojibake em-dash in incident sources | ✅ shipped | `server/store.py` migration v4 `_fix_mojibake_in_sources` (cp1252→utf-8 on detect) |
| 12 | /transhipments missing | ✅ shipped | `web/app/[locale]/transhipments/` route exists (200 in smoke) |
| 13 | Privacy notice after submit | ✅ shipped | `contribuer/page.tsx` renders `<aside>` before `<ContributionForm/>` |
| 14 | FR vessel detail incidents in EN | ✅ shipped (2026-05-01) | `Incident` model gained optional `title_fr`/`summary_fr` (Pydantic + TS); `config/incidents.json` carries FR copy for all 4 curated entries; `IncidentList` prefers locale variant and drops the `Source · EN` fallback badge when a translation is present |
| 15 | "LIVE: 0" without banner | ✅ shipped | `LiveStatsOverlay.tsx` swaps the green "LIVE" pill for a yellow "AIS FEED QUIET" + body line when freshest ping > 6 h |
| 16 | "ON WATCH" not translated | ✅ shipped | `HeroStats.tsx` LABELS.fr.watch = "SURVEILLÉES"; FleetSidebar.severities.WATCH = "Surveillé" |
| 17 | Domain inconsistency | ✅ shipped | All production URLs canonicalised on `krill-free.org` (`metadataBase`, `SITE_URL`, share URLs) |
| 18 | No CAPTCHA / SecureDrop | ⏸ deferred | Operational decision — not a code change |
| 19 | Sporadic FR untranslated | ✅ shipped (2026-05-09) | Final pass: `FleetSearchBar` "Clear search" → "Effacer la recherche" via new `clearLabel` prop wired through `FleetSidebar`; MapLibre `NavigationControl` zoom buttons localised post-mount via new `localizeNavigationControl(container, locale)` helper in `style-toggle-control.ts`, applied across `LiveTrackerMap`, `IncidentMap`, and `VesselHistoryMap`. Remaining untranslated tokens (`Global Fishing Watch`, `Marine Regions`, `CCAMLR Subarea 48.1`) are intentional — proper nouns, brand names, and official zone designations. |
| 20 | `force-static` pages on /en still ship `<html lang="fr">` | ✅ shipped (2026-05-04) | `web/app/[locale]/{contribuer,legal,privacy,terms}/page.tsx` switched from `dynamic = "force-static"` to `"force-dynamic"`. Cause: `force-static` runs `headers()` at build time when no request exists, so `langFromPath("")` defaulted to `"fr"` and was baked into the EN cache key for all four pages. Verified end-to-end: every `/en/{contribuer,legal,privacy,terms}` now responds `<html lang="en">`; FR variants unchanged. Closed in commit `0b00010`. |

Bug 11 is fixed for new writes by the workers (which already use the proper em-dash) and for stored rows by the v4 startup migration that re-encodes any value containing the classic CP1252→UTF-8 mojibake bigrams (`â€`, `Ã`, `Â`).
