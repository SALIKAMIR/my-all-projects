# Packaging Building Studio

`npm run package:building-studio` produces `building-studio-package.zip` in the
repository root.

## Included

- `building-studio/src/**` — all studio source, styles and tests.
- `building-studio/docs/**` — architecture, contract, development, packaging.
- `building-studio/README.md`, `package.json`, `tsconfig.json`.
- `BUILDING-STUDIO-DEPENDENCIES.md` — the external application dependencies the
  module expects (API client, UI primitives, auth store, formatting).

## Excluded

- `node_modules`, `.data`, `dist`, `.env*`, `*.log`, `.freebuff`, `.git`.
- Main application source other than the generated dependency list.
- Any runtime database, backup or secret material.

## Verifying the package

```bash
unzip -l building-studio-package.zip
```

The archive contains only the studio folder and the dependency manifest. Secrets
are never inside `building-studio/`; do not add an `.env` file to it.
