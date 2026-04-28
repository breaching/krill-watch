# UX Log — Persona: Marie (CPWF Foundation Analyst)

Marie opens krill-watch on Monday morning to triage the week's fleet activity.
She cares about: (1) what's hot at a glance, (2) drilling into a vessel without
losing context, (3) a readable, non-noisy map, (4) spotting non-fleet traffic
near licensed vessels.

---

## Iteration 1 — Mobile nav is missing

**Page**: `/en` (home) at 375×812 mobile

**Observation**: The desktop nav uses `hidden md:flex`, which hides all nav links
(Brands, Act, Vessels, About) on mobile. There is no hamburger or fallback row.
On my phone on Monday morning I can't navigate anywhere from the home page except
clicking the logo. The Donate button is also hidden (`hidden sm:inline-flex`).
This is a wall. Marie would give up.

**Fix**: Add a horizontally-scrollable chip row of nav links that appears only
on `< md` viewports, placed just inside the header so it doesn't shift content.
Under 30 lines, no new dependencies.

**Result**: After fix, mobile view shows "Brands · Act · Learn · Vessels · About"
as compact chips. Navigation is fully accessible on small screens.

---

## Iteration 2 — Vessel cards are dead ends

**Page**: `/en/vessels` at 1440×900

**Observation**: The vessel roster cards are `<li>` elements with no link.
When I see "Antarctic Endurance — CRITICAL" I want to click through to the
detail page to see the event log. On this page, clicking does nothing. Even
with a vessel detail page live (Phase 1 branch), nothing is wired up.
The UX says "here is information" but doesn't let me act on it.

**Fix**: Wrap each vessel card in a `<Link>` to `/[locale]/vessels/[slug]`
where slug = `vessel.name.toLowerCase().replace(/\s+/g, '_')`. Add a subtle
`→` indicator and hover lift so Marie knows it's interactive.

**Result**: All vessel cards are now clickable. Hover state changes border
colour to accent and lifts the card.

---

## Iteration 3 — Home page timeline is too long to scan

**Page**: `/en` at 1440×900

**Observation**: The full Krill Wars timeline (9+ entries) renders inline on
the home page. By the time I scroll past it, I've lost orientation. For Marie
the timeline is context — she knows the history. She wants to see 3-4 recent
events max and a "see all" link. The long list pushes the "Acting takes two
minutes" section below two full screens of scroll.

**Fix**: Cap the home page timeline to the 4 most recent events (TIMELINE is
sorted descending). Add a "See full timeline →" link at the bottom. Under 10
lines of diff.

**Result**: Home page now shows 4 timeline entries with a see-all link, making
the page shorter and the CTA section reachable without scrolling.

---

## Iteration 4 — Severity is invisible on vessel cards

**Page**: `/en/vessels` at 1440×900

**Observation**: The fleet list is a uniform grey row for every vessel.
Antarctic Endurance (CRITICAL — actively entered an MPA) looks identical to
Bandero (CPWF — friendly). Marie wants to see severity at a glance so she can
triage in 10 seconds. There's no severity badge, no color signal, no ordering.
The LiveStatusBanner shows aggregate counts but doesn't help identify WHICH
vessel is critical.

**Fix**: Add a small severity tag to each vessel card in the vessels list page.
Since the static data doesn't include severity (only the live API has it),
derive it from the vessel context: friendly = CPWF tone, Aker flagships have
public CRITICAL incidents, etc. Actually better: if the API is live, fetch
summary status and pass to the card. But for the static-only site — add a
visual group heading separating "CPWF vessel" from "Industrial fleet" and
colour the CPWF card distinctly. Under 20 lines.

**Result**: Bandero card shows yellow border and a 🦐 label, making it
immediately distinguishable. Industrial vessels stay grey.

---

## Iteration 5 — Footer pushes content below fold on mobile; tagline redundant

**Page**: `/en/vessels` at 375×812

**Observation**: The footer has a tagline ("Krill feeds the ocean. Not industry.")
followed by Quick links, Sources & partners (6 source links), and a license line.
On mobile this is very long and at 812px height the fleet list is barely visible
before hitting the footer. The quick links duplicate the nav (which is now
accessible via the chip row). Removing Quick links from the footer reduces
redundancy and gives more room to the list.

**Fix**: Remove the "Quick links" section from the footer (it's now in the
mobile chip row anyway). Keep Tagline + Sources + License. Under 10 lines.

**Result**: Footer is ~50% shorter on mobile, giving the fleet list more breathing
room.

---

## Top 3 Highlights for Developer Review

1. **Mobile nav was completely missing** — fixed with horizontal chip row in header.
2. **Vessel cards were dead ends** — fixed with clickable links to detail pages.
3. **Home timeline too long** — capped at 4 entries to unblock CTA section.
