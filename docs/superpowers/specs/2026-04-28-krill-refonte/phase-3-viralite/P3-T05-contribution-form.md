---
id: P3-T05
phase: 3
wave: 2
title: Formulaire contribution + storage DuckDB
status: completed
owner: alpha
depends_on: [P3-T01]
parallelizable_with: [P3-T06, P3-T07]
files_owned:
  - web/app/[locale]/contribuer/page.tsx
  - web/components/contribute/ContributionForm.tsx
  - web/components/contribute/ContributionSuccess.tsx
  - web/components/contribute/PhotoUpload.tsx
  - web/app/api/contribute/route.ts
  - server/api/contributions.py
  - server/services/contributions_store.py
  - tests/test_contributions.py
files_read:
  - server/store/duckdb_store.py
  - web/components/ui/index.ts
  - web/lib/i18n.ts
estimated_hours: 12
---

# P3-T05 · Formulaire contribution + storage

## Contexte

Permet à n'importe quel internaute (random, lanceur d'alerte non-anonyme, journaliste) de **soumettre une observation** : une photo de navire, un signalement de transhipment, un témoignage. Pas de chiffrement bout-en-bout en phase 3 (ça reste hors scope MVP, cf. design § 8) — formulaire public, modéré.

## Deliverable

Page `/[locale]/contribuer` avec formulaire fonctionnel. Soumission stockée en DuckDB. Notification (email ou Discord webhook) à un canal admin.

## Spec détaillée

### Schéma DuckDB

```sql
CREATE TABLE IF NOT EXISTS contributions (
  id VARCHAR PRIMARY KEY,                      -- UUID
  submitted_at TIMESTAMP DEFAULT now(),
  contact_email VARCHAR,                       -- nullable (optional)
  contact_name VARCHAR,                        -- nullable (optional)
  category VARCHAR NOT NULL,                   -- 'vessel-sighting' | 'transhipment' | 'ais-anomaly' | 'other'
  vessel_name VARCHAR,                         -- if known
  vessel_imo VARCHAR,                          -- if known
  vessel_mmsi VARCHAR,                         -- if known
  observed_at TIMESTAMP,
  observed_lat DOUBLE,
  observed_lon DOUBLE,
  description VARCHAR NOT NULL,                -- min 50 chars
  photo_path VARCHAR,                          -- path on disk if uploaded
  status VARCHAR DEFAULT 'pending',            -- pending | reviewed | published | rejected
  reviewer_notes VARCHAR
);
```

### `web/components/contribute/ContributionForm.tsx`

Formulaire en 3 sections collapsibles :

**1. Type de signalement** (radio group)
- 🚢 Observation directe d'un navire
- 🔄 Transbordement suspect en mer
- 📡 Anomalie AIS (coupure, identité erronée)
- 📝 Autre (témoignage, document)

**2. Détails** (champs adaptés au type)
- Type 'vessel-sighting' : nom navire (optionnel) + IMO/MMSI (optionnel) + position (lat/lon ou via map picker) + date/heure observation + photo.
- Type 'transhipment' : 2 navires + position + photo si possible.
- Type 'ais-anomaly' : navire + période + description.
- Type 'other' : description libre.

Tous les types ont :
- Description (textarea, min 50 chars).
- Email contact (optionnel) — si fourni, "On peut vous recontacter pour vérifier."
- Nom (optionnel).

**3. Soumission**
- Checkbox confirmation : "Je certifie que les informations fournies sont sincères. Je comprends que krill-watch peut publier ces données après vérification."
- Bouton submit primary.
- Loading state pendant l'envoi (multipart upload).

### `web/components/contribute/PhotoUpload.tsx`

Drag-and-drop ou file picker. Limite : 5 MB par image, formats jpg/png/webp/heic. Preview avant submit. Storage côté backend dans `data/contributions/<contribution_id>/<filename>`.

### `web/app/api/contribute/route.ts`

```ts
export async function POST(req: Request) {
  const formData = await req.formData();
  // Validate, forward to backend FastAPI /api/contributions
  // Receive response, return as-is
}
```

### `server/api/contributions.py`

```python
@router.post("/api/contributions")
async def submit_contribution(
    contribution: ContributionPayload,           # JSON body
    photo: UploadFile | None = File(None),
):
    # Validate
    # Store photo in data/contributions/<uuid>/...
    # Insert in DuckDB
    # Notify admin (Discord webhook with summary, no PII in webhook)
    # Return { id, status: 'received' }
```

Notification admin : utiliser le `KRILL_ADMIN_DISCORD_WEBHOOK` (env var) si défini. Payload simple :
```json
{
  "embeds": [{
    "title": "New contribution received",
    "description": "Category: vessel-sighting · Vessel: Antarctic Endurance · Submitted at 2026-04-28 14:00 UTC",
    "color": 16729389
  }]
}
```
**Ne pas leak l'email de soumission** dans le webhook.

### `web/components/contribute/ContributionSuccess.tsx`

Vue de remerciement : "Merci. Votre signalement a été reçu (#<short-id>). Nous le passerons en revue dans les 7 jours. Si vous avez fourni un email, nous vous recontacterons si nécessaire."

## Verification

```bash
cd C:/Users/sca/Desktop/KRILL
pytest tests/test_contributions.py -v
npm --prefix web run typecheck
npm --prefix web run build
```

Tests manuels :
1. `/fr/contribuer` → formulaire affiche.
2. Sélectionner "Observation directe" → champs adaptés visibles.
3. Soumettre sans description → erreur validation "min 50 chars".
4. Soumettre avec photo + description complète → page success, contribution en DB.
5. Vérifier `data/contributions/<uuid>/photo.jpg` existe sur disk.
6. Vérifier message Discord (si webhook configuré).
7. EN parité totale.

## Cross-task notes

- Pas d'auth requise au MVP. Si abus, ajouter rate-limiting (1 contribution / IP / 10 min) en sous-tâche.
- Hors scope phase 3 : modération UI, validation manuelle, publication automatique. Le statut `pending` reste manuel via SQL.
- Hors scope phase 3 : chiffrement bout-en-bout, soumission Tor, vérification cryptographique média (cf. design § 8).
