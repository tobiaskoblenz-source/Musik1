// Only handle navigation to the remote. Never cache OAuth redirects, music data or commands.
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.mode !== 'navigate') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname !== '/a9') return;
  event.respondWith(fetch(request).catch(() => new Response(
    `<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <meta name="theme-color" content="#0b0d10"><title>TANZ · Offline</title>
    <style>body{display:grid;place-items:center;min-height:90vh;background:#0b0d10;color:white;font:18px/1.45 system-ui}main{max-width:22em;padding:24px}b{color:#63ffca;letter-spacing:.14em}a{display:inline-block;background:#63ffca;border-radius:12px;padding:12px 20px;font-weight:bold;color:#0b0d10;text-decoration:none}</style>
    <main><b>TANZ</b><h1>Keine Verbindung</h1><p>Für die Fernbedienung brauchst du Internet. Prüfe das WLAN und versuche es erneut.</p><a href="/a9">Erneut verbinden</a></main></html>`,
    {headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}})));
});
