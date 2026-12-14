/** Refresh the frozen embed posters with real provider screenshots.
 *
 *  Each third-party embed (Spotify artist, Discord, Bandsintown, album Spotify)
 *  is rendered at the exact size its facade uses on the live page, then
 *  screenshotted at desktop, tablet and mobile widths. The resulting PNGs are
 *  what the idle page shows, so no provider iframe ever runs until a visitor
 *  asks for it.
 *
 *  A capture is only written when it passes dimension, byte-size and
 *  non-blank checks. Failed captures leave the previous poster untouched, so a
 *  provider outage can never publish a broken or empty image.
 *
 *  Usage:
 *    node scripts/capture-embed-previews.mjs
 *    node scripts/capture-embed-previews.mjs --only=spotify-artist
 *    node scripts/capture-embed-previews.mjs --viewport=mobile
 *    node scripts/capture-embed-previews.mjs --strict
 *
 *  Requires a built site in dist/ (run `npm run build` first) and Chrome.
 *  [Jesse + OpenCode, 2026-12-13]
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(root, 'dist');
const previewDir = path.join(root, 'media', 'images', 'embed-previews');
const BANDSINTOWN_SRC = 'https://widgetv3.bandsintown.com/main.min.js';

const viewports = [
  // dpr is the screenshot density: 2x makes desktop and tablet posters crisp on
  // retina displays, 3x matches modern phones. The CSS layout size is unchanged.
  // Widths follow the actual layout regimes (single-col wide mobile, single-col
  // 641-760, two-col tablet, desktop) so each poster matches its container width.
  // [Jesse + OpenCode, 2026-12-13]
  { key: 'desktop', width: 1440, height: 900, mobile: false, dpr: 2, suffix: '' },
  { key: 'tablet', width: 900, height: 900, mobile: false, dpr: 2, suffix: '-tablet' },
  { key: 'wide-mobile', width: 760, height: 1024, mobile: false, dpr: 2, suffix: '-wide-mobile' },
  { key: 'mobile', width: 640, height: 900, mobile: false, dpr: 3, suffix: '-mobile' }
];

// Bandsintown renders on the events window's near-white body. Both the harness
// and the live facade use this flat colour so the frozen poster and the loaded
// widget cannot show a two-tone background. Keep the inner widget layers
// transparent exactly like the site does.
const BANDSINTOWN_BACKDROP = '#fafcfe';

const args = new Set(process.argv.slice(2));
const strict = args.has('--strict');
const argValue = (name) => process.argv.slice(2).find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3) || '';
const only = new Set(argValue('only').split(',').map((value) => value.trim()).filter(Boolean));
const viewportFilter = new Set(argValue('viewport').split(',').map((value) => value.trim()).filter(Boolean));

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const readJson = (relative) => JSON.parse(fs.readFileSync(path.join(root, relative), 'utf8'));

/* ---------------------------------------------------------------- targets */

function previewBase(previewImage) {
  return path.basename(String(previewImage || '')).replace(/\.png$/i, '');
}

function buildTargets() {
  const homepage = readJson('content/site/homepage.json');
  const targets = [];
  for (const section of homepage.sections || []) {
    const content = section.content || {};
    if (!content.previewImage) continue;
    if (section.type === 'embed-window' && (content.provider === 'spotify' || content.provider === 'discord')) {
      targets.push({
        key: previewBase(content.previewImage),
        page: '/',
        provider: content.provider,
        type: 'iframe',
        url: content.url,
        content
      });
    } else if (section.type === 'bandsintown-events') {
      targets.push({
        key: previewBase(content.previewImage),
        page: '/',
        provider: 'bandsintown',
        type: 'bandsintown',
        content
      });
    }
  }

  const albumFolder = path.join(root, 'content', 'site', 'albums');
  if (fs.existsSync(albumFolder)) {
    for (const name of fs.readdirSync(albumFolder).filter((file) => file.endsWith('.json')).sort()) {
      const album = JSON.parse(fs.readFileSync(path.join(albumFolder, name), 'utf8'));
      const spotify = album.templateData?.spotify;
      if (!spotify?.previewImage || !spotify?.embedUrl) continue;
      targets.push({
        key: previewBase(spotify.previewImage),
        page: album.identity?.route || '/',
        provider: 'spotify',
        type: 'iframe',
        url: spotify.embedUrl,
        content: spotify
      });
    }
  }

  const seen = new Set();
  return targets.filter((target) => {
    if (!target.url && target.type === 'iframe') return false;
    if (seen.has(target.key)) return false;
    seen.add(target.key);
    return true;
  });
}

function bandsintownAttributes(content) {
  const attrs = {
    'data-artist-name': content.artistName,
    'data-app-id': content.appId,
    'data-display-details': content.displayDetails !== false,
    'data-display-lineup': content.displayLineup !== false,
    'data-display-start-time': content.displayStartTime !== false,
    'data-display-local-dates': content.displayLocalDates !== false,
    'data-local-dates-position': content.localDatesPosition || 'tab',
    'data-font': content.font || 'Segoe UI',
    'data-follow-section-position': content.followSectionPosition || 'hidden',
    'data-follow-section-alignment': content.followSectionAlignment || 'center',
    'data-follow-section-cta-text': content.followSectionCtaText || 'FOLLOW',
    'data-event-rsvp-position': content.eventRsvpPosition || 'hidden',
    'data-play-my-city-position': content.playMyCityPosition || 'bottom',
    'data-play-my-city-alignment': content.playMyCityAlignment || 'center',
    'data-play-my-city-cta-icon': content.playMyCityCtaIcon !== false,
    'data-event-rsvp-only-show-icon': content.eventRsvpOnlyShowIcon !== false
  };
  return Object.entries(attrs)
    .map(([key, value]) => `${key}="${escapeHtml(String(value))}"`)
    .join(' ');
}

/* --------------------------------------------------------------- harness */

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderHarness(payload) {
  const width = Math.max(1, Math.round(payload.width));
  const height = Math.max(1, Math.round(payload.height));
  if (payload.type === 'bandsintown') {
    return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<style>html,body{margin:0;padding:0;overflow:hidden;background:${BANDSINTOWN_BACKDROP}}
#embed-harness{width:${width}px;height:${height}px;overflow:hidden;background:${BANDSINTOWN_BACKDROP}}
.bit-container,.bit-widget-container,.bit-widget{background:transparent !important}</style></head>
<body><div id="embed-harness"><a class="bit-widget-initializer" ${bandsintownAttributes(payload.content || {})}>&nbsp;</a></div>
<script src="${BANDSINTOWN_SRC}" async charset="utf-8"></script></body></html>`;
  }
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<style>html,body{margin:0;padding:0;overflow:hidden;background:#121212}
#embed-harness{display:block;width:${width}px;height:${height}px;border:0;background:#121212}</style></head>
<body><iframe id="embed-harness" src="${escapeHtml(payload.url)}" title="Embed poster" width="${width}" height="${height}"
 allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" allowfullscreen
 referrerpolicy="strict-origin-when-cross-origin"></iframe></body></html>`;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.lrc': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8'
};

function createServer() {
  return http.createServer((request, response) => {
    let url;
    try {
      url = new URL(request.url, 'http://127.0.0.1');
    } catch {
      response.writeHead(400).end('Bad request');
      return;
    }

    if (url.pathname.startsWith('/__harness/')) {
      try {
        const payload = JSON.parse(Buffer.from(url.pathname.slice('/__harness/'.length), 'base64url').toString('utf8'));
        response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
        response.end(renderHarness(payload));
      } catch (error) {
        response.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' }).end(String(error));
      }
      return;
    }

    let relative = decodeURIComponent(url.pathname);
    if (relative.endsWith('/')) relative += 'index.html';
    const absolute = path.join(distDir, relative);
    if (!absolute.startsWith(distDir)) {
      response.writeHead(403).end('Forbidden');
      return;
    }
    if (!fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) {
      response.writeHead(404).end('Not found');
      return;
    }
    response.writeHead(200, {
      'content-type': MIME[path.extname(absolute).toLowerCase()] || 'application/octet-stream',
      'cache-control': 'no-store'
    });
    fs.createReadStream(absolute).pipe(response);
  });
}

/* ------------------------------------------------------------------- CDP */

class Cdp {
  constructor(socket) {
    this.socket = socket;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    socket.onmessage = (event) => {
      const message = JSON.parse(event.data);
      if (message.id && this.pending.has(message.id)) {
        const { resolve, reject } = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.error) reject(new Error(message.error.message || 'CDP error'));
        else resolve(message.result);
        return;
      }
      if (message.method && this.listeners.has(message.method)) {
        for (const listener of this.listeners.get(message.method)) listener(message.params);
      }
    };
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  on(method, listener) {
    if (!this.listeners.has(method)) this.listeners.set(method, new Set());
    this.listeners.get(method).add(listener);
    return () => this.listeners.get(method)?.delete(listener);
  }

  waitFor(method, timeout = 30000) {
    return new Promise((resolve, reject) => {
      const off = this.on(method, (params) => { clearTimeout(timer); off(); resolve(params); });
      const timer = setTimeout(() => { off(); reject(new Error(`Timed out waiting for ${method}`)); }, timeout);
    });
  }
}

function findChrome() {
  const candidates = process.env.CHROME_PATH ? [process.env.CHROME_PATH] : [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return candidates[candidates.length - 1];
}

async function connect(port) {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    try {
      const version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = list.find((entry) => entry.type === 'page');
      if (version && page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch {
      /* Chrome is still starting. */
    }
    await sleep(200);
  }
  throw new Error('Could not connect to Chrome DevTools.');
}

async function openSocket(url) {
  const socket = new WebSocket(url);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = () => reject(new Error('WebSocket failed'));
  });
  return socket;
}

async function evaluate(cdp, expression) {
  const result = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text || 'Evaluation failed');
  }
  return result.result.value;
}

/* -------------------------------------------------------------- analysis */

function decodePng(buffer) {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let index = 0; index < signature.length; index += 1) {
    if (buffer[index] !== signature[index]) throw new Error('Not a PNG');
  }
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const idat = [];
  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + length;
  }
  if (bitDepth !== 8) throw new Error(`Unsupported PNG bit depth ${bitDepth}`);
  if (interlace !== 0) throw new Error('Interlaced PNG is unsupported');
  const channels = colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 4 ? 2 : colorType === 0 ? 1 : 0;
  if (!channels) throw new Error(`Unsupported PNG color type ${colorType}`);

  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const out = Buffer.alloc(height * stride);
  let position = 0;
  for (let y = 0; y < height; y += 1) {
    const filter = raw[position++];
    const line = raw.subarray(position, position + stride);
    position += stride;
    const row = out.subarray(y * stride, (y + 1) * stride);
    const previous = y > 0 ? out.subarray((y - 1) * stride, y * stride) : null;
    for (let x = 0; x < stride; x += 1) {
      const a = x >= channels ? row[x - channels] : 0;
      const b = previous ? previous[x] : 0;
      const c = x >= channels && previous ? previous[x - channels] : 0;
      let value = line[x];
      if (filter === 1) value = (value + a) & 255;
      else if (filter === 2) value = (value + b) & 255;
      else if (filter === 3) value = (value + ((a + b) >> 1)) & 255;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        value = (value + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255;
      } else if (filter !== 0) {
        throw new Error(`Unsupported PNG filter ${filter}`);
      }
      row[x] = value;
    }
  }
  return { width, height, channels, data: out };
}

function analyzePng(buffer, expected) {
  const info = decodePng(buffer);
  if (info.width !== expected.width || info.height !== expected.height) {
    throw new Error(`Expected ${expected.width}x${expected.height}, got ${info.width}x${info.height}`);
  }
  const step = Math.max(1, Math.floor(Math.sqrt((info.width * info.height) / 24000)));
  const colors = new Set();
  let min = 255;
  let max = 0;
  let sum = 0;
  let count = 0;
  for (let y = 0; y < info.height; y += step) {
    for (let x = 0; x < info.width; x += step) {
      const index = (y * info.width + x) * info.channels;
      const r = info.data[index];
      const g = info.data[index + 1];
      const b = info.data[index + 2];
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      min = Math.min(min, luma);
      max = Math.max(max, luma);
      sum += luma;
      count += 1;
      colors.add(((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4));
    }
  }
  const stats = { width: info.width, height: info.height, bytes: buffer.length, min, max, mean: sum / count, colors: colors.size };
  if (buffer.length < 1500) throw new Error(`Image is suspiciously small (${buffer.length} bytes)`);
  if (stats.colors < 4 || stats.max - stats.min < 10) throw new Error('Image looks blank');
  return stats;
}

/* ---------------------------------------------------------------- capture */

async function measureSizes(cdp, baseUrl, pages, selectedViewports) {
  const sizes = {};
  for (const viewport of selectedViewports) {
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: viewport.width,
      height: viewport.height,
      deviceScaleFactor: 1,
      mobile: viewport.mobile
    });
    for (const page of pages) {
      sizes[viewport.key] ||= {};
      const loaded = cdp.waitFor('Page.loadEventFired', 30000).catch(() => {});
      await cdp.send('Page.navigate', { url: new URL(page, baseUrl).href });
      await loaded;
      await sleep(500);
      const rects = await evaluate(cdp, `(() => {
        const out = {};
        document.querySelectorAll('[data-embed-provider]').forEach((element) => {
          const provider = element.getAttribute('data-embed-provider');
          if (!provider || out[provider]) return;
          const rect = element.getBoundingClientRect();
          out[provider] = { width: Math.round(rect.width), height: Math.round(rect.height) };
        });
        return out;
      })()`);
      sizes[viewport.key][page] = rects || {};
    }
  }
  return sizes;
}

async function captureTarget(cdp, baseUrl, target, viewport, size) {
  const dpr = viewport.dpr || 1;
  const payload = {
    type: target.type,
    width: size.width,
    height: size.height,
    url: target.url || '',
    content: target.content || {}
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const harnessUrl = `${baseUrl}/__harness/${encoded}`;

  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: Math.max(viewport.width, size.width + 40),
    height: Math.max(viewport.height, size.height + 40),
    deviceScaleFactor: dpr,
    mobile: viewport.mobile
  });

  let lastError = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const loaded = cdp.waitFor('Page.loadEventFired', 30000).catch(() => {});
    await cdp.send('Page.navigate', { url: harnessUrl });
    await loaded;
    await sleep(target.type === 'bandsintown' ? 5000 + attempt * 1500 : 4000 + attempt * 1500);

    if (target.type === 'bandsintown') {
      const ready = await evaluate(cdp, `(() => {
        const widget = document.querySelector('.bit-widget, .bit-widget-container');
        if (!widget) return { ready: false };
        const text = (document.querySelector('#embed-harness')?.innerText || '').trim();
        return { ready: text.length > 0, text: text.slice(0, 200) };
      })()`);
      if (!ready?.ready) {
        lastError = new Error('Bandsintown widget did not render any text');
        continue;
      }
    }

    const shot = await cdp.send('Page.captureScreenshot', {
      format: 'png',
      fromSurface: true,
      captureBeyondViewport: false,
      clip: { x: 0, y: 0, width: size.width, height: size.height, scale: 1 }
    });
    const buffer = Buffer.from(shot.data, 'base64');
    return { buffer, stats: analyzePng(buffer, { width: size.width * dpr, height: size.height * dpr }) };
  }
  throw lastError || new Error('Capture failed');
}

function writeAtomic(file, buffer) {
  const temp = `${file}.tmp`;
  fs.writeFileSync(temp, buffer);
  fs.renameSync(temp, file);
}

async function freePort() {
  const server = http.createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  return port;
}

/* ------------------------------------------------------------------- main */

async function main() {
  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    throw new Error('dist/ is missing. Run `npm run build` before capturing posters.');
  }
  fs.mkdirSync(previewDir, { recursive: true });
  // Remove half-written captures from an interrupted run.
  for (const file of fs.readdirSync(previewDir)) {
    if (file.endsWith('.tmp')) fs.rmSync(path.join(previewDir, file), { force: true });
  }

  const targets = buildTargets().filter((target) => !only.size || only.has(target.key) || only.has(target.provider));
  if (!targets.length) throw new Error('No embed targets matched the content.');
  const selectedViewports = viewports.filter((viewport) => !viewportFilter.size || viewportFilter.has(viewport.key));
  if (!selectedViewports.length) throw new Error('No viewports matched --viewport.');

  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const port = await freePort();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'fsfm-poster-'));
  const chrome = spawn(findChrome(), [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--disable-gpu',
    '--hide-scrollbars',
    '--mute-audio',
    'about:blank'
  ], { stdio: 'ignore' });

  let cdp;
  try {
    const socketUrl = await connect(port);
    cdp = new Cdp(await openSocket(socketUrl));
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');

    const pages = [...new Set(targets.map((target) => target.page))];
    console.log(`Measuring ${pages.length} page(s) across ${selectedViewports.length} viewport(s)…`);
    const sizes = await measureSizes(cdp, baseUrl, pages, selectedViewports);

    let written = 0;
    let unchanged = 0;
    let failed = 0;
    const failures = [];

    for (const target of targets) {
      for (const viewport of selectedViewports) {
        const size = sizes[viewport.key]?.[target.page]?.[target.provider];
        if (!size || size.width < 120 || size.height < 80) {
          failed += 1;
          failures.push(`${target.key}/${viewport.key}: facade size not found`);
          continue;
        }
        const file = path.join(previewDir, `${target.key}${viewport.suffix}.png`);
        try {
          process.stdout.write(`Capturing ${target.key} (${viewport.key}, ${size.width}x${size.height})… `);
          const shot = await captureTarget(cdp, baseUrl, target, viewport, size);
          const previous = fs.existsSync(file) ? fs.readFileSync(file) : null;
          if (previous && previous.equals(shot.buffer)) {
            unchanged += 1;
            console.log('unchanged');
            continue;
          }
          writeAtomic(file, shot.buffer);
          written += 1;
          console.log(`ok (${shot.stats.bytes} bytes, ${shot.stats.colors} colors)`);
        } catch (error) {
          failed += 1;
          const existing = fs.existsSync(file);
          failures.push(`${target.key}/${viewport.key}: ${error.message}${existing ? ' (kept previous poster)' : ''}`);
          console.log(`skipped (${error.message})`);
        }
      }
    }

    console.log(`\n${written} written, ${unchanged} unchanged, ${failed} skipped.`);
    for (const failure of failures) console.warn(`  ! ${failure}`);

    // Only a target with no usable poster at all is fatal. A skipped capture
    // keeps the previous image, so a provider outage cannot break the site.
    const missing = targets.filter((target) => !selectedViewports.some((viewport) => fs.existsSync(path.join(previewDir, `${target.key}${viewport.suffix}.png`))));
    if (missing.length) throw new Error(`No poster exists for: ${missing.map((target) => target.key).join(', ')}`);
    if (strict && failed > 0) throw new Error(`${failed} capture(s) were skipped.`);
  } finally {
    try { cdp?.socket.close(); } catch { /* already closed */ }
    try { chrome.kill(); } catch { /* already stopped */ }
    await new Promise((resolve) => server.close(resolve));
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* best effort */ }
  }
}

main().catch((error) => {
  console.error(`\nPoster capture failed: ${error.message}`);
  process.exitCode = 1;
});
