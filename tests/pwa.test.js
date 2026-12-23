import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('el manifiesto configura una aplicación instalable con rutas relativas y sus iconos', async () => {
  const manifest = JSON.parse(await readFile(path.join(root, 'public/manifest.webmanifest'), 'utf8'));

  assert.equal(manifest.name, 'ingleseando');
  assert.equal(manifest.short_name, 'ingleseando');
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.background_color, '#f3f2ee');
  assert.equal(manifest.theme_color, '#f3f2ee');
  assert.deepEqual(manifest.icons.map(({ sizes, type, purpose }) => ({ sizes, type, purpose })), [
    { sizes: '192x192', type: 'image/png', purpose: 'any' },
    { sizes: '512x512', type: 'image/png', purpose: 'any maskable' }
  ]);
  for (const size of [192, 512]) {
    const png = await readFile(path.join(root, `public/icons/ingleseando-${size}.png`));
    assert.equal(png.readUInt32BE(16), size);
    assert.equal(png.readUInt32BE(20), size);
  }
  const appleIcon = await readFile(path.join(root, 'public/icons/ingleseando-180.png'));
  assert.equal(appleIcon.readUInt32BE(16), 180);
  assert.equal(appleIcon.readUInt32BE(20), 180);
});

for (const filename of ['index.html', 'login.html', 'test.html']) {
  test(`${filename} incluye metadatos de instalación móvil`, async () => {
    const html = await readFile(path.join(root, filename), 'utf8');

    assert.match(html, /<meta charset="UTF-8">\s*<meta name="viewport"/);
    assert.match(html, /name="viewport"[^>]+maximum-scale=1\.0/);
    assert.match(html, /name="viewport"[^>]+user-scalable=no/);
    assert.match(html, /name="viewport"[^>]+viewport-fit=cover/);
    assert.match(html, /<link rel="manifest" href="\.\/manifest\.webmanifest">/);
    assert.match(html, /name="apple-mobile-web-app-capable" content="yes"/);
    assert.match(html, /name="mobile-web-app-capable" content="yes"/);
    assert.match(html, /name="apple-mobile-web-app-status-bar-style" content="default"/);
    assert.match(html, /name="apple-mobile-web-app-title" content="ingleseando"/);
    assert.match(html, /<link rel="apple-touch-icon" href="\.\/icons\/ingleseando-180\.png">/);
  });
}

test('las páginas PWA desactivan el encadenamiento horizontal de overscroll', async () => {
  for (const filename of ['css/index.css', 'css/test.css']) {
    const css = await readFile(path.join(root, filename), 'utf8');
    assert.match(css, /html\s*\{[^}]*overscroll-behavior-x:\s*none;/s);
    assert.match(css, /body\s*\{[^}]*overscroll-behavior-x:\s*none;/s);
  }
});

test('el service worker mantiene destino e iconos dentro del subpath de GitHub Pages', async () => {
  const script = await readFile(path.join(root, 'public/sw.js'), 'utf8');
  const listeners = new Map();
  const notifications = [];
  const scope = 'https://dvorak3.github.io/ingleseando/';
  const self = {
    registration: {
      scope,
      async showNotification(titulo, opciones) {
        notifications.push({ titulo, opciones });
      }
    },
    addEventListener(tipo, listener) {
      listeners.set(tipo, listener);
    }
  };
  runInNewContext(script, { self, URL, console });

  let notificacionPendiente;
  listeners.get('push')({
    data: { json: () => ({ url: '/test.html?id=91' }) },
    waitUntil(pendiente) {
      notificacionPendiente = pendiente;
    }
  });
  await notificacionPendiente;

  assert.equal(notifications[0].opciones.data.destino, `${scope}test.html?id=91`);
  assert.equal(notifications[0].opciones.icon, `${scope}icons/ingleseando-192.png`);
  assert.equal(notifications[0].opciones.badge, `${scope}icons/ingleseando-192.png`);
});
