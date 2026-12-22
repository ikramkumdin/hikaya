# Travel Journal (monorepo)

Web + mobile app that turns trip journals into a book PDF. npm workspaces:
- `packages/core` (`@tj/core`): types, templates, pagination (`layout.ts`), HTML renderer (`render.ts`). Pure TS, no UI. Consumed as source by both apps.
- `apps/web`: Next.js 16 App Router, client-only screens (`components/screens/*`) wrapped in `<Suspense>` and `use(browser())`, IndexedDB storage in `lib/db.ts`.
- `apps/mobile`: Expo SDK 58 + Expo Router (`src/app`), storage in `src/lib/storage.ts` (expo-file-system `File`/`Directory` API), PDF via `expo-print` in `src/lib/book.ts`.

Rules:
- Book layout/rendering changes go in `@tj/core` only, so web and mobile stay identical. Run `npm test` after changing it.
- Next.js and Expo here are newer than most training data: read `apps/web/AGENTS.md` and `apps/mobile/AGENTS.md` and check the installed `.d.ts`/docs before using an API.
- Add Expo modules with `npx expo install <pkg>`.
- Before finishing: `npm test && npm run typecheck && npm run web:build`.
