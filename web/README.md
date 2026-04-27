# krill-free  ·  the `web/` half of krill-watch

> **Public-facing campaign site, lives at `web/` inside the [krill-watch](../) repo, deployed standalone as `krill-free.org`.**
> Built in support of the [Captain Paul Watson Foundation](https://www.paulwatsonfoundation.org/) **Krill Wars** campaign.

`krill-free` exposes the brands, retailers and decision-makers driving the industrial collapse of Antarctic krill — and gives anyone a one-click way to push back. Where the Python OSINT dashboard at the repo root is the eye on the fleet (for journalists and investigators), this Next.js site is the megaphone for the public.

---

## Why this exists

CPWF's *Operation Krill Wars* page asks supporters to "contact pharmacies and retailers" — but **does not name the brands**, does not provide pre-written letters, does not give an executive contact, and does not produce shareable assets. The page links a generic PDF.

Greenpeace UK has shown the model works: a sustained customer-email campaign made **Holland & Barrett** the first UK retailer to withdraw from the krill market in 2025 ([Oceanographic Magazine](https://oceanographicmagazine.com/news/holland-barrett-is-first-uk-retailer-to-withdraw-from-krill-market/)). The bottleneck is not motivation — it is tooling. `krill-free` is that tool.

---

## What it does

- **Brand index** — every retailer, supplement and salmon-feed company with documented Antarctic-krill exposure, with sources, parent company, status (`uses` · `supplies` · `dropped` · `free`), and krill-free alternatives.
- **Executive directory** — public-facing CEO contacts (corporate inboxes only) for pressure targets: Aker BioMarine (Matts Johansen), Reckitt/MegaRed, Costco, Carrefour, Tesco, BioMar, Skretting…
- **Composer** — pick a brand, pick an audience (supplement buyer / salmon shopper), pick a channel (email / tweet). Pre-written, fact-checked message renders in two languages. One click opens your mail client or Twitter intent.
- **Timeline** — sourced chronology of the campaign and the policy fight (CCAMLR-43 and CCAMLR-44 stalemates, 31 March 2026 Bandero confrontation, etc.).
- **Learn** — concise, sourced explanation of why krill is the keystone, why the catch is concentrated where penguins feed, and how MSC certification fails.
- **Vessels** — link out to the live `krill-watch` dashboard (the AIS / Global Fishing Watch / CCAMLR side).
- **Bilingual** — French and English, fully parallel content, locale negotiated from `Accept-Language`.

Every fact cites a public source. Every email opens in *your* mail client — no data leaves your browser, no tracking, no cookies, no analytics.

---

## Stack

- **Next.js 15** (App Router, React 19) — fully static-renderable
- **TypeScript** strict
- **Tailwind CSS v4**
- Zero database. Seed data is in [`data/`](data/) and updated via PR.
- Ships on **Vercel free tier** as static export, or anywhere that runs Node 20+.

---

## Run locally

```bash
npm install
npm run dev
# open http://localhost:3000 — redirects to /fr or /en
```

```bash
# typecheck and build
npm run typecheck
npm run build
npm start
```

---

## Deploy

### Vercel (recommended)

```bash
npx vercel link
npx vercel deploy --prod
```

The site has zero environment variables. `metadataBase` in [`app/layout.tsx`](app/layout.tsx) is set to `https://krill-free.org` — change it to your domain.

### Anywhere else

The Docker recipe is identical to any Next.js app:

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY . .
RUN npm ci && npm run build
EXPOSE 3000
CMD ["npm", "start"]
```

---

## Contributing data

Open a pull request against [`data/`](data/):

- **`brands.ts`** — add or correct a brand entry. **Every entry must cite a public source URL.**
- **`executives.ts`** — only public corporate inboxes (no personal emails).
- **`messages.ts`** — improve copy, add a language, add an audience.
- **`timeline.ts`** / **`stats.ts`** — update or correct events and figures.

The bar is *evidence*: if a fact cannot be sourced from a public URL, it does not ship.

---

## Companion project

[`krill-watch`](https://github.com/dubusalexispro/krill-watch) — the OSINT side. Live AIS tracking, Global Fishing Watch enrichment, per-vessel evidence reports, CCAMLR zone monitoring. Designed for journalists, regulators and at-sea use on Raspberry Pi + RTL-SDR.

The two projects are independent but cross-link.

---

## License

[GPL-3.0](LICENSE). Mirror it, translate it, fork it — please do.

## Credits

Independent volunteer build. Not an official CPWF property.
Sources: [Captain Paul Watson Foundation](https://www.paulwatsonfoundation.org/), [Sea Shepherd France](https://seashepherd.fr/), [Changing Markets — *Krill, Baby, Krill*](https://changingmarkets.org/report/krill-baby-krill-the-corporations-profiting-from-plundering-antarctica/), [Greenpeace](https://www.greenpeace.org/), [Mongabay](https://news.mongabay.com/), [Pulitzer Center](https://pulitzercenter.org/), [Global Fishing Watch](https://globalfishingwatch.org/), [ASOC](https://www.asoc.org/).
