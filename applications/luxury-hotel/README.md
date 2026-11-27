# Luxury hotel

A site for a small alpine hotel, "Aurelle Heights". The home page opens on the
signature hero: the photograph twice, the scene filling the window behind and
the same scene inside a pale glass frame that holds the nav (Menu | CHF / EUR …
wordmark … Contacts | Booking →), a large italic headline and a smoked-glass
booking bar. Scroll and the frame opens out to full bleed. Behind it is a
complete site:

- **Booking:** the hero bar (dates, room type, guests) leads to a three-step
  booking page: dates and guests with an offer code, rooms and rates with live
  availability and prices, then guest details and a confirmation with a
  reference and an `.ics` download. The search travels in the URL, so a reload
  keeps your place.
- **Rooms & suites:** filter by type and guests, sort by price or size (kept in
  the URL); each room page has a gallery with a lightbox, facts, amenities and
  an availability card that prices the stay.
- **My stays:** a secure guest portal keyed to a reference + email session,
  showing reservations, dining, spa, experiences, folios and requests. Only
  saved experiences remain in `localStorage`.
- **Dining** (two restaurants, a tasting menu and a table reservation form
  that knows which days each restaurant is closed), **Stone Spa** (treatments
  by type, booked in a dialog), **Experiences** (winter / summer, save to your
  trip), **Offers** (codes that apply on the booking page), **Contact** (form,
  drawn valley map, arrival notes, FAQ), a 404 page and a live style guide at
  `/styleguide`.
- Prices show in CHF or EUR (the switch sits where the reference had its
  language switch; the choice is remembered). Bookings are always in CHF.

## Run it

```sh
bun install
bun run dev        # http://localhost:5315 (Vite + the Worker in workerd)
bun run build      # dist/client (assets) + dist/luxury_hotel/index.js (Worker)
bun run typecheck
```

## Edit it

- **`src/content.ts` holds every string, price and seed record.** Start there.
  - `SITE`: name, address, phone, email, seasons, check-in times, city tax.
  - `HERO`, `NAV`, `BOOKING_BAR`, `INTRO`, `TESTIMONIALS`, `FAQ`, `FOOTER`: page copy.
  - `ROOMS`, `RATES`, `SOLD_OUT` (nights that cannot be sold), `OFFERS`.
  - `VENUES`, `TASTING_MENU`, `SPA`, `TREATMENTS`, `EXPERIENCES`, `CONTACT`.
- **Every image goes through one constant, `IMAGES`, in `src/content.ts`.** The
  photographs in `public/images/` are generated placeholders. To use real
  photography, change each entry's `src` (a file in `public/images/` or any
  URL) and its `alt`. Rooms, venues, offers and experiences pick images by key.
- **Pages** are in `src/pages/`, routes in `src/App.tsx` (react-router).
- **The design system** (tokens and components) is documented live at
  [`/styleguide`](http://localhost:5315/styleguide), drawn with the real
  components; it is linked in the footer.
- **`src/worker/index.ts`** is the Cloudflare Worker:
  - `GET /api/availability?checkIn&checkOut&adults&children&offer` returns each
    room's availability, fit and price.
  - `POST /api/bookings` validates the stay and guest, prices it, returns `201`
    with a reference, `409` when a night is sold out, `422` with `fieldErrors`
    for bad fields and `400` when the body is not JSON.
  - `POST /api/tables`, `POST /api/spa`, `POST /api/contact`, `POST /api/subscribe`
    work the same way.
  - `GET /api/health` returns `{ ok: true }`; any other `/api/*` is a JSON 404.

  Validation (`src/shared/validation.ts`), pricing (`src/shared/pricing.ts`) and
  dates (`src/shared/dates.ts`) are shared by the forms and the Worker. The
  Worker now uses Cloudflare D1 as the system of record: schema in
  `migrations/`, applied at runtime through `src/worker/db.ts`. Staff auth,
  guest sessions, pricing, availability and double-booking guards are enforced
  server-side. Admin PMS lives at `/admin`.

### Tokens (`src/styles.css`)

| Group | Tokens |
| --- | --- |
| Colour | `snow` (page), `surface`, `frost`, `line`, `line-strong`, `ink`, `ink-2`, `muted`, `faint` (decoration only), `glacier` (fills), `glacier-deep` (text accent, focus), `glacier-soft`, `dusk`, `mist`, `success`, `danger`, `scrim` |
| Type | `--font-serif` Newsreader (display, wordmark; `font-display`, `font-display-italic`), `--font-sans` Outfit (UI, body); `text-hero`, `text-display`, `text-title`; utilities `eyebrow`, `caps` |
| Radius | `xs` 2px, `sm` 4px, `md` 8px |
| Shadow | `card`, `float`, `frame` |
| Motion | `--duration-fast/base/slow/hero/drift`, `--ease-out-soft`, `--ease-in-out-soft`; keyframes `rise`, `fade-up`, `drift`, `shimmer` |
| Surfaces | `glass` (smoked, the booking bar), `glass-light`, `skeleton` |

With `prefers-reduced-motion`, the hero no longer pins or expands and the
headline, reveals and page fades stop moving.

### Components (`src/components/`)

| Group | Components |
| --- | --- |
| Primitives | `Button` / `ButtonLink` (solid, outline, ghost, light, glass; sm/md/lg; loading), `ArrowLink` / `ArrowButton`, `IconButton`, `TextLink`, `Field` + `Input` / `Select` / `Textarea` / `Checkbox`, `FormMessage`, `Badge`, `Chip`, `Segmented`, `Stepper`, `TimeChips`, `Listbox`, `CurrencySwitch` |
| Dates | `Calendar` (range or single, keyboard), `DateRangeField`, `DateField`, `Popover` (bottom sheet on phones) |
| Frame | `Frame` + `FrameTitle`, `Nav` / `StickyNav`, `MenuDrawer`, `BookingBar`, `PageHero`, `Logo`, `MenuIcon` |
| Content | `Section` / `Container` / `SectionHeading`, `Photo`, `RoomCard`, `OfferCard`, `ExperienceCard` + `SaveButton`, `Stat`, `Quote`, `Accordion`, `EmptyState`, `ValleyMap`, `NewsletterForm`, `Footer`, `Reveal` |
| Overlays | `Modal` + `useFocusTrap`, `Lightbox`, `Toast` |

## Deploy with Freebuff Sites

`deploy.json` already points at the build output. After `bun run build`, deploy
it with the `sites_deploy` tool (or the Sites API) from this directory.
