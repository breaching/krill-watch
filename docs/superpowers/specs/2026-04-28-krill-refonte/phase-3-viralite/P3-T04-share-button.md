---
id: P3-T04
phase: 3
wave: 1
title: <ShareButton> composant + intent URLs
status: completed
owner: alpha
depends_on: []
parallelizable_with: [P3-T02, P3-T03]
files_owned:
  - web/components/share/ShareButton.tsx
  - web/components/share/ShareMenu.tsx
  - web/components/share/CopyLinkButton.tsx
  - web/lib/share-urls.ts
files_read:
  - web/components/ui/index.ts
  - web/lib/i18n.ts
estimated_hours: 6
---

# P3-T04 · `<ShareButton>` composant + intent URLs

## Contexte

Pour rendre le partage frictionless, on a besoin d'un composant `<ShareButton>` qui :
- Affiche un menu avec : Copy link / Tweet / Bluesky / Mastodon / Download OG image.
- Pré-remplit chaque intent avec une copy contextualisée selon le type de contenu (incident / vessel / campaign).
- A11y, mobile-friendly, fonctionne sans JS pour le copy-link basique.

## Deliverable

Composant `<ShareButton>` réutilisable, intégrable sur :
- `/incident/[slug]` (par P3-T02)
- `/vessels/[slug]` (par P3-T08)
- `/campagnes/[slug]` (par P3-T08)

## Spec détaillée

### `web/lib/share-urls.ts`

```ts
type ShareContext = {
  type: 'incident' | 'vessel' | 'campaign';
  slug: string;
  url: string;                  // canonical URL of the content
  title: string;                // pre-formatted, ready to be shared
  hashtags?: string[];          // ['krillwatch', 'OSINT']
};

export function tweetIntent(ctx: ShareContext): string;
// returns https://twitter.com/intent/tweet?text=...&url=...&hashtags=...

export function blueskyIntent(ctx: ShareContext): string;
// returns https://bsky.app/intent/compose?text=...

export function mastodonIntent(ctx: ShareContext, instanceUrl?: string): string;
// returns https://<instance>/share?text=...

export function ogImageUrl(ctx: ShareContext): string;
// returns /api/og/<type>/<slug>
```

Templates de title (FR/EN) :
- incident : `"⚠ {vessel} entered {zone} — krill-watch tracking #IUUfishing"`
- vessel : `"📡 {vessel} ({flag}) — full dossier on krill-watch"`
- campaign : `"🌊 Campaign tracker: {name} — krill-watch by CPWF"`

### `web/components/share/ShareButton.tsx`

```tsx
type Props = {
  context: ShareContext;
  variant?: 'primary' | 'ghost';
  locale: 'fr' | 'en';
};
```

Comportement :
- Click → ouvre `<ShareMenu>` (popover ou modal selon viewport).
- Mobile : `navigator.share()` natif si supporté (Web Share API), fallback sur menu.
- Desktop : menu avec icônes Twitter/Bluesky/Mastodon/Copy/Download.

### `web/components/share/ShareMenu.tsx`

```tsx
type Props = { context: ShareContext; onClose: () => void; locale: 'fr' | 'en' };
```

Liste verticale de boutons :
- 🐦 Tweet → opens tweetIntent in new tab
- 🦋 Bluesky → opens blueskyIntent in new tab
- 🐘 Mastodon → prompt instance, then opens
- 📋 Copy link → copies `context.url` to clipboard
- 🖼 Download image → downloads `ogImageUrl(context)` as `<slug>.png`

A11y : `<dialog>` natif si possible, ou `role="menu"` avec keyboard nav (↑↓ Enter Esc).

### `web/components/share/CopyLinkButton.tsx`

Composant standalone si on ne veut que copy-link (sans menu). Click → copy → toast "Lien copié" / "Link copied".

## Verification

```bash
npm --prefix web run typecheck
```

Tests manuels (avec un faux `context` mocké) :
1. Click → menu ouvre avec 5 options.
2. Click "Tweet" → ouvre Twitter compose en nouvel onglet, texte pré-rempli.
3. Click "Copy link" → toast confirmation, clipboard contient l'URL.
4. Click "Download image" → fichier `<slug>.png` se télécharge.
5. Mobile (DevTools) → bouton appelle `navigator.share()` directement.
6. Tab clavier → focus arrive, ↑↓ navigue, Esc ferme.

## Cross-task notes

- Le bouton est intégré dans P3-T02 (incident page) directement (P3-T02 importe `<ShareButton>`).
- Pour `/vessels/[slug]` et `/campagnes/[slug]`, l'intégration est faite par P3-T08 (la tâche checkpoint qui a accès à ces fichiers).
