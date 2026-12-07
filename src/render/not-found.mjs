/** The raw 404 page.
 *
 *  Deliberately plain: no site stylesheet, no shell, no scripts from /assets.
 *  GitHub Pages serves this file for any address that does not match a built
 *  page. A tiny inline script fetches `404-splash.txt` and drops one random
 *  line under the heading, Minecraft-style. [OpenCode, 2026-12-07]
 */
import { escapeHtml, safeCanonical } from './html.mjs';

export const NOT_FOUND_ROUTE = '/404.html';
export const SPLASH_ROUTE = '/404-splash.txt';

export function renderNotFound({ site = {} } = {}) {
  const baseUrl = safeCanonical(site.baseUrl, 'https://fsfm.port82.net/');
  const siteName = escapeHtml(site.siteName || 'Fake Space Fog Machine');
  const canonical = escapeHtml(new URL('404.html', baseUrl).href);
  const title = `404 | ${siteName}`;
  const description = `That address does not point to a page on ${siteName}.`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${description}">
<meta name="robots" content="noindex, follow">
<link rel="canonical" href="${canonical}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${siteName}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${canonical}">
</head>
<body>
<h1>404 Not Found</h1>
<p id="splash"></p>
<p>That address does not point to a page on ${siteName}.</p>
<p><a href="/">Go home</a> or <a href="/albums/the-early-bird/">listen to The Early Bird....</a></p>
<script>
fetch('${SPLASH_ROUTE}')
  .then(function (response) { return response.ok ? response.text() : ''; })
  .then(function (text) {
    var lines = text.split(/\\r?\\n/).map(function (line) { return line.trim(); }).filter(Boolean);
    if (lines.length) document.getElementById('splash').textContent = lines[Math.floor(Math.random() * lines.length)];
  })
  .catch(function () {});
</script>
</body>
</html>
`;
}
