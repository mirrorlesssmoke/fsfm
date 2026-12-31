# Fake Space Fog Machine

Official static website for **Fake Space Fog Machine**, the solo project of UK artist Jesse Scarsbrook.

**Live:** https://fsfm.port82.net

## Pages

- `/` — Homepage
- `/albums/teb/` — *The Early Bird....* (debut album, 2026)

## Development

The site is generated from JSON content through shared renderers.

```sh
npm install
npm run check:all   # tests, content validation and syntax checks
npm run build       # writes the deployable site to dist/
```

Content lives in `content/site/`, timed lyrics in `lyrics/`, and renderers and styles in `src/`.
