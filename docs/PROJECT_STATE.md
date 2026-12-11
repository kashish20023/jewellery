# PROJECT_STATE.md — Current Project Status & Baseline Report

**Last Updated**: 2026-11-30T16:00:00+05:30  
**Current Phase**: Phase 6 (COMPLETE) + Brand Re-skin to Chudiwalas guidelines (2026-11-19, COMPLETE) + Homepage v2 editorial redesign + Poppins-only typography + Admin portal re-theme + Polki-Stories feature parity (variants by colour/purity, offers, price breakup, /shop) + master-prompt pass (variant URL, per-variant filters, mobile filter sheet, admin queues, order detail, photography/collections editor, test isolation) + photography upload (object storage or local fallback) + Add product form with variant/product archive + Palmonas-style redesign steps 1-4 complete, plus About page, checkout step indicator and light-background product photography across all fixtures (white canvas throughout; 201/201 tests) (2026-11-20, COMPLETE, uncommitted)  
**Active Worktree**: `/Users/ideaind/Desktop/premium-jewellery` (branch: `main`)  
**Git Head**: Uncommitted working tree (brand re-skin pending commit)  
**Latest change (2026-12-01)**: **Catalogue pagination — twelve pieces first, the rest on scroll.** There was no pagination anywhere: `/shop` and every collection page embedded the entire catalogue (~96 pieces with all variants and photographs, ~276 kB of product JSON) in their HTML and filtered it client-side. Now `getCataloguePage()` serves the filtered, sorted catalogue in pages and a new public endpoint `GET /api/products` exposes it (`offset`/`limit` plus the same filter parameters the listing URLs already carry: `category`, `collection`, `metal`, `purity`, `price`, `availability`, `inStock`, `sort`, `q`; limit clamped to 48, default 12). The server page renders the first twelve; a sentinel below the grid fetches the next page when it comes within 600 px of the viewport, with a spinner that only shows mid-fetch and a Try-again button after a failure instead of an observer retry loop. A filter change pushes the URL as before, the force-dynamic page re-renders with the filtered first page, and the component resets; live search now debounces into a `router.replace` so typing reaches the server (narrowing twelve loaded pieces client-side would just lose results). The count line reads "Showing 12 of 96 pieces" and the tail "All 96 pieces shown"; the banner count is the filtered total.

Two design points. First, one pipeline: the filter/sort logic moved verbatim from `CollectionExperience` into `src/lib/listingFilters.ts` and both the server (slicing) and the client (choosing each card's variant and price) run the same function — pagination only works if an offset means the same thing on both sides. Second, the catalogue query gained a deterministic order (`createdAt desc, id asc`; Postgres otherwise returns rows in arbitrary physical order and pages could overlap or skip), and "Featured" now explicitly leads with bestsellers as the homepage does — the default /shop order is therefore deliberately different from before, which was unspecified. In-memory slicing over one query is intentional: the PRD caps the catalogue at ~100 parent products, and what pagination buys here is first-paint payload (page 1 now carries ~37 kB of product data instead of ~276 kB), not database throughput. Back/forward buttons now re-sync the filter controls from the URL. ON_REQUEST redaction is unchanged and newly tested at the API boundary.

Verified: typecheck 0 errors, lint clean, vitest **234 passed / 5 skipped (239)** including new `tests/unit/listing-pagination.test.ts` (8 tests: non-overlapping exhaustive pages, deterministic repeat slices, limit/offset clamps, filtered totals, price-sorted page continuity, URL round-trip, client/server pipeline agreement) and `tests/integration/products-api.test.ts` (6 tests incl. a page-wide no-price-leak scan). Headless Chrome against the dev server: /shop paints 12 cards, scrolling fires `/api/products?offset=12…24…36` and ends at 96 cards with 96 distinct links and "All 96 pieces shown"; `?availability=ready` resets to 12 with scoped API calls; typing "emerald" lands `q=emerald` in the URL after the debounce; `/collections/emerald-atelier` pages with `collection=emerald-atelier`; no console errors, no hydration warnings.

**Latest change (2026-12-01)**: **Motion layer added across the storefront (Motion 12.43, the library formerly published as Framer Motion).** One set of tokens (`src/components/motion/tokens.ts`) gives every animation the brand's existing `cubic-bezier(0.16, 1, 0.3, 1)` curve at four speeds, so the whole site moves as one piece. What moves: the homepage reveals section by section and cascades its category, bestseller, collection and edit grids (`Reveal` / `RevealGroup` / `RevealItem`); every navigation fades the new page in (`src/app/template.tsx`); the mega menu slides down and deals its tiles out in a 40 ms cascade, and switching between the two menus swaps contents instantly while only a real close plays the exit; the search strip and both drawer accordions open to their own height; the mobile drawer and the cart drawer slide in on a spring, and the cart collapses a line that is removed and closes the gap; the wishlist and bag counters spring on each new figure; the wishlist heart overshoots as it fills and "Add to bag" swaps to "Added"; the listing grid reflows with `layout` + `popLayout` when a filter changes; the zoom gallery grows out of the page and dissolves between photographs; the FAQ answers slide open (they previously carried `animate-in fade-in` classes from a Tailwind plugin this project does not install, so they were in fact snapping open with no transition at all). A hairline scroll-progress bar sits on the header's bottom edge and the bar itself tightens once the page has moved.

Two safety nets, because the hidden half of a reveal is what the server renders: a `<noscript>` rule in the root layout and a `prefers-reduced-motion` rule in `globals.css` both force `[data-reveal]` to its finished state, so a visitor with no JavaScript or with reduced motion requested sees the full page rather than a blank one. Motion itself declines to animate opacity and transform under reduced motion, which is exactly the case that would otherwise strand a reveal in its hidden state. The page transition is CSS rather than Motion for the same reason, and animates opacity alone so the wrapper never becomes the containing block for the fixed overlays beneath it (verified: the open cart drawer still measures the full viewport).

The same pass fixed the **hydration mismatch on every product page**, the second instance of the error the owner reported: `ProductDetails` built its WhatsApp and share link from `window.location.origin` behind a `typeof window` check, so the server emitted the message without a product URL and the browser emitted it with one and the two `href`s disagreed. It now uses the build-time `SITE_URL`, which both sides agree on — and which sends a customer the public product address rather than whatever host the browser was on.

Cost, stated plainly: Motion adds one ~44 kB gzipped shared chunk, loaded on every page because the header uses it. Dropping the listing grid's `layout` reflow would allow a lighter feature set at roughly half that; it was kept because filtering is the main thing that happens on a collection page.

Verified in headless Chrome against the dev server at 1440 px and 390 px: 37 reveal wrappers all reach opacity 1 and leave no residual transform after a full scroll; the mega-menu cascade was caught mid-flight (tile opacities 0.97 / 0.90 / 0.64 at 150 ms) and settled at 1; menu, cart drawer and mobile drawer each stay mounted through their exit and then unmount; the bag counter sprang to 2 on a quick-add; under `prefers-reduced-motion: reduce` nothing is hidden on either the homepage or `/shop` without scrolling; and no hydration warning remains on `/`, `/shop`, `/faqs` or a product page. typecheck 0 errors, lint clean, `next build` succeeds (built into a throwaway `distDir` so the running dev server was untouched), vitest 220 passed / 5 skipped. `tests/setup.ts` gains an `IntersectionObserver` stub (jsdom ships none) and one assertion in `tests/unit/header-nav.test.tsx` now waits for the panel's exit instead of expecting it to vanish on the same tick.

**Latest change (2026-11-30)**: **Navbar restyled on the owner's reference (sutrafinejewellery.com).** The header is now one bar instead of two: wordmark left, the whole menu centred in the space between, utilities right. The permanent search field became a search icon that reveals a full-width strip under the bar (it and the mega menus are mutually exclusive, so neither covers the other). The two menu triggers read "Shop by category" / "Shop by collection" with a chevron, at 15px semibold; the nav wraps to a second line rather than overflowing. On a phone the wordmark is optically centred (absolute, because the two icon clusters are different widths) with the drawer and search to its left and wishlist and bag to its right, and the announcement bar carries a shorter line so it stays one row. Typography stays Poppins per the 2026-11-19 owner decision — the reference uses a serif. Verified in headless Chrome at 390/1280/1440/1600/1920 px: menus open, search focuses, drawer opens, no console errors, no hydration warning. typecheck 0 errors, lint clean, vitest 220 passed / 5 skipped (`tests/unit/header-nav.test.tsx` updated for the new trigger labels and now identifies an open panel by `nav-panel-*` rather than by heading text).

**Latest change (2026-11-30)**: **Dev CSP unblocked — the storefront hydrates again.** `next dev` serves the React Refresh runtime, which evaluates a string of JavaScript and opens an HMR websocket; the production CSP in `next.config.ts` allowed neither, so `main-app.js` threw `EvalError: … 'unsafe-eval' is not an allowed source of script` and the entire client bundle never initialised. Every page still rendered its server HTML, which is why the homepage looked fine while nothing interactive worked: the navbar's Category and Collections menus did not open, and search, the bag and Add to bag were dead. `script-src` now gains `'unsafe-eval'` and `connect-src` the local `ws://` origins **only when `NODE_ENV !== "production"`**; the deployed CSP is byte-identical to before (verified by evaluating `headers()` under both environments). Verified in headless Chrome against the dev server: both menus open with all 6 stocked categories and all 7 collections, 0 broken images, no console errors. typecheck 0 errors, lint clean, vitest 220 passed / 5 skipped.

The same session fixed the header's hydration mismatch ("A tree hydrated but some attributes of the server rendered HTML didn't match the client properties"): `isActive()` decided whether a query-string nav link was current by reading `window.location.search`, which is undefined during SSR, so the server emitted the inactive class and the client the active one on `/shop?sort=newest` and `/shop?availability=ready`. The two merchandising links now render through `PromoLinks`, which reads `useSearchParams()` inside a `Suspense` boundary — the only reader that agrees on both sides, and one that leaves statically prerendered pages static (they fall back to the unhighlighted state, which is correct for a page carrying no filter). `isActive()` is pathname-only again. Verified in headless Chrome: no hydration warning on `/`, `/shop?sort=newest`, `/shop?availability=ready` or a collection page, and the active link is still the only olive one. typecheck 0 errors, lint clean, production build succeeds, vitest 220 passed / 5 skipped.

**Latest change (2026-11-30)**: **House catalogue live.** The 112 real product photographs delivered in `Jewellery /` were mapped to 96 pieces (`scripts/local-catalogue.ts`), normalised (HEIC → JPEG, max 2000 px), uploaded to Cloudinary under `chudiwalas/products/<slug>/<n>` and written to the database by `pnpm catalogue:import`. The 10 demo fixture products were deleted (1 with order history archived instead) and the 4 demo collections dropped out of the navbar. Seven gemstone collections were created (emerald-atelier, tanzanite-and-blue, carved-gemstones, polki-and-rose-cut, pearls-and-tassels, ruby-and-pink, bridal-suites); a `brooches` category was added to the registry; category banners, homepage tiles and the homepage collection strip now use the house's own photography and the live `Collection` table. The navbar's Category menu lists only categories that hold stock. **Prices are indicative placeholders**, not atelier figures — see `docs/DECISIONS.md` §4.2. Verified: typecheck 0 errors, lint clean, `next build` 40 routes, vitest 220 passed / 5 skipped, storefront smoke test (home, /shop, category, collection, PDP) all 200 with Cloudinary imagery. **Deploy note:** production needs `pnpm catalogue:import` run against its own `DATABASE_URL` (the originals live in `source-photography/`, which is gitignored).

**Latest change (2026-11-23)**: Owner-managed collections — `/admin/collections` CRUD, inline collection creation inside the product editor, and a data-driven navbar whose **Category** menu comes from the category registry and **Collections** menu from the database (`Collection.showInNav`, cache tag `nav-collections`). typecheck 0 errors, lint clean, build 40 routes, vitest 220 passed / 5 skipped (7/7 with `TEST_DATABASE_URL`). **Deploy note:** the production database still needs `prisma db push` for the new `Collection.showInNav` column.  

---

## 1. Environment & Runtime Baseline

| Tool / Runtime | Discovered Version | Status |
| :--- | :--- | :--- |
| **Node.js** | `v26.3.0` | Verified available |
| **pnpm** | `11.7.0` | Verified active package manager |
| **npm** | `11.16.0` | Verified available |
| **Next.js** | `15.5.29` | Verified (`next build` compiling all 38 routes in 3.0s) |
| **React** | `19.3.1` | Installed & verified |
| **TypeScript** | `5.9.3` | Configured with strict mode (`tsc --noEmit` passing with 0 errors) |
| **Tailwind CSS** | `3.4.19` | Chudiwalas brand tokens: Olive (`#556B2F`), Burnt Orange (`#CC5500`), Ivory (`#F6F0E2`), Charcoal (`#1A1A1A`); font Poppins only; legacy `gold`/`plum`/`rose` scales aliased to brand |
| **Prisma ORM** | `6.19.3` | Synchronized with PostgreSQL 16 on port 5432 |
| **Vitest** | `3.2.7` | Passing (27 test suites, 181 tests passing in 3.05s) |
| **Git** | `2.54.0` | Clean repository tracking Phase 6 features |

---

## 2. Baseline Commands & Verification Results

| Command | Exit Code | Status | Notes / Output |
| :--- | :--- | :--- | :--- |
| `node -v` | 0 | **PASS** | `v26.3.0` |
| `pnpm -v` | 0 | **PASS** | `11.7.0` |
| `git status` | 0 | **PASS** | Clean working tree |
| `pnpm run lint` | 0 | **PASS** | ESLint verified: 0 warnings, 0 errors |
| `pnpm run typecheck` | 0 | **PASS** | `tsc --noEmit` completed with 0 errors |
| `pnpm run test` | 0 | **PASS** | 27 suites, 181 tests passing in 3.05s (unit + integration) |
| `pnpm run build` | 0 | **PASS** | `next build` compiled 38 routes cleanly in 3.0s |
| `pnpm run db:seed` | 0 | **PASS** | Seeded store settings and all deterministic fixtures |

---

## 3. Architecture & Route Status

### Route Status
| Route | Type | Description | Current Status |
| :--- | :--- | :--- | :--- |
| `/` | Storefront | Editorial homepage with Organization Schema.org JSON-LD | **LIVE & VERIFIED** |
| `/collections` | Storefront | Curated collection suites index with piece counts and metadata | **LIVE & VERIFIED** |
| `/collections/[slug]` | Storefront | Collection detail with URL filters (S02) & CollectionPage JSON-LD | **LIVE & VERIFIED** |
| `/products/[slug]` | Storefront | PDP with gallery, modal zoom (S05), variant switching (S04), Product JSON-LD | **LIVE & VERIFIED** |
| `/_not-found` | Storefront | Bespoke 404 page ("Piece Not Found") with recovery links | **LIVE & VERIFIED** |
| `/wishlist` | Storefront | Guest wishlist backed by localStorage with instant removal (S25) | **LIVE & VERIFIED** |
| `/cart` | Storefront | Full shopping bag page with line items, 3% GST breakdown, and checkout CTA | **LIVE & VERIFIED** |
| `/checkout` | Storefront | Server-validated guest checkout with `noindex` robots directive | **LIVE & VERIFIED** |
| `/order/[token]` | Storefront | Guest order confirmation with deduplicated zero-PII analytics (S27) | **LIVE & VERIFIED** |
| `/consultation` | Storefront | Concierge consultation page with Callback & Appointment booking | **LIVE & VERIFIED** |
| `/robots.txt` | Metadata | Dynamic robots.txt disallowing private/admin paths | **LIVE & VERIFIED** |
| `/sitemap.xml` | Metadata | Dynamic sitemap indexing all public storefront and collection routes | **LIVE & VERIFIED** |
| `/admin` | Admin Portal | Executive Salon Dashboard with metrics and quick actions | **LIVE & VERIFIED** |
| `/admin/login` | Admin Portal | Secure authentication form with test fixture quick-fill | **LIVE & VERIFIED** |
| `/admin/orders` | Admin Portal | Salon orders management, payment review & courier tracking | **LIVE & VERIFIED** |
| `/admin/products` | Admin Portal | Product & variant inventory, pricing editor, and audit logging | **LIVE & VERIFIED** |
| `/admin/products/import` | Admin Portal | Catalogue CSV bulk importer with line-level error reporting (S15) | **LIVE & VERIFIED** |
| `/admin/leads` | Admin Portal | Concierge callback and appointment status management (S11/S12) | **LIVE & VERIFIED** |
| `/admin/settings` | Admin Portal | OWNER-restricted store settings, threshold, and GST manager (S13) | **LIVE & VERIFIED** |
| `/api/checkout/initialize`| API | Server price recalculation & 15-min atomic reservation (S16, S17) | **LIVE & VERIFIED** |
| `/api/checkout/verify` | API | Client redirect HMAC payment verification & stock commit (S18) | **LIVE & VERIFIED** |
| `/api/webhooks/payment`| API | Raw-body HMAC verified payment webhook with idempotency (S20, S22) | **LIVE & VERIFIED** |
| `/api/orders/[token]` | API | Opaque capability token guest order lookup (S24) | **LIVE & VERIFIED** |
| `/api/admin/orders` | API | Admin orders query with status filtering | **LIVE & VERIFIED** |
| `/api/admin/orders/[id]`| API | Admin order fulfilment status & tracking updater | **LIVE & VERIFIED** |
| `/api/admin/auth/login` | API | Admin authentication & HTTP-only HMAC session issuer | **LIVE & VERIFIED** |
| `/api/admin/auth/logout`| API | Session terminator & cookie invalidator | **LIVE & VERIFIED** |
| `/api/admin/auth/me` | API | Session validator & identity resolver | **LIVE & VERIFIED** |
| `/api/admin/products` | API | List & create products (MANAGER/OWNER) | **LIVE & VERIFIED** |
| `/api/admin/products/[id]` | API | Variant price/stock/policy update with audit log (S14) | **LIVE & VERIFIED** |
| `/api/admin/products/import` | API | CSV validation & batch upsert endpoint (S15) | **LIVE & VERIFIED** |
| `/api/admin/settings` | API | OWNER-restricted store policy & threshold endpoint (S13) | **LIVE & VERIFIED** |
| `/api/admin/leads` | API | Concierge leads list and status transition updater | **LIVE & VERIFIED** |
| `/api/enquiries/callback` | API | Rate-limited callback request endpoint (S11) | **LIVE & VERIFIED** |
| `/api/enquiries/appointment` | API | Viewing appointment request endpoint (S12) | **LIVE & VERIFIED** |
| `/api/enquiries/whatsapp-intent` | API | Non-blocking WhatsApp intent click logger (S10) | **LIVE & VERIFIED** |
| `/api/policy/evaluate` | API | Server-authoritative product policy evaluator (S06, S07, S08) | **LIVE & VERIFIED** |
| `/api/health` | API | Unauthenticated liveness/readiness health check | **LIVE & VERIFIED** |

---

## 4. Smoke Test Matrix Tracking (S01 – S30)

| ID | Scenario | Expected Outcome | Layer | Status |
| :--- | :--- | :--- | :--- | :--- |
| **S01** | Home & navigation at 390/1440 px | Useful content, working links, no overflow | Browser | **PASS** |
| **S02** | Search/filter/sort & refresh/back | URL state retained accurately | Browser/API | **PASS** |
| **S03** | No results, unknown slug, image failure | Semantic empty/404/fallback states | Browser | **PASS** |
| **S04** | Variant change | Dynamic SKU, price, stock, WhatsApp message | Browser/Unit | **PASS** |
| **S05** | Zoom dialog keyboard/touch & Escape | Modal gallery with restored focus | Browser/Manual | **PASS** |
| **S06** | Price below/equal/above threshold | WhatsApp appears at `>=` threshold; buy intact | Unit/Browser | **PASS** |
| **S07** | `enquiryOnly` at low price | CTA and server both block purchase | API/Browser | **PASS** |
| **S08** | Price on request | No zero price; no price leak in HTML/JSON-LD | API/Browser | **PASS** |
| **S09** | WhatsApp special characters | Valid `wa.me` format; URL-encoded payload | Unit/Browser | **PASS** |
| **S10** | WhatsApp tracking fails | Link functions; no fake lead created | Browser/Unit | **PASS** |
| **S11** | Callback success & DB failure | Persisted lead; honest retry on failure | Integration | **PASS** |
| **S12** | Appointment request | Persisted request (never confirmed slot) | Integration | **PASS** |
| **S13** | Admin auth & RBAC permissions | 401/403 or secure redirect; no data leak | API/Integration| **PASS** |
| **S14** | Admin updates price/stock/policy | Saved value, audit record, cache invalidation | Integration | **PASS** |
| **S15** | Invalid upload & CSV rows | Rejected safely with line-level errors | API/Integration| **PASS** |
| **S16** | Cart quantity & price tampering | Server totals recalculation; tamper rejected | API/Integration| **PASS** |
| **S17** | Two buyers for final unit | Concurrent race test: atomic lock, no oversell | Integration | **PASS** |
| **S18** | Payment sandbox success | Exactly one paid order and stock decrement | Integration | **PASS** |
| **S19** | Payment fail/cancel/pending | Accurate UI, reservations released | Integration | **PASS** |
| **S20** | Forged/duplicate/out-of-order webhook| Rejected invalid sig; duplicate idempotent | API/Integration| **PASS** |
| **S21** | Refresh or redirect before callback | Eventual consistency; no fake success | Browser/API | **PASS** |
| **S22** | Reservation expires then paid | Safe allocation or flagged reconciliation state | Integration | **PASS** |
| **S23** | Receipt email outage | Order remains paid; failure logged for retry | Integration | **PASS** |
| **S24** | Guest order identifier guessed | Opaque capability token prevents enumerations | API/Integration| **PASS** |
| **S25** | Wishlist refresh & removal | localStorage persistence without duplication | Browser | **PASS** |
| **S26** | Keyboard/reduced motion/sticky CTA | Visible focus, WCAG contrast, unblocked CTA | Browser/Manual | **PASS** |
| **S27** | SEO & purchase analytics | Truthful Schema.org metadata; deduplicated buy | Integration/Unit | **PASS** |
| **S28** | Production build & start | Clean Next.js standalone build & healthy runtime| CI/Runtime | **PASS** |
| **S29** | Backup restore & rollback rehearsal | Disposable DB restore verification | Operations | Planned (Phase 7) |
| **S30** | Live authorised release check | Production checklist verification | Production | Planned (Phase 7) |

---

## 5. Ultra-Smooth Website Optimization Audit & Enhancements

Per the Ultra-Smooth Website Optimization contract, all animations, scrolling, micro-interactions, and rendering lifecycles were audited and enhanced with zero visual redesign:

1. **Context Stability & Re-render Prevention**:
   - `CartContext.tsx` & `WishlistContext.tsx`: All mutation methods stabilized with `useCallback`; provider `value` memoized with `useMemo` to eliminate cascading tree re-renders across consumers.
   - `ProductCard.tsx`: Replaced JavaScript `isHovered` React state updates with pure CSS GPU-accelerated opacity/scale transitions, wrapped component with `React.memo`.

2. **Ultra-Smooth Scrolling & Event Handling**:
   - `Header.tsx`: Replaced unthrottled scroll listeners with a `requestAnimationFrame` + `{ passive: true }` listener paired with state-diffing, eliminating continuous React re-renders on scroll.
   - Global HTML: Added `scroll-behavior: smooth;` with `@media (prefers-reduced-motion: reduce)` fallbacks.

3. **60FPS GPU-Accelerated Micro-Interactions & Transitions**:
   - `CartDrawer.tsx` & `CollectionFilters.tsx`: Converted mobile filter drawer and cart drawer from abrupt conditional unmounting to luxury GPU-accelerated slide-in transitions with `ease-[cubic-bezier(0.16,1,0.3,1)]` and `[will-change:transform]`.
   - `ProductDetails.tsx`: Upgraded craftsmanship, specification, and shipping accordions to 60fps CSS grid-rows transitions (`grid-rows-[1fr]` vs `grid-rows-[0fr]`), eliminating sudden layout jumps.
   - `ZoomModal.tsx`: Promoted the high-resolution image zoom stage to a hardware-accelerated compositor layer (`translateZ(0)` and `will-change: transform`).
   - Buttons: Enhanced `.btn-gold`, `.btn-charcoal`, and `.btn-outline-gold` with tactile micro-press feedback (`active:scale-[0.98] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]`).
