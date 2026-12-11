/* SOC Command app service worker.
   Lets the site install as a desktop app. It caches nothing except a
   small offline screen, so pages, labs and Supabase data are always live. */
const OFFLINE = `<!DOCTYPE html><meta charset="utf-8"><title>SOC Command — Offline</title>
<body style="margin:0;height:100vh;display:grid;place-items:center;background:#02060d;color:#3df0ff;font:20px monospace;text-align:center">
<div><div style="font-size:42px;margin-bottom:12px">LINK DOWN_</div>
<div style="color:#7fa3bf">SOC Command needs an internet connection.</div>
<button onclick="location.reload()" style="margin-top:24px;padding:10px 22px;background:#0f2640;color:#3df0ff;border:2px solid #3df0ff;font:18px monospace;cursor:pointer">RETRY</button></div>`;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', e => {
  if (e.request.mode !== 'navigate') return;          // everything else: browser handles it normally
  e.respondWith(fetch(e.request).catch(() =>
    new Response(OFFLINE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
});
