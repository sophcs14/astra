/* Estúdio 2D — interface adaptável (Ally e MacBook), zoom e movimento do palco, painéis com rolagem própria,
   linha do tempo redimensionável, trocas de boca/olhos/expressão escolhidas por chave e edição de cada parte do boneco
   (camada, posição da articulação, giro de repouso, comprimento, esconder). Não muda o formato do projeto: só acrescenta campos. */
(()=>{'use strict';
const N=window.Estudio2D,E=()=>window.__estudio,$=i=>document.getElementById(i);if(!N)return;

/* ---------- 1) layout: painéis com rolagem independente, colunas que cabem em telas menores ---------- */
const css=document.createElement('style');css.textContent=`
body{grid-template:auto minmax(45vh,1fr) auto/52px minmax(0,1fr) clamp(230px,22vw,320px)!important}
#ferr{overflow-y:auto;overflow-x:hidden;min-height:0;scrollbar-width:thin}
#ferr button{flex:0 0 40px}
aside{min-height:0;overscroll-behavior:contain}
#palcoBox{overflow:auto!important;place-items:safe center!important;min-height:0;min-width:0}
#palcoBox.arrastando{cursor:grabbing!important}#palcoBox.mao{cursor:grab}
footer{min-height:0;max-height:50vh;overflow:auto}
#tlBarra{gap:4px!important}#tlBarra button{min-height:24px;padding:2px 6px}#tlBarra label{white-space:nowrap}
#tlPuxador{height:7px;cursor:ns-resize;background:linear-gradient(var(--l),var(--l)) center/40px 3px no-repeat;flex:0 0 7px}
#tlPuxador:hover{background-color:var(--c2)}
#tlBarra{flex-wrap:wrap;overflow-x:auto}
#zoomPalco{position:fixed;display:flex;gap:4px;align-items:center;z-index:30;background:#000a;border-radius:8px;padding:3px 6px}
#zoomPalco button{min-height:24px;padding:0 7px}
@media (max-height:820px){#tl{height:150px}header{padding:4px 8px}header h1{display:none}}
@media (max-width:1100px){body{grid-template-columns:46px minmax(0,1fr) 230px!important}#ferr button{width:34px;height:34px;font-size:15px}}`;
document.head.append(css);

/* ---------- 2) zoom e movimento do palco ---------- */
let zoom=1;const box=$('palcoBox'),palco=$('palco');
const ajustar=()=>{const P=E().P,b=box.getBoundingClientRect(),k=Math.min((b.width-24)/P.largura,(b.height-24)/P.altura)*zoom;palco.style.width=P.largura*k+'px';palco.style.height=P.altura*k+'px';$('zoomVal').textContent=Math.round(zoom*100)+'%'};
const zb=document.createElement('div');zb.id='zoomPalco';zb.innerHTML='<button id="zMenos" title="Diminuir zoom (Ctrl + roda)">−</button><span id="zoomVal" class="s">100%</span><button id="zMais" title="Aumentar zoom (Ctrl + roda)">+</button><button id="zAjustar" title="Ajustar o palco à janela (centralizado)">Ajustar</button>';document.body.append(zb);const posZB=()=>{const b=box.getBoundingClientRect();zb.style.left=(b.left+8)+'px';zb.style.top=(b.bottom-zb.offsetHeight-8)+'px'};addEventListener('resize',posZB);new ResizeObserver(posZB).observe(box);
const mudarZoom=(z,cx,cy)=>{const b=box.getBoundingClientRect(),px=(cx??b.width/2)+box.scrollLeft,py=(cy??b.height/2)+box.scrollTop,ant=zoom;zoom=Math.min(8,Math.max(.25,z));ajustar();const r=zoom/ant;box.scrollLeft=px*r-(cx??b.width/2);box.scrollTop=py*r-(cy??b.height/2)};
$('zMais').onclick=()=>mudarZoom(zoom*1.25);$('zMenos').onclick=()=>mudarZoom(zoom/1.25);$('zAjustar').onclick=()=>{zoom=1;ajustar();box.scrollTo(0,0)};
box.addEventListener('wheel',e=>{if(!e.ctrlKey&&!e.metaKey)return;e.preventDefault();const b=box.getBoundingClientRect();mudarZoom(zoom*(e.deltaY<0?1.12:1/1.12),e.clientX-b.left,e.clientY-b.top)},{passive:false});
/* mover a tela: botão do meio, ou segurar Espaço e arrastar */
let espaco=false,arr=null;addEventListener('keydown',e=>{if(e.code==='Space'&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)&&zoom>1){espaco=true;box.classList.add('mao')}});addEventListener('keyup',e=>{if(e.code==='Space'){espaco=false;box.classList.remove('mao')}});
box.addEventListener('pointerdown',e=>{if(e.button===1||(espaco&&e.button===0)){e.preventDefault();e.stopPropagation();arr={x:e.clientX,y:e.clientY,l:box.scrollLeft,t:box.scrollTop};box.classList.add('arrastando');box.setPointerCapture(e.pointerId)}},true);
box.addEventListener('pointermove',e=>{if(!arr)return;box.scrollLeft=arr.l-(e.clientX-arr.x);box.scrollTop=arr.t-(e.clientY-arr.y)});
box.addEventListener('pointerup',()=>{arr=null;box.classList.remove('arrastando')});
/* o estúdio reajusta o palco ao mudar a janela ou o tamanho do projeto; o zoom é reaplicado logo depois */
addEventListener('resize',()=>requestAnimationFrame(ajustar));new MutationObserver(()=>{const w=parseFloat(palco.style.width),P=E().P,b=box.getBoundingClientRect(),k=Math.min((b.width-24)/P.largura,(b.height-24)/P.altura)*zoom;if(Math.abs(w-P.largura*k)>1)ajustar()}).observe(palco,{attributes:true,attributeFilter:['style','width','height']});

/* ---------- 3) linha do tempo redimensionável (fica guardada neste aparelho) ---------- */
const tl=$('tl'),ft=tl.closest('footer'),pux=document.createElement('div');pux.id='tlPuxador';pux.title='Arraste para mudar a altura da linha do tempo (duplo clique: padrão)';ft.prepend(pux);
const altTL=h=>{h=Math.max(90,Math.min(innerHeight*.45,h));tl.style.height=h+'px';localStorage.setItem('estudio.altTL',h);dispatchEvent(new Event('resize'))};
const salvo=+localStorage.getItem('estudio.altTL');if(salvo)altTL(salvo);
pux.addEventListener('pointerdown',e=>{const y0=e.clientY,h0=tl.getBoundingClientRect().height;pux.setPointerCapture(e.pointerId);const mv=ev=>altTL(h0-(ev.clientY-y0)),up=()=>{pux.removeEventListener('pointermove',mv);pux.removeEventListener('pointerup',up)};pux.addEventListener('pointermove',mv);pux.addEventListener('pointerup',up)});
pux.ondblclick=()=>{localStorage.removeItem('estudio.altTL');tl.style.height='';dispatchEvent(new Event('resize'))};

/* ---------- 4) trocas escolhidas: boca, olhos e expressão por número, com chave na linha do tempo ---------- */
/* bocaN/olhoN/exprN = 0: automático (fala, piscar, sorriso). 1..n: desenho escolhido, segura até a próxima chave. */
Object.assign(N.PROPS,{bocaN:0,olhoN:0,exprN:0});
const tv0=N.trocaVisivel;N.trocaVisivel=(t,e)=>{if(t){const k={boca:'bocaN',olho:'olhoN',expr:'exprN'}[t.grupo],v=k&&Math.round(e[k]||0);if(v>0)return t.i===Math.min(v,t.n)-1}return tv0(t,e)};
/* partes escondidas e camadas */
const dp0=N.desenharParte;N.desenharParte=(c,p,d,e)=>p.oculta?true:dp0?dp0(c,p,d,e):false;

/* ---------- 5) painel "Partes e trocas" no Boneco ---------- */
const sec=$('secBoneco');if(!sec)return;const caixa=document.createElement('div');caixa.id='proPartes';sec.append(caixa);
const grupos=o=>{const g={};for(const p of o.partes||[]){const t=p.desenho?.troca;if(t&&['boca','olho','expr'].includes(t.grupo)){(g[t.grupo]||=[]);g[t.grupo][t.i]=t.chave||p.id}}return g};
const NOMES={boca:'Boca',olho:'Olhos',expr:'Expressão'},PROP={boca:'bocaN',olho:'olhoN',expr:'exprN'};
const montar=()=>{const es=E();if(!es)return;const o=es.sel?es.obj(es.sel):null;if(!o||o.tipo!=='boneco'){caixa.replaceChildren();return}const g=grupos(o),f=es.f;
 const h=document.createElement('div');h.innerHTML='<h2 style="margin-top:10px">Trocas (escolher por chave)</h2>';
 for(const k of Object.keys(NOMES)){const l=g[k]||[];if(!l.length)continue;const s=document.createElement('select');s.title=NOMES[k]+': escolha o desenho a partir deste quadro (fica até a próxima chave)';s.append(new Option('automático',0));l.forEach((x,i)=>s.append(new Option((i+1)+' · '+String(x||'').replace(/^.*?[_-](?=\w+$)/,''),i+1)));s.value=Math.round(N.v(o,PROP[k],f)||0);
  s.onchange=()=>{N.chave(o,PROP[k],es.f,+s.value,'degrau');es.guardar();es.desenhar();es.painel?.()};const r=document.createElement('label');r.append(NOMES[k]+' ('+l.length+')',s);h.append(r)}
 if(h.children.length===1)h.append(Object.assign(document.createElement('p'),{className:'s',textContent:'Este boneco não tem desenhos alternativos de boca, olhos ou expressão. Em .fla, partes de boca e olhos com vários quadros viram trocas.'}));
 /* parte selecionada: camada, articulação, giro de repouso, comprimento, esconder */
 const pid=$('bParte')?.value,p=(o.partes||[]).find(x=>x.id===pid);
 if(p){const d=document.createElement('div');d.innerHTML='<h2 style="margin-top:10px">Parte: '+p.id.replace(/[<>&]/g,'')+'</h2>';const g2=document.createElement('div');g2.className='g';
  const campo=(rot,chave,step,dica)=>{const i=document.createElement('input');i.type='number';i.step=step;i.value=Math.round((p[chave]||0)*100)/100;i.title=dica;i.onchange=()=>{if(!Number.isFinite(+i.value))return;p[chave]=+i.value;es.guardar();es.desenhar()};g2.append(Object.assign(document.createElement('span'),{textContent:rot}),i)};
  campo('Articulação X','x',1,'Posição do pivô em relação à parte-mãe');campo('Articulação Y','y',1,'Posição do pivô em relação à parte-mãe');campo('Giro de repouso','rot',1,'Ângulo base da parte (as chaves de giro somam a este)');campo('Comprimento','comp',1,'Distância até a ponta (onde ficam as filhas)');campo('Camada','z',1,'Maior = na frente');d.append(g2);
  const lin=document.createElement('div');lin.className='lin';const bt=(t,fn,tt)=>{const b=document.createElement('button');b.textContent=t;b.title=tt;b.onclick=()=>{fn();es.guardar();es.desenhar();montar()};lin.append(b)};
  bt('▲ Frente',()=>{p.z=(p.z||0)+1},'Sobe uma camada');bt('▼ Trás',()=>{p.z=(p.z||0)-1},'Desce uma camada');bt(p.oculta?'👁 Mostrar':'🚫 Esconder',()=>{p.oculta=!p.oculta},'Esconde ou mostra esta parte em todo o boneco');
  bt('Só esta parte: apagar chaves',()=>{const tr=o.trilhas['p:'+p.id];if(tr&&confirm('Apagar todas as chaves de giro de "'+p.id+'"? Dá para desfazer com Ctrl+Z.'))tr.length=0},'Remove os movimentos só desta articulação');d.append(lin);caixa.replaceChildren(h,d)}else caixa.replaceChildren(h)};
let ult='';setInterval(()=>{const es=E();if(!es)return;const k=es.sel+'|'+$('bParte')?.value+'|'+es.f+'|'+(sec.hidden?0:1);if(k!==ult&&!caixa.contains(document.activeElement)){ult=k;montar()}},300);
window.__estudioLayout={ajustar,mudarZoom,get zoom(){return zoom},montar};
})();
