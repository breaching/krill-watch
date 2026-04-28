---
id: P1-T01
phase: 1
wave: 0
title: Design system tokens & primitives UI
status: in_progress
owner: alpha
depends_on: []
parallelizable_with: []
files_owned:
  - web/lib/tokens.ts
  - web/components/ui/Button.tsx
  - web/components/ui/Card.tsx
  - web/components/ui/Badge.tsx
  - web/components/ui/Tabs.tsx
  - web/components/ui/Drawer.tsx
  - web/components/ui/BottomSheet.tsx
  - web/components/ui/IconButton.tsx
  - web/components/ui/index.ts
files_read:
  - web/app/globals.css
  - web/tailwind.config.ts
  - web/components/SeverityBadge.tsx
  - web/components/MissionBadge.tsx
  - web/components/Flag.tsx
estimated_hours: 6
---

# P1-T01 · Design system tokens & primitives UI

## Contexte

Toutes les autres tâches de la phase 1 vont consommer des composants UI réutilisables. Cette tâche établit le **design system minimal** dont les autres tâches dépendent : tokens (colors, spacing, radius), primitives de bouton/card/badge/tabs/drawer/bottomsheet — calqués sur l'esthétique actuelle (dark + krill orange + JetBrains Mono pour labels).

La base CSS (`globals.css`) et certains composants (`SeverityBadge`, `MissionBadge`, `Flag`) existent déjà. Cette tâche ne les modifie pas — elle ajoute les primitives manquantes pour que les vagues 1-3 puissent assembler leurs surfaces sans recoder.

## Deliverable

8 composants TypeScript + un fichier de tokens, tous typés, tous accessibles (ARIA), tous compatibles avec les variables CSS définies dans `globals.css`. Index public via `web/components/ui/index.ts`.

## Spec détaillée

### `web/lib/tokens.ts`

Re-exporte les tokens utilisables côté JS (les CSS variables existent déjà — ce module sert quand on a besoin de la valeur en JS, ex: `.toGeoJSONStyle()` pour MapLibre). Structure :

```ts
export const colors = {
  bg: 'var(--color-bg)',
  surface: 'var(--color-surface)',
  border: 'var(--color-border)',
  text: 'var(--color-text)',
  textMuted: 'var(--color-text-muted)',
  accent: 'var(--color-accent)',     // krill orange #ff6b3d
  danger: 'var(--color-danger)',     // #ff3b6b
  warn: 'var(--color-warn)',         // #f5b042
  good: 'var(--color-good)',         // #2ee5a0
  info: 'var(--color-info)',         // #5ec8ff
  cpwf: 'var(--color-cpwf)',         // #ffe357
} as const;

export const severityHex = {
  CRITICAL: '#ff3b6b',
  SUSPICIOUS: '#f5b042',
  WATCH: '#c084fc',
  CPWF: '#00d1ff',
  NORMAL: '#2ee5a0',
  UNKNOWN: '#6b7a8c',
} as const;

export const radius = { sm: 4, md: 6, lg: 12, full: 9999 } as const;
```

Si une CSS variable manque dans `globals.css`, NE PAS l'ajouter dans cette tâche — noter la dans `## Cross-task notes` et utiliser la valeur fallback.

### Primitives

Toutes les primitives suivent ces règles :
- Default export = composant nommé.
- Props `className` mergée avec celles internes (helper `cn()` existe dans `web/lib/utils.ts`).
- Variants typés via union string (pas de `cva` lib externe).
- A11y : focus-visible style avec outline accent, aria-* corrects, key navigation pour Tabs/Drawer/BottomSheet.

#### `Button.tsx`
```ts
type Props = {
  variant?: 'primary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  asChild?: boolean;            // si true, render <a> ou children directement (Radix-style)
  loading?: boolean;            // affiche un spinner et disable
  children: React.ReactNode;
} & React.ButtonHTMLAttributes<HTMLButtonElement>;
```
- `primary` : background accent, text bg.
- `ghost` : transparent, border, hover surface.
- `danger` : background danger.

#### `Card.tsx`
Wrapper avec `border-[color:var(--color-border)] bg-[color:var(--color-surface)] rounded-xl`. Accepte `as` pour rendre `<a>` ou `<article>`. Sous-composants : `Card.Header`, `Card.Body`, `Card.Footer`.

#### `Badge.tsx`
Pill avec variants `tone: 'neutral' | 'danger' | 'warn' | 'good' | 'info' | 'cpwf'` et `size: 'sm' | 'md'`. Ne pas dupliquer `SeverityBadge` qui existe déjà avec sa propre logique.

#### `Tabs.tsx`
Headless tabs avec rendering : underline accent sous l'onglet actif, focus-visible. API :
```ts
<Tabs value={value} onChange={setValue}>
  <Tabs.List>
    <Tabs.Trigger value="identity">Identity</Tabs.Trigger>
    <Tabs.Trigger value="activity">Activity</Tabs.Trigger>
  </Tabs.List>
  <Tabs.Content value="identity">...</Tabs.Content>
</Tabs>
```

#### `Drawer.tsx`
Panneau qui slide depuis la droite (default) ou la gauche (prop `side="left"`). Backdrop semi-transparent. ESC pour fermer, focus trap. API minimale :
```ts
<Drawer open={open} onClose={() => setOpen(false)} side="right" width={420}>
  ...
</Drawer>
```
Implémentation : transform CSS + `aria-hidden` + portal vers `document.body`.

#### `BottomSheet.tsx`
Panneau qui remonte depuis le bas, drag handle visible, snap points (`['10vh', '50vh', '90vh']`). Mobile-first usage. Touch + souris drag. API :
```ts
<BottomSheet open={true} snapPoints={['10vh', '50vh']} initialSnap={0}>
  ...
</BottomSheet>
```

#### `IconButton.tsx`
Variante du bouton sans texte, square, pour les actions de carte (toggle satellite, fullscreen, etc). Props identiques + `aria-label` requis (TypeScript force).

### Index public

`web/components/ui/index.ts` re-exporte tout pour usage `import { Button, Card, Drawer } from '@/components/ui'`.

## Verification

```bash
cd C:/Users/sca/Desktop/KRILL
npm --prefix web run typecheck   # doit passer
```

Snippet de vérification visuelle (à coller temporairement dans `web/app/[locale]/page.tsx` pendant le dev, à retirer avant le commit final) :
```tsx
<div className="p-8 space-y-4">
  <Button variant="primary">Primary</Button>
  <Button variant="ghost">Ghost</Button>
  <Card><Card.Body>Hello</Card.Body></Card>
  <Badge tone="danger">CRITICAL</Badge>
</div>
```

Doit s'afficher cohérent avec le reste du site (couleurs, typo, radius).

## Cross-task notes

Aucune dépendance sortante. Tâche 100% autonome.

## Notes pour les tâches suivantes

- Toutes les autres tâches de phase 1 importent depuis `@/components/ui`.
- Si une primitive manque pendant les vagues 1-3, **ne pas l'ajouter ici** rétroactivement — créer la dans le `files_owned` de la tâche qui en a besoin et noter pour intégration en phase 2.
