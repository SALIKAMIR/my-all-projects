# Product registry specification — v1

Implemented in `platform/products/` and enforced by `tooling/validation/validate-all.mjs`.

## 1. Why it exists

The product count must be data, not code. Before this phase the showcase hardcoded
`const APPS = [...]` with eleven entries and five copies of the string "11" in its markup.
Adding a product would have required editing the page, and nothing validated that a product
directory was even discoverable.

The registry replaces that with one manifest per product, one generator, and generated
artefacts that are checked in CI.

## 2. Files

| File | Authored? | Purpose |
| --- | --- | --- |
| `applications/<app>/essenziat.product.json` | **authored** | product identity, positioning, lifecycle, visibility, deployment |
| `platform/products/schema/product-manifest.schema.json` | authored | versioned JSON Schema (draft 2020-12) for the manifest |
| `platform/products/build.mjs` | authored | discovery, validation, projection, `--check` |
| `platform/products/registry.json` | generated | internal registry: everything, including source paths and commands |
| `platform/products/public-catalog.json` | generated | sanitised catalogue for the public website |
| `showcase/products.js` | generated | developer showcase projection |

Never edit a generated file. `--check` fails when one is stale.

## 3. Manifest v1

```jsonc
{
  "$schema": "../../platform/products/schema/product-manifest.schema.json",
  "manifestVersion": 1,
  "id": "luxury-hotel",              // stable, kebab-case, must exist in sync/projects.json
  "slug": "aurelle-luxury-hotel",    // URL segment for the future product page
  "name": "Aurelle Luxury Hotel Management",
  "tagline": "…",                    // ≤160 chars, shown on cards
  "description": "…",                // ≤1200 chars, product page summary
  "category": "Hospitality",         // grouping key; filters derive from data
  "industries": ["Hospitality", "Travel"],
  "brand": { "accent": "#f472b6" },  // per-product accent; no shared logo yet
  "version": "0.1.0",                // semver
  "lifecycle": "in-development",
  "visibility": { "public": true, "demoUrl": null, "documentationUrl": "…" },
  "ownership": { "team": "ESSENZIAT DIGITAL", "repository": "workspace" },
  "deployment": { "environments": ["local"], "targets": ["cloudflare-workers", "cloudflare-d1"] }
}
```

### Lifecycle states

`in-development` → `preview` → `beta` → `available` → `maintenance` → `discontinued`.

Lifecycle is a **product** state, not a verification state. Engineering verification lives in
`APPLICATION-READINESS-MATRIX.md`. A `discontinued` product cannot be public.

### Visibility

`visibility.public` is an explicit publication approval. Technical discovery never sets it.
Setting it to `false` removes the product from the public catalogue and the showcase while
keeping it in the internal registry, discoverable by tooling and CI.

## 4. What the builder derives (not authored)

| Field | Derived from |
| --- | --- |
| `runtime.kind`, `apiBasePath`, `healthPath` | `platform/integration/registry.json` |
| `database.*` | `platform/integration/registry.json` |
| `capabilities.provides/consumes/publishes` | `platform/integration/registry.json` |
| `integrationStatus`, `notes` | `platform/integration/registry.json` |
| `commands.install/build/typecheck/test/dev` | the product's own `package.json` scripts |
| `runtime.packageName` | `package.json` name |
| `runtime.entrypoints` | filesystem probe of conventional frontend/backend entry files |
| `dependencies.sharedPackages` | **scan of real imports** for `@essenziat/*` names |
| `dependencies.platformServices` | **scan of real imports** for `platform/<module>` |
| `source.workspace` | directory relative to the repository root |

Deriving dependencies from imports rather than asking authors to declare them means the
registry cannot drift from the code.

## 5. Validation rules

A build fails, with every problem listed, when:

1. `applications/*` contains a directory without `essenziat.product.json`;
2. `manifestVersion` is not `1`;
3. a required field is missing or empty, or `version` is not semver;
4. `id`/`slug` are not kebab-case, or are duplicated;
5. `id` is absent from `sync/projects.json`, or that file maps it to a different path;
6. `id` is absent from `platform/integration/registry.json`;
7. `lifecycle` is outside the six allowed states;
8. `brand.accent` is not `#rrggbb`;
9. `industries` is empty;
10. `visibility.public` is not boolean;
11. a public product lacks a tagline/description, or is discontinued;
12. `demoUrl` is not `https`;
13. the manifest looks like it contains a credential (private key, `sk_live_`, `AKIA…`).

Rule 1 is the important one: a new application cannot quietly bypass the ecosystem. It either
gets a manifest or it fails the build — and a manifest still does not publish it.

## 6. Adding a product

```bash
mkdir applications/new-product          # real source
# add applications/new-product/essenziat.product.json  (manifestVersion 1)
# add the id to sync/projects.json and platform/integration/registry.json
node platform/products/build.mjs        # validates + regenerates artefacts
node tooling/validation/validate-all.mjs
```

No website, card, filter or count needs editing. With `visibility.public: false` the product is
registered but invisible to the public catalogue.

## 7. Generated schema of the internal registry

```jsonc
{
  "schemaVersion": 1,
  "generatedFrom": "applications/*/essenziat.product.json",
  "productCount": 11,
  "products": [{
    "id", "slug", "name", "tagline", "description", "category", "industries",
    "brand", "version", "lifecycle", "visibility", "ownership",
    "source": { "workspace" },
    "runtime": { "kind", "apiBasePath", "healthPath", "packageName", "entrypoints" },
    "database": { "engine", "fallbackEngine", "binding", "scope", "ownedTables" },
    "capabilities": { "provides", "consumes", "publishes" },
    "dependencies": { "sharedPackages", "platformServices" },
    "integrationStatus",
    "commands": { "install", "build", "typecheck", "test", "dev", "ci" },
    "deployment": { "environments", "targets" },
    "notes"
  }]
}
```

`productCount` is a derived fact for tooling and reports. No public page renders it as a claim
about the company.

## 8. Products owned by another repository

`gym-management` and `school-management` live in their own git repositories and their
directories are gitignored here, so a fresh clone contains no source to discover. The builder
carries such a product forward from the committed registry when **all** of these hold:

- the workspace directory does not exist in this checkout,
- `ownership.repository` is `own`,
- the product id is not otherwise discovered.

A local checkout that does have the source always wins, because the manifest is read first and
the id is already present. `--check` therefore passes identically on a full workspace and on a
clean clone; the difference is reported, not hidden:

```
[products] 11 products registered, generated artefacts are current
  external (source in a separate repository, not in this checkout): gym-management, school-management
```

A product marked `workspace` whose directory is missing still fails: that source is supposed to
be here.

## 9. Known limits

- No JSON Schema *runtime* validator is installed; `build.mjs` enforces the same rules in
  dependency-free code so discovery works before `npm install`. The schema file exists for
  editor support and future tooling.
- Entry-point detection uses conventional paths; an unconventional layout yields `null`,
  which is reported rather than guessed.
- `deployment.environments` is declared intent, not observed state. Nothing deploys yet.
