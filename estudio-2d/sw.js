/* Service worker: guarda os arquivos do estúdio para abrir sem rede (iPad/celular). Só GET do mesmo site; nunca guarda /api nem /ollama. */
const V='estudio2d-v1',ARQ=['./','index.html','manifest.webmanifest','icone.svg'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(ARQ)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==location.origin||/\/(api|ollama)\//.test(u.pathname))return;
 e.respondWith(fetch(r).then(x=>{if(x.ok&&/\.(js|html|css|svg|webmanifest)$|\/$/.test(u.pathname)){const c=x.clone();caches.open(V).then(k=>k.put(r,c))}return x}).catch(()=>caches.match(r).then(m=>m||caches.match('index.html'))))});
