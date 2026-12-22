# ✦ Travel Journal

Turn trips into a book. Write about each day, add photos, pick a book template (or design your own), and export a print-ready PDF. It runs on the **web** and as a **mobile app** (iOS + Android), and both share one book engine.

> Status: **working MVP** (v0.1). Local-first: journals and photos stay on the device. No account and no server yet.

---

## What it does

**Design direction:** warm editorial with a hint of vintage scrapbook. Ivory · Sand · Sage · Forest · Terracotta · Ink, an editorial serif (Fraunces) with a clean sans (Inter), each paired with Noto Serif / Noto Sans Ethiopic so Amharic looks intentional.

| | Web (Next.js) | Mobile (Expo) |
|---|---|---|
| **Library**: "Your journeys" as real book covers (masonry), *continue where you left off*, greeting + profile | ✅ | ✅ |
| **Create journal in 5 steps**: name → dates & destination → cover photo → design (previewed with *your* cover) → first memory | ✅ | ✅ |
| **Editor**: entries & page navigation · live book · Write / Design | ✅ three columns | ✅ full-screen book + bottom toolbar (Memories, Design, Write, Book, Export) |
| Memories: title, date, place, elevation, coordinates, story, a line to remember, photos + captions, 5 page layouts | ✅ | ✅ |
| **6 book designs** with their own personality (below) + full customization saved as the journal's own style | ✅ | ✅ |
| **Book Preview Mode**: covers, two-page spreads, 3D page turns, single pages on phones | ✅ | ✅ (rotate for spreads) |
| PDF export | ✅ print → Save as PDF | ✅ real PDF (fonts embedded) → share / AirPrint |
| Move a journal between devices (`.journal.json` with photos) | ✅ | ✅ |

**Built-in designs**

| Design | Personality |
|---|---|
| **Editorial** (default) | Luxury travel magazine: ivory pages, masthead cover, Cormorant + light Inter, small uppercase labels, N° 01 chapters, drop caps, asymmetric photo layouts |
| **Photobook** | Photography first: off-white, thin Jost type, gallery cover, hairline separators, almost no decoration |
| **Trail Adventure** | Expedition notebook: forest/sand/charcoal/burnt orange, topographic contour maps, ▲ elevation + coordinates, route dividers, "Stage 01" |
| **Vintage Scrapbook** | Cream paper grain, polaroids, washi tape, travel stamps, postcard quotes, handwriting, scattered photos |
| **Classic Journal** | Hardcover travel book with serif type and ornaments |
| **Bold Magazine** | Big headlines, split cover, strong colour |

Customize anything: fonts and weights, text size, colours (palettes or exact), paper texture, cover style (magazine, gallery, full photo, framed, split, text only), photo frames, photo arrangement (even, asymmetric, scattered), motifs, page size, margins, dividers, chapter numbers, contents, page numbers.

The book has a cover, title page, contents (real page numbers), memories, a blank page if needed (books need an even page count), and a back cover.

---

## Run it

Requirements: **Node 20+** (22 recommended).

```bash
cd project
npm install            # installs all three workspaces

npm run web            # http://localhost:3000
npm run mobile         # Expo dev server: scan the QR code with Expo Go, or press i / a
npm test               # book engine tests
npm run typecheck      # core + web + mobile
npm run sample         # renders the demo book with every template → samples/*.html
```

Mobile notes:
- Built on **Expo SDK 58** with Expo Router. The modules used (file-system, print, sharing, image-picker, image-manipulator, document-picker, webview) are standard Expo modules. If Expo Go complains about one, make a development build: `npx expo run:ios` / `npx expo run:android`, or `npx eas-cli build --profile development`.
- Before publishing, change `ios.bundleIdentifier` / `android.package` in `apps/mobile/app.json` (they are set to `com.example.traveljournal`).

---

## How it's built

```
project/
├── packages/core/        @tj/core: shared TypeScript, no UI
│   ├── src/types.ts       Journal, JournalEntry, PhotoRef, BookTemplate
│   ├── src/templates.ts   built-in templates, fonts, page sizes, palettes
│   ├── src/layout.ts      pagination engine (mm-based)
│   ├── src/render.ts      book → HTML/CSS (print + screen modes, motifs, Ethiopic pairing)
│   ├── src/flipbook.ts    Book Preview Mode (page-turn flipbook, shared by web + mobile)
│   ├── src/sample.ts      demo journal + illustrated placeholder photos
│   └── test/              vitest
├── apps/web/             Next.js 16 (App Router), IndexedDB storage
└── apps/mobile/          Expo SDK 58 + Expo Router, file-system storage
```

**One book engine, two apps.** `@tj/core` turns `journal + template` into fixed-size pages, then into HTML with `@page` CSS:
- **Web** shows it in an iframe and prints it with the browser (Save as PDF).
- **Mobile** shows it in a WebView and makes the PDF with `expo-print`. Before printing, it downloads the template's Google Fonts once and embeds them, so the PDF uses the right fonts.

**Pagination** runs in core (not the browser), so preview, contents page numbers and the PDF all agree on both platforms. Text capacity is estimated from font size and per-font character widths, with a safety margin. Tests check that no page overflows and that all text is kept in order.

**Storage (local-first)**
- Web: IndexedDB (`journals`, `photos` as resized JPEG blobs, `templates`).
- Mobile: `Documents/journals/<id>.json`, `Documents/templates.json`, `Documents/photos/<id>.jpg` (2400 px for print) and `<id>_s.jpg` (900 px for fast preview).
- Photos are resized on import to max 2400 px (≈ 300 dpi on an A5 page).

---

## Known limits (MVP)

- **Web PDF** goes through the browser print dialog. Choose *Save as PDF*, and turn on *Background graphics* if colours are missing. A server-side renderer (below) would give a one-click download.
- **HEIC photos on the web:** Chrome can't read HEIC. Export as JPG first (Safari works). The mobile app converts automatically.
- **Dates on mobile** are typed as `YYYY-MM-DD` (no date picker yet).
- The mobile app has been type-checked and bundled for iOS + Android, but not yet run on a device.
- Text fitting is an estimate. It is tuned to stay safe, so pages can end slightly early, but text is never cut.
- Web fonts load from Google Fonts. Offline, the book uses system fonts.

---

## Roadmap to a public product

1. **Accounts + sync:** Supabase (Postgres + Storage + Auth) or Firebase. Keep local-first and sync in the background. The `.journal.json` bundle format is already the sync payload.
2. **Server PDF:** a small service (Playwright/Chromium) that renders the same HTML for one-click download and print-quality output, with CMYK/bleed for printers.
3. **Print-on-demand:** order a printed book (Lulu / Blurb / Peecho APIs). Needs 3 mm bleed + cover spine width from page count.
4. **Editor polish:** drag to reorder, per-photo crop/focus point, maps of the route, stickers, more layouts, undo.
5. **More templates + a template marketplace** (the template is plain JSON).
6. **Amharic UI** (i18n), and Ethiopian-calendar dates as an option.
7. **Ship:** web on Vercel / Cloudflare / any container host; mobile with `eas build` + `eas submit`; CI for tests + typecheck.
