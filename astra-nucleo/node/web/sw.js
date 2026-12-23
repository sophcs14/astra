// Modo offline da Astra. O Estúdio 2D funciona inteiro sem rede (é só HTML/JS); o app principal precisa do servidor.
// Estratégia: rede primeiro (as páginas levam uma chave nova a cada execução) e, sem rede, a última cópia guardada neste aparelho.
const V = 'astra-v1';
const BASE = ['/estudio-2d/index.html', '/manifest.webmanifest', '/icone-192.png', '/icone-512.png', '/pwa.js'];
self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(V); await c.addAll(BASE).catch(() => {});
  try { const h = await (await fetch('/estudio-2d/index.html')).text(); const js = [...h.matchAll(/src="([^"]+\.js)"/g)].map(m => m[1]); await Promise.all(js.map(u => c.add(u).catch(() => {}))); } catch { }
  self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k !== V) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || /^\/(api|ollama|rede|ca\.crt)/.test(u.pathname) || u.pathname === '/parear.html') return;
  e.respondWith((async () => {
    const c = await caches.open(V);
    try { const r = await fetch(e.request); if (r.ok && r.status === 200 && r.type === 'basic') c.put(e.request, r.clone()); return r; }
    catch { const x = await c.match(e.request, { ignoreSearch: true }); if (x) return x; if (e.request.mode === 'navigate') { const i = await c.match('/estudio-2d/index.html'); if (i) return i; } return new Response('Sem conexão com o computador da Astra.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }); }
  })());
});
