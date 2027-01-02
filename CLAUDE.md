# WITD — Wake In The Dream

Independent streetwear ecommerce storefront. Brand voice: mysterious, minimal, premium, philosophical,
slightly futuristic — never psychedelic, never generic "AI fashion brand," never neon/crypto/gaming-site
looking. Hierarchy is BRAND → WORLD → PRODUCT → PURCHASE, but checkout UX must stay best-in-class.

Talk to the user in Russian. Everything in the repo (UI copy, code, comments, commits) stays in English.

## Stack

- Root: Vite + React 18 + TypeScript + Tailwind + react-router-dom (the storefront).
- `server/`: Express + Stripe + TypeScript (payments + fulfillment). Dev proxies `/api` → `:4242`.
- Products live only in `src/data/products.ts` (frontend) and `server/src/data/products.ts` (backend
  price/variant validation copy) — never hardcode product data in a page. The two catalogs are a known,
  intentional duplication until there's a real database; see the comment at the top of each file.
- Shipping/returns policy is centralized in `src/lib/store.ts` (`calculateShipping`, `amountToFreeShipping`)
  — read from there, never restate `$150`/`$12`/`14 days` as literals on a page.

## Brand system

- Palette: near-black `#0B0B0A`, off-white `#F4F2EC`, gray `#8F8B82`, line `#26251F`. Fonts: Fraunces
  (display/headings), Space Grotesk (UI). Almost no accent color.
- Symbol: `WitdSymbol.tsx` + `public/assets/brand/witd-symbol.svg` / `witd-logo.svg` — four-letter
  eye/observer mark, RGB arcs = perception, black bar = pupil. These are placeholders for a final logo;
  keep the concept, don't genericize it.
- Product photography is SVG silhouette placeholders at `public/assets/products/{color}-{front,back}.svg`
  (one pair per color, reused across products), wired through `Product.imagesByColor`. Swap these files (or
  point `imagesByColor` at real photography) when real photos exist — nothing else needs to change. Hero
  background is likewise a placeholder SVG at `public/assets/hero/witd-hero.svg`.

## Status (2026-09-26)

Found a pre-built `witd-storefront.zip` in the user's Downloads and unzipped it into this directory rather
than building from scratch (per this project's standing rule: always check for existing code first — see
step 0 of the original task brief if you need the full spec again). Since then, in one session:

- Ran `npm install` + `npm run build` in both `/` and `/server`, fixed the one real gap (missing
  `@types/node` for `vite.config.ts`'s use of `path`/`__dirname`) — both now build clean.
- Full manual QA pass (desktop + mobile widths) against the original 6-section spec surfaced real gaps
  between what the code claimed to implement (per its own README) and what it actually did. Fixed:
  - **Product/hero images were completely broken** (`/products/*.jpg` paths pointing at files that never
    existed) — generated real SVG silhouette placeholders and an `imagesByColor` field so the gallery
    actually updates when you change color (it didn't before — color and gallery state weren't connected).
  - **Quick Add on product cards was auto-selecting the first available size** — an explicit "never do
    this" rule in the brief (Baymard: don't guess size on the customer's behalf). Now opens an inline size
    picker; nothing is added until a size is explicitly clicked.
  - **Filters had no counts and never disabled empty options**, and the category nav showed
    Hoodies/Outerwear/Accessories tabs with zero products in them. Added `countByOption` in
    `src/lib/filters.ts`, wired through `FilterPanel`/`FilterDrawer`, and the Shop page category ribbon
    now only lists categories that actually have stock.
  - **Add to Cart button didn't do the "Select a Size" → "Add to Cart — $45" transform** the brief called
    for — it just said "Add to Cart" always and relied on a separate error message.
  - Missing entirely: `src/lib/store.ts` (shipping/returns were hardcoded independently in `CartPage.tsx`
    and `Checkout.tsx`, drifting risk), the top announcement bar ("Free shipping over $150 / Free 14-day
    returns"), the cart drawer's free-shipping progress bar / "Added: …" plaquette / "Pairs well with" /
    direct-to-`/checkout` button with total / Continue Shopping & View Full Cart links, the checkout page's
    Cart→Details→Payment→Done step indicator and mobile-collapsible order summary, the
    `PAYMENTS_NOT_OPEN_MESSAGE` copy, sold-out products' "Notify Me" form, and the reviews layer
    (`src/data/reviews.ts`, honest "No reviews yet" state). All added.
  - Sticky mobile buy bar (`StickyMobileBuyBar.tsx`) implemented with a scroll-position `getBoundingClientRect`
    check, not an `IntersectionObserver` — the brief specifically flagged that an observer's callback lags
    behind a fast mobile swipe and the bar fails to appear.
  - Mobile product gallery: swipeable snap-scroll track with dots, replacing a thumbnail-grid-only layout
    that had no mobile-specific treatment.
- Verified end-to-end via DOM/JS inspection (the in-session browser screenshot tool was unreliable this
  session — rendered a tiny/blank viewport regardless of resize — so verification leaned on
  `get_page_text`/`read_page`/`javascript_exec` instead of visual screenshots): home → shop (filters +
  counts) → product (color swap, size selection, button transform, notify-me on a sold-out product) →
  quick add (size picker, no auto-select) → cart drawer (added banner, shipping progress, pairs-well-with,
  checkout button) → checkout (steps, mobile collapsible summary, "payments not open" message) → mobile
  widths (filter drawer, swipe gallery, sticky buy bar). All confirmed working.
- Pushed to `https://github.com/Cashik777/WITD` (`main`), commit `5a58a93`.

## Update (2026-09-26, same day)

- **Final logo swapped in.** User provided the real WITD mark (as a PDF, then as a clean `Finish.svg`).
  Extracted the exact path data and replaced the placeholder arcs in `WitdSymbol.tsx`,
  `public/assets/brand/witd-symbol.svg` (also the favicon), and `witd-logo.svg` (symbol + wordmark
  lockup). Colors are the real fixed brand colors now (`#ec1c24` red, `#3f48cb` blue, `#6bff00` green,
  `#000` black) — no longer `currentColor`, since this is a fixed-identity mark. Pushed as commit
  `16b87e7`.
- **Real payment/fulfillment keys were provided in chat and written to `server/.env`** (gitignored, not
  committed — verified). Backend restarted and confirms `stripeConfigured: true`.
  - **STRIPE_SECRET_KEY is a LIVE key (`sk_live_...`), not test-mode.** The user pasted this directly in
    chat without specifying test vs. live. This means `/api/create-checkout-session` will create *real*
    Stripe Checkout Sessions capable of processing real charges — Stripe's test card (4242 4242 4242 4242)
    from the README's local-testing instructions will NOT work against it (that only works with
    `sk_test_...`). **Do not run an end-to-end checkout test against this key** without the user explicitly
    confirming they want a real transaction, or until/unless they swap in a `sk_test_...` key instead.
    `STRIPE_PUBLISHABLE_KEY` and `STRIPE_WEBHOOK_SECRET` were not provided — webhook signature
    verification (and therefore fulfillment-on-payment) will not work until `STRIPE_WEBHOOK_SECRET` is set
    (see README's "Testing the payment flow locally" section for how to get one via `stripe listen`).
  - `PRINTFUL_API_KEY` and `PRINTIFY_API_KEY` were provided and written in, but `PRINTFUL_STORE_ID` and
    `PRINTIFY_SHOP_ID` were not — per `server/src/lib/fulfillment/index.ts`, both providers require *both*
    the key and the id to activate, so fulfillment still falls back to `MockProvider` until those ids are
    supplied. `providerVariantMappings` are also still all placeholders regardless.
  - These keys were pasted as plaintext chat messages — worth a heads-up to the user that, if this
    conversation is ever shared or exported, the live Stripe key in particular should be rotated from the
    Stripe Dashboard rather than assumed safe.

## Next steps

1. Confirm the Stripe key situation above (live vs. test) before treating checkout as ready to exercise
   end-to-end. Supply `STRIPE_WEBHOOK_SECRET`, `PRINTFUL_STORE_ID`, `PRINTIFY_SHOP_ID` when available.
2. Real product photography and hero image — still placeholders (logo/symbol is now final, see above).
3. Real Printful/Printify variant mappings (`providerVariantMappings` is `{}`/`PLACEHOLDER` everywhere) —
   fill in once real POD products exist.
4. One shared product data source instead of the two hand-maintained catalog copies (frontend + server).
5. A real database for orders — `InMemoryOrderRepository` in `server/src/data/db.ts` loses everything on
   restart; swap in a Postgres/Supabase-backed implementation of the same `OrderRepository` interface.
6. Stripe/Printful/Printify keys are now connected (see the 2026-09-26 update above for exactly what's set
   and what's missing) — this reverses the original "don't connect yet" instruction, but only because the
   user explicitly handed over keys unprompted. Keep the general rule for anything *not* explicitly
   provided: don't go proactively asking for more keys/credentials in a given session unless told to.

## Update (2026-09-28) — the site is now live on Render at wakeinthedream.com

Deployed to Render with a Postgres (Neon) backend, real payment/fulfillment/Discord/Cloudinary keys, a full
admin panel (product CRUD with Cloudinary image upload, category/subcategory management, order viewing,
login+password auth), and optional customer accounts with order history. Since then, three more fixes went
in from user-reported issues, all pushed and confirmed live:

- **Header nav bug**: SHOP and NEW DROP both underlined simultaneously — react-router's `NavLink` only
  matches on `pathname`, and both links point at `/shop` (one plain, one with `?collection=New%20Drop`).
  Replaced with a custom active-match in `Header.tsx` that also compares the `collection` query param.
- **Admin panel mobile responsiveness**: `AdminLayout`'s header nav, `AdminCategories`'s add-group/add-
  subgroup forms, and `AdminProductForm`'s field grids were fixed-width/fixed-column and didn't adapt below
  ~600px. Made them stack vertically / wrap on small screens.
- **Customer email verification**: registration now requires entering a 6-digit code sent to the customer's
  email before the account can log in (`server/src/lib/verificationCode.ts` for generation/hashing/expiry,
  `server/src/lib/email.ts` for sending via Resend's REST API). **`RESEND_API_KEY` has not been provided** —
  until it is, `sendVerificationEmail` falls back to logging the code server-side instead of emailing it
  (mirrors the `MockProvider` fallback pattern for fulfillment), so registration works in dev but real
  customers in production won't receive an actual email yet. Set `RESEND_API_KEY` (and optionally
  `EMAIL_FROM`, defaults to `WITD <onboarding@resend.dev>`) as a Render env var to turn on real sending —
  Resend's free tier needs no domain verification if sending from `onboarding@resend.dev`.

## Update (2026-12-28): storefront rebuild

- **What the site shows first is a setting, not code.** Admin > Homepage (`/admin/homepage`, stored in the
  `site_settings` table, defaults in `server/src/lib/merchandising.ts`) holds the hero piece, New Drop, Featured,
  shop order, bestsellers, "show the back first" and how many days NEW lasts. NEW comes from `createdAt`;
  BESTSELLER is only ever what the owner lists there.
- **Hero garment:** a piece needs cut-outs in `public/assets/hero/<slug>-{front,back}-{520,820,1240}.webp` and an
  entry in `src/data/hero.ts`. Without them its normal photo is used.
- **Specs** live in `src/lib/garmentSpecs.ts`, checked against the supplier. A new product shows none until it is
  listed there or tagged `blank:<key>`; themes work the same way (`src/lib/themes.ts` or a `theme:<key>` tag).
- **Photos on a model** are files, not database rows, listed in `src/data/wornPhotos.json`. Four pieces come from the
  Printful archives in Downloads (`scripts/build_worn_photos.py`), 53 from Printful's mockup generator. The print must
  sit exactly where the shop's flat photo shows it, so its place is measured, never guessed. Hoodie prints are wider
  than the area Printful draws on a model (it cuts them off), so those are laid onto photos of the blank hoodie.
  Every color of every piece is shown on a person (a test checks it), and changing the color keeps the same pose
  (`sameShot`). Printful has no model photos for the three camouflage hoodie colors, Ancient Dream, The Freedom to
  Choose and Sunwashed Trucker Cap, so those are composed: the real camouflage cloth on people in the same hoodie, our
  own cap photo on a woman in a similar cap, and the other two on people in the same maker's hoodie of the same cut,
  in the color of our flat photo (Ancient Dream without the front pocket, which it doesn't have). A new color of these
  needs the same work; the scripts are in `.claude/worn-mockups`. Those three pieces also keep close-ups of the artwork
  (`scripts/build_closeups.py`). Newer ones are stored once, as
  `<name>.webp` (1400x1750) and `<name>-96x120.jpg`; `server/src/routes/photo.ts` makes the sizes in between.
- **Photos are ready-made** in `public/photo` (WebP, 600 and 900 px wide, 96 for uploads), made by
  `scripts/build_ready_photos.py`. Run it after adding pieces or photos: a photo without a ready file still works, but
  the small live server has to fetch and convert it while the shopper waits, 2-7 s when several are asked for at once
  (measured 2026-12-31). Phones get the 900 px file, the 1400 px one comes with zooming (ready-made only for the photos a page opens with), and the gallery fetches the
  other colors' photos once the swatches come into view (`useOtherColors`).
- **Garment photos are cut tight**, so anything that shows one uses the `photo-air` class (src/styles/index.css) for
  an even margin. Photos on a model don't get it. A new color without its own photo on a model borrows the closest color's,
  with "Shown in …" on it (`otherColor`, src/lib/productPhotos.ts).
- **The backdrop behind a garment** is CSS, not part of the photo: `photoCut(base)` (src/lib/photoCut.ts) gives the
  tile class and the garment's outline. It is one color for every garment; a thin light along the outline (`cut-light`,
  around the `<img>`) keeps black ones visible. The lines are a fractal drawn from the piece's slug, its kind set by
  the main theme (src/lib/fractal.ts), and appear after the photo (`Backdrop.tsx`, `useFractal.ts`).
  Keep them still, soft, and made of
  few plain shapes, with lines as wide as the gaps between them (the width is worked out per drawing): moving, thin or
  dense lines gave the owner sore eyes. New products need nothing: an upload with a transparent background saves its
  outline too (server/src/lib/cutOut.ts). A bulk script must call `uploadProductImage` from server/dist/lib/r2.js
  instead of a copy of it, or its photos keep the old plain background. `scripts/build_photo_cuts.py` covers the
  photos from before that.
- **The quiz** (`src/lib/quiz.ts`, `/discover`) answers two things: a theme and a kind of garment
  (`?result=time&wear=hoodies`). The result is two shelves of products, not a
  single pick. `QuizMark` draws one line of the logo per question, so its line count must match; the order is dealt anew every time. All seven questions
  are answered in one place (`Quiz.tsx`, same on the homepage and `/discover`), lying in one grid cell so the page
  never changes height. The mark is drawn on a hoodie without a print (`public/assets/quiz/`, put together from the
  store's own midweight hoodie photos, framed exactly like them). The move to the result goes through `smoothly()`
  (src/lib/smoothly.ts): same tile, so the print of the piece they got seems to come up on the hoodie.
- **Sharing a result** (`ShareResult.tsx`, `src/lib/shareResult.ts`): plain links to each network's own post page, no
  scripts of theirs. Instagram and TikTok take no links, so they get a 9:16 picture drawn in the browser. A shared link
  carries `&piece=<slug>`; the server gives it its own title and picture (`server/src/lib/sharePicture.ts`, served as
  `/api/share/<slug>/card.jpg` and `garment.webp`). Links always point to the live address, also from a local copy.
  Whoever opens an address with `piece` sees it as someone else's result, with the test as the main button.
- **Filters live in the address** (`src/lib/catalogUrl.ts`). `BrowserRouter` runs with `useTransitions={false}` on
  purpose; see the note in `src/main.tsx`.
- Every UI string goes in all four `src/i18n/locales/*.json`; a test fails if one is missing. Only English is
  bundled, the rest load on demand.
- Tests: `npm test` in the root and in `server/`. Never point a test at `server/.env`: the Stripe key is live.

## Update (2026-12-30): full audit, branch `feature/full-audit-2026-12-30`

- **Admin > Content** (`/admin/content`, same `site_settings` row as Homepage) holds drops, first colors of cards,
  labels, collections, the state of the community page, customer photos and the brand's origin text. Empty means the
  block is not shown. A draft drop must never reach `/api/merchandising` (`publicMerchandising`, tested).
- **Size charts** (`src/lib/sizeCharts.ts`) keep body and garment measurements apart. The supplier sometimes publishes a
  flat garment width as "Chest"; the test catches that. Fit text comes from the chart, not from the product.
- **Shipping** is charged by `server/src/lib/shipping.ts` and shown from `src/lib/store.ts`; a test compares them.
  `SHIPPING_RULES` (by country or piece) is empty until the owner approves prices. Never write "free returns".
- **The product list is asked for per language** (`?view=storefront&lang=fr`): the address is in `index.html`,
  `ProductsContext.tsx` and `ssrHtml.ts`, change all three together.
- `vite.config.ts` imports `garmentSpecs.ts`, `themes.ts` and `types/product.ts`, so those three must not import other
  files from `src`. If a build ever leaves `.js`/`.d.ts` files next to them, delete those: tests would read them instead.
- One paid order lets one Discord account in (`claimForDiscord`).
- **The first photo on a phone comes with the page itself** (`server/src/lib/firstPaint.ts`), outside `#root`, exactly where the
  app then draws it; `src/lib/firstPaint.ts` removes it. Its distances (102px header, 72px, 192px) belong to Header, ProductDetail
  and Shop: change the space above the first photo there and change them here too, or the photo jumps.
- **Large photos are WebP, made by the server on demand** (`/api/photo/...`, `server/src/routes/photo.ts`, kept in memory). The page
  (`src/lib/productImage.ts`) and the server (`server/src/lib/photoFile.ts`) must build the same address; a test compares them.
  Emails, link previews and small sizes stay JPG.
- **Reviews** come only from an order that is paid and shipped (`server/src/routes/reviews.ts`, table `reviews`) and show only after
  approval in Admin > Reviews. The rating in structured data is counted from approved ones only. Never write one ourselves.
- **More views and videos of a piece**, and how long a purchase opens the community, are in Admin > Content (`media`, `communityAccess`).
- **Placeholders keep the real height** (`ProductDetailSkeleton`, the story on About): shorter than the screen, and the footer jumps.
- **Page text without scripts** (2027-01-02): `src/lib/plainPages.ts` writes the words of About, Help, legal, community and home,
  and what each piece is made of, into `dist/seo/*.json` at build time; the server puts them in `<noscript>`. A new section on
  one of those pages belongs there too. `/shop?page=N` has its own canonical; filters keep the plain one.
- Security headers are in `server/src/lib/securityHeaders.ts`. A wrong option there stops the server at startup, which unit
  tests of other files don't show: start the built server once before a release.
- **Back in stock** (2027-01-02): "Notify me" on a sold-out piece saves the address (`server/src/routes/restock.ts`, table
  `restock_requests`). Saving the piece as in stock in the admin panel sends each of them one email and deletes the address
  (`server/src/lib/restock.ts`). Changing availability in the database by hand sends nothing.
- **A tap must show within 200 ms on a slow phone.** What made it slow was redrawing things that hadn't changed: every component reads
  the language from one place (`src/context/LocaleContext.tsx`), cards and the product page use `useAddToCart`, not `useCart`,
  and the shop's grid follows the filters a moment later (`useDeferredValue` in `Catalog.tsx`).
- The page uses the whole iPhone screen (`viewport-fit=cover`), so anything fixed to an edge needs `env(safe-area-inset-*)`.
  Form fields are 16 px or larger: below that an iPhone zooms the page on tap.
- **What is printed where** comes from the files on each Printful product, not from the photos: 11 tees also carry the mark on the
  left sleeve (`hasSleeveMark` in `src/lib/garmentSpecs.ts`). Checked against Printful 2027-01-02: all 3479 color and size pairs
  lead to the right item, and all 60 prints match the photos. Do the same for every new piece. "Beyond the Comfort of Ignorance"
  is called "Beyond the Known" inside Printful; the print is right.
- Six names stored in capitals are shown as ordinary titles by `server/src/lib/productName.ts`.
- Check types with `npx tsc -b`: a plain `tsc --noEmit` reads an old copy of `types/product.ts` and reports false errors.
- **"View artwork"** shows web copies of the prints (`public/assets/artwork`, `scripts/build_artwork.py`, list in
  `src/data/artwork.json`). The words on each print are in `src/data/printedWords.json`: search finds them, screen readers read them.
  A new piece needs both only if it should have this; without them the button shows the garment photo.
- **Brand story and Drop 001** are texts in `server/src/data/brandStory.ts`, used until the owner saves others in Admin > Content.
  They speak of an idea, never of people, places or dates.
- **Server errors** reach the shopper by `code` (checkout) or through `src/lib/serverMessage.ts` (account), translated. A new
  English sentence on the server needs an entry there.
- **Campaign tags** (five `utm_*`) stay with the visit and are saved with the order (`campaign`). `src/lib/adEvents.ts` is the only
  door for outside advertising scripts; nothing is connected, and nothing passes without consent.
- **Fonts** are our own files (`src/assets/fonts`), no Google Fonts.
- Paying can be tried without Stripe: run the server with a stand-in for the `stripe` package. Never with the live key.
