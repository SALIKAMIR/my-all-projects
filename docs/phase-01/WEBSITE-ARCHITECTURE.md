# Website architecture

Status: **designed, not implemented**. The only public-facing artefact today is
`showcase/index.html`, a single-file developer showcase that is already registry-driven. No
company website was built in this phase, by instruction.

## 1. Principles

1. **Product count is never written in copy or code.** No "our 11 products", no fixed card grid,
   no hardcoded slug list. Everything derives from `platform/products/public-catalog.json`.
2. **Publishing is an explicit decision.** Only products with `visibility.public: true` appear.
3. **No invented facts.** No testimonials, client logos, revenue, awards or statistics until the
   company supplies verified information.
4. **Static first.** Every marketing page is pre-rendered HTML; interactivity is an island.

## 2. Recommended stack

| Concern | Choice | Why |
| --- | --- | --- |
| Site framework | Astro (static output, React islands) | content-heavy marketing site, zero JS by default, first-class SEO; React 19 already used in products so islands reuse skills |
| Styling | design tokens in `shared/ui/design-tokens` + CSS custom properties | already exists; avoids a second design system |
| Product data | `public-catalog.json`, generated in CI before build | one source of truth, validated |
| Product images | static assets per product, optimised at build | no runtime image service |
| Enquiry form | one serverless endpoint with server-side validation | no third-party form SaaS by default |
| Hosting | static hosting + one small function for the form | cheapest, cacheable, no server to operate |

Alternative considered: Next.js App Router. Rejected for now because the site is mostly static,
Astro ships less JavaScript by default, and Next would add a second build system to operate. If
customer onboarding or per-user dashboards arrive, Next becomes the better fit and the data
layer below stays unchanged.

## 3. Information architecture

```
/                          Home
/products                  All public products (generated)
/products/[slug]           Product detail (generated per public product)
/industries                Industry index (derived from product industries)
/industries/[slug]         Products and capabilities for one industry
/solutions                 Operational problems solved, mapped to products
/services                  Engineering and implementation services
/technology                Platform, architecture and engineering practices
/demos                     Demonstrations and guided walkthroughs
/work                      Case studies (empty until verified content exists)
/about                     Company, positioning, how we work
/contact                   Business enquiry
/privacy, /terms           Legal (needs owner-provided content)
/404                       Not found
```

Route generation must iterate the catalogue. If the catalogue is empty, `/products` renders an
honest empty state, not a broken page or a fabricated list.

## 4. Data model for the site

Consumes only the sanitised projection:

```jsonc
{
  "schemaVersion": 1,
  "products": [{
    "id", "slug", "name", "tagline", "description",
    "category", "industries", "brand": { "accent", "logo" },
    "version", "lifecycle", "demoUrl", "documentationUrl"
  }]
}
```

Explicitly **not** available to the site: `source.workspace`, build commands, repository
mapping, health endpoints, internal capability ids, owned-table names. Those stay in the
internal registry.

Derived collections at build time:

- `categories` = distinct `category`, with counts computed, never authored;
- `industries` = distinct industry values, slugified;
- `productPages` = one per public product, routes from `slug`;
- `relatedProducts` = same category, then shared industries, then the rest — deterministic.

## 5. Page composition

| Page | Sections | Data |
| --- | --- | --- |
| Home | hero, capability strip, product grid (latest 6 + "view all"), industries, platform, CTA | catalogue |
| Products | filter bar (category, industry), search, grid, empty state | catalogue |
| Product detail | hero with accent, tagline, capabilities, runtime/data ownership summary, screenshots, demo CTA, related products, docs link | one product |
| Industry | problem framing, matching products, relevant capabilities | catalogue filtered |
| Services / Technology | authored content, no product claims | none |
| Contact | form, direct email, response expectations | none |

Product detail pages use `generateStaticParams`-style enumeration at build; adding a product
adds a page with no template edit.

## 6. SEO and metadata

- Per-page `<title>`, meta description, canonical URL.
- Open Graph and Twitter card metadata, with a per-product `og:image` generated from the
  product name and accent colour.
- `sitemap.xml` generated from the route set at build.
- `robots.txt` allowing public routes, disallowing `/api/*` and preview hosts.
- JSON-LD: `Organization` on home, `SoftwareApplication` on product pages, `BreadcrumbList` on
  nested routes. No aggregate ratings or review counts — there are no verified reviews.
- One `<h1>` per page; product cards are links, not divs.

## 7. Performance budget

| Metric | Budget |
| --- | --- |
| JS per marketing page | ≤ 60 KB gzipped |
| LCP image | ≤ 180 KB, AVIF/WebP with width descriptors |
| Fonts | max 2 families, self-hosted, `font-display: swap`, subset |
| CLS | < 0.05 (reserve media dimensions) |
| Lighthouse | ≥ 95 performance / 100 accessibility on home and product page |

## 8. Accessibility

Keyboard-complete navigation, visible focus, skip link, landmark regions, labelled filters with
`aria-pressed`, `aria-live` result counts, reduced-motion support, ≥ 4.5:1 text contrast, and
product cards as `<a>` elements. The showcase already implements these patterns and is the
reference.

## 9. Enquiry form and spam protection

- Server-side validation (length, email shape, required fields); never trust the browser.
- Rate limit per IP and per session; honeypot field plus a signed timestamp token; no CAPTCHA by
  default (privacy), escalate only if abuse appears.
- Store enquiries in a dedicated table owned by the website service, not in a product database.
- Notify by email through one transactional provider, configured by secret; no key in the client.
- Privacy notice stating what is stored and for how long; no third-party analytics cookies.

## 10. Analytics architecture

Privacy-first, cookie-free aggregate analytics (self-hosted or a cookieless provider), collecting
only page path, referrer host, country and device class. No personal identifiers, no cross-site
tracking, no advertising pixels. Consent banner is unnecessary under this model; that decision
must be re-checked with the final provider and jurisdiction.

## 11. Implementation plan

1. Scaffold Astro with static output; import design tokens; add base layout, header, footer.
2. Add a build step that reads `public-catalog.json` and fails if it is missing or stale.
3. Build home, products index, product detail — all data-driven.
4. Add industries, services, technology, about, contact.
5. Add sitemap, robots, JSON-LD, OG image generation.
6. Add the enquiry endpoint with rate limiting and tests.
7. Only then replace any public entry point; keep `showcase/` as the developer view.

Nothing in this plan requires touching a product repository.
