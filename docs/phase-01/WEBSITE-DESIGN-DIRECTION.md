# Website design direction

The goal is a site that reads as a serious software company: precise typography, deliberate
spacing, restrained motion, real product surfaces. Not an agency template, not a gradient
showcase.

## 1. Visual concept

**"Engineering dossier."** Dark, quiet canvas; one accent per product; content arranged like a
technical document — clear hierarchy, generous margins, data shown honestly. Product colour is
used as an identifier, never as decoration covering the page.

Reference points in spirit: Linear's typographic discipline, Stripe's information density,
Vercel's restraint. Not copied: layout, copy, imagery and components are original.

## 2. Tokens

Extend `shared/ui/design-tokens` rather than inventing a second system.

| Token | Value | Use |
| --- | --- | --- |
| `--bg` | `#0b0d12` | page canvas |
| `--bg-elevated` | `#12151d` | cards, panels |
| `--surface` | `#171a23` | interactive surfaces |
| `--border` | `#262a36` | 1px separators, card edges |
| `--text` | `#e8ecf3` | primary text |
| `--text-muted` | `#9aa3b2` | secondary text, captions |
| `--accent` | `#7c5cff` | brand primary |
| `--accent-2` | `#22d3ee` | highlights, links, focus |
| product accent | from registry | per-product identity only |

Contrast targets: body text ≥ 7:1, muted text ≥ 4.5:1, focus ring ≥ 3:1 against adjacent colour.

## 3. Typography

| Role | Spec |
| --- | --- |
| Display | 56–84 px, weight 600–700, letter-spacing −0.02em, line-height 1.05 |
| H2 | 32–40 px, weight 600, line-height 1.15 |
| H3 | 19–22 px, weight 600, line-height 1.3 |
| Body | 16–18 px, line-height 1.65, max 68 characters |
| Caption / meta | 12–13 px, muted, tabular numerals for counts |
| Code | monospace, 12–13 px, on `--bg` with 1px border |

Two families maximum, self-hosted and subset. Suggested pairing: a geometric sans for display
and a neutral sans for body; the final choice must be licensed and verified before use.

## 4. Layout

- 12-column grid, 1200 px maximum content width, 24 px gutters, 80–120 px section rhythm.
- Asymmetry is allowed in hero and feature rows; product grids stay even.
- Cards: 16 px radius, 1 px border, 22 px padding, no drop shadow at rest; hover raises border
  and adds a soft accent glow.
- Every section must answer one question; if it needs two columns of explanation, it is two
  sections.

## 5. Product presentation

Each product card shows: name, one-line tagline, category, lifecycle state, database ownership
(factual, from the registry), and a compact capability count. The accent colour comes from the
manifest, so a new product is visually distinct without design work.

Product detail page order: identity → problem → what the product does → capabilities →
runtime and data ownership → screenshots or a live demo → related products.

Never render a fixed quantity of products in headings or copy. "Explore the product ecosystem"
is correct; "our 11 products" becomes wrong the moment a twelfth exists.

## 6. Motion

| Interaction | Spec |
| --- | --- |
| Card reveal on scroll | opacity 0→1, translateY 36→0, 650 ms, 65 ms stagger |
| Filter change | re-render, no layout animation |
| Hover | 150 ms border/glow, 2 px lift maximum |
| Reduced motion | all reveals disabled, content visible immediately |

No parallax, no auto-playing carousels, no looping background video. Motion communicates state
change only.

## 7. Imagery

- Product screenshots on a consistent device frame with real UI, never lorem ipsum dashboards.
- If a screenshot would expose customer data, use seeded demo data and label it as a demo.
- No stock photography of people shaking hands. If a human element is needed, use commissioned
  photography, not library imagery.
- Diagrams: thin strokes, mono labels, product accents; drawn as SVG so they stay crisp and
  theme-aware.

## 8. Content voice

Short declarative sentences. State what the software does and what it does not do yet. Lifecycle
labels carry honesty: "In development" is not a weakness when it is true. Avoid superlatives
("revolutionary", "world-class"), invented scale ("trusted by thousands") and vague claims.

## 9. Do not

- Do not use the words "our N products/apps/solutions" anywhere.
- Do not invent customers, logos, awards, revenue or team size.
- Do not show a product as "Available" unless its lifecycle says so.
- Do not use more than one accent per component.
- Do not add gradient text outside the hero, or animate more than two elements at once.
- Do not rely on colour alone to convey lifecycle or status.

## 10. Acceptance for the design phase

A reviewer can answer, on any page: what the company does, which products exist, what state each
is in, and what to do next — without scrolling past a fabricated statistic or a fixed product
count.
