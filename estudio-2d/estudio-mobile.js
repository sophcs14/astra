/* Estúdio 2D no iPad e no celular: gestos de toque e instalação como app (PWA); o layout empilhado fica em #responsivo no index.html. Só visual; não muda dados. */
(()=>{'use strict';
const css=document.createElement('style');css.id='mobileCss';
css.textContent=`
/* iPad/celular: não selecionar texto nem dar zoom de duplo toque no palco; o layout empilhado está em #responsivo (index.html) */
#palco,#palcoBox,#ferr,#tlBarra{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
#palcoBox{touch-action:pan-x pan-y pinch-zoom}#palco{touch-action:none}
@media (max-width:900px){#proHub{width:100vw!important}}
`;document.head.append(css);
/* PWA: manifesto + service worker (só onde o navegador permite: https ou localhost) */
const L=(rel,href,extra={})=>{const l=document.createElement('link');l.rel=rel;l.href=href;Object.assign(l,extra);document.head.append(l)};
L('manifest','manifest.webmanifest');L('apple-touch-icon','icone.svg');
for(const[n,c]of[['apple-mobile-web-app-title','Estúdio 2D'],['apple-mobile-web-app-status-bar-style','black-translucent']]){const m=document.createElement('meta');m.name=n;m.content=c;document.head.append(m)}
if('serviceWorker'in navigator&&(location.protocol==='https:'||['localhost','127.0.0.1'].includes(location.hostname)))navigator.serviceWorker.register('sw.js').catch(()=>{});
/* pede armazenamento persistente para o cache de puppets e projetos não ser apagado pelo iOS/Safari */
try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist()}catch(e){}
})();
