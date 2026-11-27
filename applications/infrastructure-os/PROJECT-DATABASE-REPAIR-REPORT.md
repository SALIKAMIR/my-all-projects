# Project and database repair report

Date: 20 November 2026.

## Active database

- Type: PGlite locally; PostgreSQL through `DATABASE_URL` in production.
- Status: healthy.
- Migrations: 17.
- API: `http://127.0.0.1:4000`.

## Incident

PGlite stopped with:

```text
PANIC: could not locate a valid checkpoint record at 0/1CD95B8
```

Recovery preserved `.data/pglite-pre-recovery-20261120-175228`, used PostgreSQL 17.6 `pg_resetwal`, verified 17 migrations and existing records, then swapped the recovered directory back. No tables or user records were reset or reseeded.

## Project CRUD verification

- Created `QA-180630` with Maharashtra, Pune, PIN 411045 and a GSTIN.
- Read the project and patched its name and budget to 17300000.
- Created a building, floor and drawing under it.
- Saved a 7-object drawing and synced 7 model elements.
- Restarted the API.
- Verified project, budget, state, PIN, building, floor, drawing, 7 elements, sync status and wardrobe dimensions after restart.
- Archived the QA project after verification; its rows remain.

## Project workflow

- Global project context exists in Building Studio.
- Project selection is available from Studio pages.
- Changing project while a drawing is open exits the drawing route.
- Six showcase projects were renamed to the requested showcase identities while preserving their IDs.

## Remaining defects

- Restore from the UI was not exercised.
- Autosave followed by a full browser refresh was not exercised.
- Component-preview camera gestures were not exhaustively tested.
