# Fake Space Fog Machine

Static website for **Fake Space Fog Machine** (Jesse Scarsbrook), built from JSON content through shared renderers and deployed to GitHub Pages at `https://fsfm.port82.net`.

## Pages

| Route | Page | State |
|---|---|---|
| `/` | Homepage (Vista desktop, gadgets, marquee) | Published |
| `/albums/teb/` | The Early Bird.... (320 kbps MP3 release `teb`, synced LRC lyrics) | Published |
| `/albums/tkt/` | The Kebab Tape (cosmic BPM canvas, receipt player) | Unreleased draft — `publishing.published: false` |

`/the-early-bird.html` is a noindex redirect to `/albums/teb/`.

## Local checks

```sh
npm install
npm run check:all        # 370 tests + content validation + syntax checks
npm run check:tina       # Tina CMS schema audit
npm run test:tina:local  # local Studio/Tina smoke test
npm run predeploy-check  # production build + release audit
```

`npm run build` writes the **published** site to `dist/` (currently Homepage + The Early Bird). `npm run preview:drafts` writes a private preview including drafts to `preview-site/`; serve it locally with `python -m http.server 4273 --directory preview-site` and open `http://localhost:4273/`.

To audition the unreleased TKT masters locally without committing them, run `node scripts/local-tkt-masters.mjs` after `npm run preview:drafts` (the helper is listed in `.git/info/exclude` and copies the 7 MP3s into gitignored `preview-site/`).

## Audio & media hosting

- **Album masters**: GitHub Releases — `teb` (published, 7 MP3s) and `tkt` (private draft, 7 MP3s). Album JSONs use `player.audioBase` + bare filenames.
- **Miscellaneous audio** (header loop, tags, sound effect): published release `misc` with single-word slugs. Site URLs point at `https://github.com/mirrorlesssmoke/fsfm/releases/download/misc/...`.
- **Lyrics**: timed `.lrc` files in `lyrics/`, referenced via `lyricsFile` in album JSONs; `lyrics/instrumental.lrc` is shared by instrumental tracks.
- **Images / frozen embed posters**: local under `media/images/`.

## Content & architecture

- `content/site/*.json`, `content/site/albums/*.json` — JSON content and publishing flags.
- `src/render/*.mjs` — shared renderers; `src/core/*.mjs` — routes, parts, validation, font sets; `src/client/*.js` — player and page behaviours.
- `src/styles/site.css`, `src/styles/homepage-vista.css` — styling.
- `tina/config.js` + `scripts/dev-tina-preview.mjs` — local TinaCMS Studio.

## Tooling & notes

- `graphify-out/` holds the code knowledge graph (`graphify update .` refreshes it AST-only; see `AGENTS.md`).
- `WORKLOG.md` is tracked in git so the handoff history is version-controlled.
- `.github/workflows/deploy-pages.yml` deploys `dist/` on push to `main` — **keep `publishing.published: false` on TKT until the album is finished**.

## Deploy

```sh
npm run predeploy-check
git push origin main   # triggers GitHub Pages deployment
```
