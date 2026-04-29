---
id: P3-T06
phase: 3
wave: 2
title: Route /digest/[isoweek] — exposition du HTML existant
status: completed
owner: alpha
depends_on: []
parallelizable_with: [P3-T05, P3-T07]
files_owned:
  - web/app/[locale]/digest/page.tsx
  - web/app/[locale]/digest/[isoweek]/page.tsx
  - web/lib/digests.ts
files_read:
  - output/transhipments_*.html
  - templates/transhipment_review.html.j2
  - server/api/digests.py
estimated_hours: 4
---

# P3-T06 · Route digest hebdo

## Contexte

Le pipeline `python main.py --mode transhipment-review --since 7d` génère déjà un fichier HTML statique chaque semaine dans `output/transhipments_<YYYY>-W<WW>.html`. Cette tâche **expose ces fichiers** via une route Next.js avec UI cohérente.

Effort très faible — c'est principalement du file-listing et de l'iframe / parse + re-render.

## Deliverable

- `/[locale]/digest` : index des digests disponibles, ordre antichronologique.
- `/[locale]/digest/<isoweek>` : un digest spécifique (ex: `2026-W17`).

## Spec détaillée

### Backend : endpoint pour lister les digests

Ajouter dans `server/api/digests.py` (nouveau ou existant) :
```python
@router.get("/api/digests")
def list_digests(limit: int = 20):
    files = sorted(glob('output/transhipments_*.html'), reverse=True)[:limit]
    return [
        { "isoweek": parse_week(f), "filename": basename(f), "size": stat(f).st_size, "generated_at": stat(f).st_mtime }
        for f in files
    ]

@router.get("/api/digests/{isoweek}")
def get_digest(isoweek: str):
    path = f"output/transhipments_{isoweek}.html"
    if not exists(path):
        raise HTTPException(404)
    with open(path) as f:
        html = f.read()
    return { "isoweek": isoweek, "html": html, "generated_at": stat(path).st_mtime }
```

Cette extension est dans `files_owned` de cette tâche (`server/api/digests.py`). Si le module n'existe pas, le créer.

### `web/lib/digests.ts`

```ts
export type DigestSummary = {
  isoweek: string;        // 2026-W17
  filename: string;
  size: number;
  generatedAt: string;
};

export async function fetchDigestList(apiBase: string, limit?: number): Promise<DigestSummary[]>;
export async function fetchDigest(apiBase: string, isoweek: string): Promise<{ html: string; generatedAt: string } | null>;
```

### `web/app/[locale]/digest/page.tsx`

Liste des digests dispos en cards :
```
2026-W17 (Apr 21–27) · 4.2 KB · generated 2026-04-28 →
2026-W16 (Apr 14–20) · 5.1 KB · generated 2026-04-21 →
```
Chaque card → `/[locale]/digest/<isoweek>`.

### `web/app/[locale]/digest/[isoweek]/page.tsx`

```tsx
export default async function Page({ params }) {
  const { isoweek } = await params;
  const digest = await fetchDigest(apiBase, isoweek);
  if (!digest) notFound();
  return (
    <article className="prose prose-invert max-w-3xl mx-auto p-6">
      <header>
        <h1>Digest hebdo · {isoweek}</h1>
        <p className="text-muted">Generated {digest.generatedAt}</p>
      </header>
      <div dangerouslySetInnerHTML={{ __html: sanitize(digest.html) }} />
    </article>
  );
}
```

`sanitize()` : utiliser `DOMPurify` ou un sanitizer côté server pour neutraliser tout JS / iframe tiers (le HTML généré par Jinja2 templates doit être safe par construction, mais defense-in-depth).

ISR avec `revalidate: 3600` (digest = 1×/semaine, 1h de cache c'est large).

## Verification

```bash
npm --prefix web run typecheck
npm --prefix web run build
```

Tests manuels :
1. Lancer un build du digest : `python main.py --mode transhipment-review --since 7d --out output/transhipments_2026-W17.html`.
2. `/fr/digest` → liste contient 2026-W17.
3. `/fr/digest/2026-W17` → contenu rendu.
4. `/fr/digest/2099-W01` → 404.
5. EN parité.

## Cross-task notes

- Si le HTML généré contient des assets relatifs (images), il faut les exposer via `/api/digests/<isoweek>/assets/*`. À documenter dans `## Cross-task notes` si le cas se présente, mais le pipeline actuel fait du standalone HTML donc probable que pas nécessaire.
