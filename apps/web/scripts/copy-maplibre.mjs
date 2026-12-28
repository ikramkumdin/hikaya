// The map's drawing runs in a background worker that MapLibre loads from its own file. Next.js doesn't ship that file,
// so copy it into public/ (served at /maplibre/...) before each build. MapScreen points MapLibre at it.
import { copyFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const dist = path.dirname(require.resolve('maplibre-gl/package.json')) + '/dist';
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'maplibre');
mkdirSync(out, { recursive: true });
copyFileSync(path.join(dist, 'maplibre-gl-worker.mjs'), path.join(out, 'maplibre-gl-worker.mjs'));
console.log('maplibre worker copied');
