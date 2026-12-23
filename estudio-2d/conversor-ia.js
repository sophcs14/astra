/* Astra FLA Converter com IA local.
   Fluxo: identificar (versão/estrutura) → escolher o método → converter (leitor próprio; SWF antigo via JPEXS FFDec) → organizar/reconstruir articulações →
   reparar → comparar com o original → testar articulações → salvar na Biblioteca. Programação convencional primeiro; a IA local (Ollama) só entra onde as regras não resolvem,
   e cada sugestão da IA é validada e testada numa CÓPIA: só vale se o resultado não piorar. A IA nunca toca nas suas cenas e animações; nada do arquivo original é alterado ou executado. */
(function(){'use strict';
const E=window.__estudio,N=window.Estudio2D;if(!E||!N)return;
const $=i=>document.getElementById(i),el=(t,x,a)=>{const e=document.createElement(t);if(x!=null)e.textContent=x;if(a)Object.assign(e,a);return e};
const esp=ms=>new Promise(r=>setTimeout(r,ms)),clone=x=>JSON.parse(JSON.stringify(x));
const D=Math.PI/180;
/* ---------- 1. identificar ---------- */
const XFL_VER={'2.0':'CS5','2.1':'CS5.5','2.2':'CS6','2.9':'CC / Animate (2013-2014)','2.97':'Animate CC 2015','3.0':'Animate CC 2017+'};
const cont=(d,t)=>d.getElementsByTagName(t).length;
async function sha(buf){try{if(crypto&&crypto.subtle)return[...new Uint8Array(await crypto.subtle.digest('SHA-256',buf))].map(b=>b.toString(16).padStart(2,'0')).join('')}catch(e){}return null}
async function analisar(buf,nome){const F=window.Fla2D,A=window.__flaAntigo,u=new Uint8Array(buf,0,Math.min(8,buf.byteLength)),r={nome,bytes:buf.byteLength,sha256:await sha(buf),formato:'desconhecido',versao:null,estrutura:{},avisos:[],plano:[]};
 if(A&&A.ehBinario(buf)){r.formato='fla-binario';const t=new TextDecoder('latin1').decode(new Uint8Array(buf,0,Math.min(buf.byteLength,4e6))),m=/(Adobe|Macromedia) Flash[ \w.]{0,28}/.exec(t)||/(Adobe|Macromedia)\0 \0F\0l\0a\0s\0h[\s\S]{0,60}/.exec(t);r.versao='Flash CS4 ou anterior (binário)'+(m?' · '+m[0].replace(/\0/g,'').trim():'');
  r.avisos.push('Formato binário: o leitor próprio e o FFDec não abrem FLA binário. Use o SWF publicado (o FFDec converte) ou o script do Animate.');r.plano=['SWF publicado → FFDec → FLA → leitor próprio','(ou) JSFL no Adobe Animate → FLA novo'];return r}
 if(/^[FCZ]WS$/.test(String.fromCharCode(u[0],u[1],u[2]))){r.formato='swf';r.versao='SWF v'+u[3]+(u[0]===0x43?' (zlib)':u[0]===0x5A?' (LZMA)':' (sem compressão)');try{const I=await F.swf(buf);r.estrutura={quadros:I.nq,fps:I.fps}}catch(e){r.avisos.push('leitor próprio não leu: '+e.message);r.estrutura.leitorProprio=false}
  r.plano=r.estrutura.leitorProprio===false?['FFDec (JPEXS) → FLA → leitor próprio']:['leitor próprio de SWF','(se falhar) FFDec (JPEXS) → FLA → leitor próprio'];return r}
 try{const X=await F.abrir(buf),d=X.doc.documentElement||X.doc;r.formato=u[0]===0x50?'fla-zip (CS5+/XFL)':'xfl';const v=d.getAttribute('xflVersion');r.versao='XFL '+(v||'?')+(XFL_VER[v]?' ≈ '+XFL_VER[v]:'')+(d.getAttribute('versionInfo')?' · '+d.getAttribute('versionInfo'):'')+(d.getAttribute('creatorInfo')?' · '+d.getAttribute('creatorInfo'):'');
  const L=[...X.doc.getElementsByTagName('DOMLayer')],tipo=t=>L.filter(l=>l.getAttribute('layerType')===t).length,e=r.estrutura;
  Object.assign(e,{largura:X.largura,altura:X.altura,fps:+d.getAttribute('frameRate')||24,linhasDoTempo:cont(X.doc,'DOMTimeline'),camadas:L.length,simbolos:X.sim.size,bitmaps:X.bmp.size,formas:cont(X.doc,'DOMShape'),instancias:cont(X.doc,'DOMSymbolInstance'),quadros:cont(X.doc,'DOMFrame'),mascaras:tipo('mask'),guias:tipo('guide'),pastas:tipo('folder'),
   tweensClassicos:[...X.doc.getElementsByTagName('DOMFrame')].filter(q=>q.getAttribute('tweenType')==='motion').length,tweensDeMovimento:cont(X.doc,'Motion'),filtros:cont(X.doc,'BlurFilter')+cont(X.doc,'GlowFilter')+cont(X.doc,'DropShadowFilter')+cont(X.doc,'ColorMatrixFilter'),scripts:cont(X.doc,'Actionscript'),sons:cont(X.doc,'DOMSoundItem')});
  try{const vs=F.vistas(X);e.puppetPrincipal=vs.nome;e.angulos=vs.lista.length}catch(x){e.puppetPrincipal=null}
  if(e.scripts)r.avisos.push(e.scripts+' trecho(s) de ActionScript: lidos como texto e IGNORADOS (nunca executados).');if(e.mascaras)r.avisos.push(e.mascaras+' máscara(s): aproximadas.');if(e.filtros)r.avisos.push(e.filtros+' filtro(s) de imagem: aplicados só na rasterização, não editáveis.');
  r.plano=['leitor próprio de FLA/XFL','organizar e reconstruir articulações','reparar, comparar e testar']}catch(e){r.formato='fla-ilegivel';r.avisos.push('Não consegui ler: '+e.message);r.plano=['diagnóstico pela IA (se disponível)']}
 return r}
/* ---------- IA local ---------- */
async function iaDisponivel(){try{const b=N.ollamaBase(),c=new AbortController(),t=setTimeout(()=>c.abort(),2500),j=await fetch(b+'/api/tags',{signal:c.signal}).then(r=>r.ok?r.json():null);clearTimeout(t);const m=N.modeloOllama((j&&j.models||[]).map(x=>x.name));return m?{base:b,modelo:m}:null}catch(e){return null}}
async function perguntar(ia,prompt,ms=150000){const c=new AbortController(),t=setTimeout(()=>c.abort(),ms);try{const r=await fetch(ia.base+'/api/generate',{method:'POST',signal:c.signal,body:JSON.stringify({model:ia.modelo,prompt,stream:false,format:'json',options:{temperature:0}})}).then(r=>r.json());ia.chamadas=(ia.chamadas||0)+1;return JSON.parse(r.response||'null')}catch(e){return null}finally{clearTimeout(t)}}
/* ---------- geometria do puppet ---------- */
const mundo=o=>{const c=clone({...o,trilhas:{}});const est=N.estado(c,0),M=N.locais(c,est);return M};
const caixa=(p,M)=>{const d=p.desenho,m=M[p.id];if(!m||!d||d.tipo!=='imagem')return null;const s=m.s||1;return[m.x+d.ix*s,m.y+d.iy*s,d.iw*s,d.ih*s]};
const filhos=(o,id)=>o.partes.filter(p=>p.pai===id);
const descendentes=(o,id,S=new Set())=>{for(const c of filhos(o,id)){if(!S.has(c.id)){S.add(c.id);descendentes(o,c.id,S)}}return S};
/** muda o pai SEM mover o desenho: recalcula x,y local a partir da posição de mundo */
function reparentar(o,id,novoPai){const p=o.partes.find(x=>x.id===id),np=novoPai==='raiz'?null:o.partes.find(x=>x.id===novoPai);if(!p||p.pai===novoPai||id==='raiz'||(np&&(np.id===id||descendentes(o,id).has(np.id))))return false;
 const M0=mundo(o),w=M0[id],bk=[p.pai,p.x,p.y];p.pai=novoPai;const pa=np?M0[np.id]:{x:0,y:0,a:0,s:1},c=Math.cos(-pa.a),s=Math.sin(-pa.a),dx=w.x-pa.x,dy=w.y-pa.y,k=pa.s||1;p.x=(dx*c-dy*s)/k;p.y=(dx*s+dy*c)/k;
 /* a rotação de repouso também precisa compensar a do novo pai */p.rot=(w.a-pa.a)/D;const M1=mundo(o),w1=M1[id];if(!w1||Math.hypot(w1.x-w.x,w1.y-w.y)>.6){p.pai=bk[0];p.x=bk[1];p.y=bk[2];return false}return true}
function mudarPivo(o,id,nx,ny){const p=o.partes.find(x=>x.id===id),d=p&&p.desenho;if(!d||d.tipo!=='imagem')return false;const r=(p.rot||0)*D,c=Math.cos(r),s=Math.sin(r);p.x+=nx*c-ny*s;p.y+=nx*s+ny*c;d.ix-=nx;d.iy-=ny;for(const f of filhos(o,id)){f.x-=nx;f.y-=ny}return true}
/* ---------- papéis das partes (regras) ---------- */
const PAPEIS=[['ignorar',/shadow|sombra|overlay|background|fundo|\bbg\b/i],['corpo',/torso|\bbody|corpo|chest|trunk|belly|barriga|peito/i],['cabeca',/\bhead|cabe[cç]a|\bface|rosto|skull/i],['pescoco',/\bneck|pesco[cç]o/i],['cauda',/\btail|cauda/i],['crina',/\bmane|crina|\bhair|cabelo|\bbang|franja|forelock|fringe/i],['asa',/\bwing|\basa\b/i],['chifre',/horn|chifre|unicorn/i],['orelha',/\bear\b|\bears\b|orelha/i],['olho',/\beye|olho|pupil|\biris|\blids?\b|p[aá]lpebra|blink/i],['boca',/mouth|boca|\blip|teeth|dente|tongue|l[ií]ngua/i],['sobrancelha',/\bbrow|sobr/i],['pata',/\bleg|pata|perna|hoof|casco|\bfoot|\bp[eé]\b|thigh|shin|knee|joelho/i],['braco',/\barm\b|bra[cç]o|\bhand|\bm[aã]o|shoulder|ombro|elbow|cotovelo/i],['marca',/cutie|\bmark|marca/i]];
const papelDe=n=>{n=String(n).replace(/[_\-.]+/g,' ');for(const[r,re]of PAPEIS)if(re.test(n))return r;return null};
const PAI_DE={cabeca:['corpo','pescoco'],pescoco:['corpo'],cauda:['corpo'],asa:['corpo'],pata:['corpo'],braco:['corpo'],marca:['corpo'],crina:['cabeca','corpo'],chifre:['cabeca'],orelha:['cabeca'],olho:['cabeca'],boca:['cabeca'],sobrancelha:['cabeca']};
function hierarquiaPlana(o){const ps=o.partes.filter(p=>p.id!=='raiz'),raizes=ps.filter(p=>p.pai==='raiz'||p.pai==null);return ps.length>=6&&raizes.length/ps.length>.6}
/** reconstrói pais: regras de papel + contenção geométrica. Devolve {feitos,pendentes} (pendentes vão para a IA, se houver). */
function reconstruir(o,{rel}){const ps=o.partes.filter(p=>p.id!=='raiz'),M=mundo(o),pap=new Map(ps.map(p=>[p.id,papelDe(p.id)]));let feitos=0;
 const corpo=ps.filter(p=>pap.get(p.id)==='corpo').sort((a,b)=>{const A=caixa(a,M),B=caixa(b,M);return(B?B[2]*B[3]:0)-(A?A[2]*A[3]:0)})[0]||ps.filter(p=>p.desenho.tipo==='imagem').sort((a,b)=>{const A=caixa(a,M),B=caixa(b,M);return B[2]*B[3]-A[2]*A[3]})[0];
 if(!corpo)return{feitos:0,pendentes:[]};const pend=[];
 const dentro=(c,pt,m=.08)=>c&&pt.x>=c[0]-c[2]*m&&pt.x<=c[0]+c[2]*(1+m)&&pt.y>=c[1]-c[3]*m&&pt.y<=c[1]+c[3]*(1+m);
 const ordem=[...ps].sort((a,b)=>(a.pai==='raiz'?0:1)-(b.pai==='raiz'?0:1));
 for(const p of ordem){if(p.id===corpo.id||!(p.pai==='raiz'||p.pai==null)||pap.get(p.id)==='ignorar')continue;const r=pap.get(p.id),cand=[];
  for(const rr of(PAI_DE[r]||[]))for(const q of ps)if(pap.get(q.id)===rr&&q.id!==p.id)cand.push(q);
  const pv=M[p.id],doRole=cand.filter(q=>dentro(caixa(q,M),pv)).sort((a,b)=>{const A=caixa(a,M),B=caixa(b,M);return A[2]*A[3]-B[2]*B[3]})[0]||cand[0];
  let alvo=doRole;if(!alvo){const geo=ps.filter(q=>q.id!==p.id&&q.desenho.tipo==='imagem'&&!['olho','boca','sobrancelha'].includes(pap.get(q.id))&&!descendentes(o,p.id).has(q.id)).filter(q=>{const B=caixa(q,M),A=caixa(p,M);return dentro(B,pv)&&(!A||B[2]*B[3]>=A[2]*A[3]*1.4)}).sort((a,b)=>{const A=caixa(a,M),B=caixa(b,M);return A[2]*A[3]-B[2]*B[3]});alvo=geo[0]}
  if(alvo&&reparentar(o,p.id,alvo.id)){feitos++;rel.push({tipo:'reconstrução',parte:p.id,det:'pai = '+alvo.id+(doRole?' (papel '+(r||'?')+')':' (contenção geométrica)')+', posição visual preservada'})}else if(!alvo)pend.push(p.id)}
 if(corpo.pai==null)corpo.pai='raiz';return{feitos,pendentes:pend,corpo:corpo.id}}
async function reconstruirIA(o,ia,pend,rel){if(!ia||!pend.length)return 0;const M=mundo(o),todas=o.partes.filter(p=>p.id!=='raiz'),W=Math.max(...todas.map(p=>{const c=caixa(p,M);return c?c[0]+c[2]:0}))||1,H=Math.max(...todas.map(p=>{const c=caixa(p,M);return c?c[1]+c[3]:0}))||1;
 const f=p=>{const c=caixa(p,M);return{id:p.id,pai:p.pai,pivo:[+(M[p.id].x/W).toFixed(3),+(M[p.id].y/H).toFixed(3)],caixa:c?c.map((v,i)=>+(v/(i%2?H:W)).toFixed(3)):null}};
 const prompt='TAREFA: hierarquia\nVocê organiza o esqueleto de um personagem 2D (pônei/pessoa). Para cada parte em "orfas", escolha o id do PAI (parte maior a que ela se prende: pata->corpo, olho->cabeça, casco->pata...). Use somente ids de "todas". Sem ciclos. Responda JSON: {"pais":{"<id>":"<idPai>"}}\norfas='+JSON.stringify(pend.map(id=>f(o.partes.find(p=>p.id===id))))+'\ntodas='+JSON.stringify(todas.map(p=>({id:p.id,pai:p.pai,papel:papelDe(p.id)})))
 const j=await perguntar(ia,prompt);if(!j||!j.pais){rel.push({tipo:'ia',det:'a IA não devolveu hierarquia válida'});return 0}let n=0;
 for(const id of pend){const pai=j.pais[id];if(typeof pai==='string'&&(pai==='raiz'||todas.some(p=>p.id===pai))&&reparentar(o,id,pai)){n++;rel.push({tipo:'reconstrução (IA)',parte:id,det:'pai = '+pai+' sugerido por '+ia.modelo})}}return n}
/* ---------- reparo ---------- */
function reparar(o,rec,rel){let n=0;const ids=new Set(),ok=x=>typeof x==='number'&&isFinite(x);
 for(const p of[...o.partes]){if(p.id==='raiz'){ids.add('raiz');continue}
  if(ids.has(p.id)){p.id=p.id+'_'+(n+1);rel.push({tipo:'correção',parte:p.id,det:'id duplicado renomeado'});n++}ids.add(p.id);
  for(const k of['x','y','rot','comp','z'])if(!ok(p[k])){p[k]=k==='comp'?8:0;rel.push({tipo:'correção',parte:p.id,det:'valor inválido em '+k+' zerado'});n++}
  const d=p.desenho;if(d&&d.tipo==='imagem'&&!rec[d.rec]){rel.push({tipo:'perda',parte:p.id,det:'imagem ausente: parte removida'});p.__tirar=1;n++}else if(d&&d.tipo==='imagem'&&(!ok(d.iw)||!ok(d.ih)||d.iw<=0||d.ih<=0)){rel.push({tipo:'perda',parte:p.id,det:'imagem sem tamanho: parte removida'});p.__tirar=1;n++}}
 for(const p of o.partes.filter(p=>p.__tirar)){for(const c of filhos(o,p.id))c.pai=p.pai||'raiz'}o.partes=o.partes.filter(p=>!p.__tirar);const vivos=new Set(o.partes.map(p=>p.id));
 for(const p of o.partes){if(p.id!=='raiz'&&(p.pai==null||!vivos.has(p.pai))){p.pai='raiz';rel.push({tipo:'correção',parte:p.id,det:'pai inexistente → raiz'});n++}}
 for(const p of o.partes){if(p.id==='raiz')continue;const vis=new Set([p.id]);let q=p;while(q&&q.pai&&q.pai!=='raiz'){if(vis.has(q.pai)){p.pai='raiz';rel.push({tipo:'correção',parte:p.id,det:'ciclo de pais quebrado'});n++;break}vis.add(q.pai);q=o.partes.find(x=>x.id===q.pai)}}
 /* articulação: pivô muito longe da imagem → move para a borda mais próxima do pai (a articulação real) */
 const M=mundo(o);for(const p of o.partes){const d=p.desenho;if(p.id==='raiz'||!d||d.tipo!=='imagem'||d.troca||p.pai==='raiz')continue;const cx=Math.max(d.ix,Math.min(0,d.ix+d.iw)),cy=Math.max(d.iy,Math.min(0,d.iy+d.ih)),dist=Math.hypot(cx,cy),tam=Math.hypot(d.iw,d.ih);
  if(dist>tam*.6){const nx=Math.max(d.ix,Math.min(d.ix+d.iw,0)),ny=Math.max(d.iy,Math.min(d.iy+d.ih,0));if(mudarPivo(o,p.id,nx,ny)){rel.push({tipo:'reconstrução',parte:p.id,det:'pivô estava fora da imagem ('+Math.round(dist)+' px): movido para a borda mais próxima'});n++}}}
 return n}
/* ---------- comparar com o original ---------- */
const imgDe=u=>new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>no(Error('SVG não renderizou'));i.src=u});
async function renderOriginal(o,R,F,alvoW){if(!R||!R.lista)return null;const rx=R.cx+R.x0/R.s,ry=R.cy+R.y0/R.s,rw=R.W/R.s,rh=R.H/R.s,k=alvoW/Math.max(rw,rh),W=Math.max(8,Math.round(rw*k)),H=Math.max(8,Math.round(rh*k)),cv=el('canvas',null,{width:W,height:H}),g=cv.getContext('2d');
 const usados=R.lista.map((q,i)=>i).filter(i=>!R.mapa||R.mapa.has(i));for(let i=0;i<usados.length;i+=4){const lote=usados.slice(i,i+4).map(k=>R.lista[k]);const imgs=await Promise.all(lote.map(async q=>{const d=q.variantes?q.variantes[0]:q.svg;if(!d)return null;try{return await imgDe('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(F.svg(d.c,d.defs,[rx,ry,rw,rh]).replace(/<svg\b/,`<svg width="${W}" height="${H}"`)))}catch(e){return null}}));for(const im of imgs)if(im)g.drawImage(im,0,0,W,H)}return cv}
async function renderPuppet(o,alvoW,pose){const P=E.P,c=clone({...o,trilhas:{}});delete c.angulos;{const M=mundo(c);let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const p of c.partes){const b=caixa(p,M);if(b){x0=Math.min(x0,b[0]);y0=Math.min(y0,b[1]);x1=Math.max(x1,b[0]+b[2]);y1=Math.max(y1,b[1]+b[3])}}if(x1>x0){const k=Math.min(1,P.altura*.8/(y1-y0),P.largura*.8/(x1-x0));c.base.esc=k;c.base.x=P.largura/2-k*(x0+x1)/2;c.base.y=P.altura/2-k*(y0+y1)/2}}if(pose)for(const id in pose){const p=c.partes.find(x=>x.id===id);if(p)p.rot=(p.rot||0)+pose[id]}
 const cn={id:'cmp',nome:'cmp',duracao:1,fundo:'rgba(0,0,0,0)',objetos:[c]},cv=el('canvas',null,{width:P.largura,height:P.altura}),g=cv.getContext('2d');let ant=-1;
 for(let t=0;t<25;t++){g.clearRect(0,0,cv.width,cv.height);E.desenharCena(g,cn,0);const d=g.getImageData(0,0,cv.width,cv.height).data;let a=0;for(let k=3;k<d.length;k+=16)if(d[k]>40)a++;if(a===ant&&a>0)break;ant=a;await esp(60)}return cv}
const caixaAlfa=cv=>{const g=cv.getContext('2d'),d=g.getImageData(0,0,cv.width,cv.height).data;let x0=1e9,y0=1e9,x1=-1,y1=-1;for(let y=0;y<cv.height;y++)for(let x=0;x<cv.width;x++)if(d[(y*cv.width+x)*4+3]>40){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}return x1<0?null:[x0,y0,x1-x0+1,y1-y0+1]};
function normaliza(cv,T=160){const b=caixaAlfa(cv),o=el('canvas',null,{width:T,height:T});if(!b)return o.getContext('2d').getImageData(0,0,T,T);const k=(T-8)/Math.max(b[2],b[3]),w=b[2]*k,h=b[3]*k;o.getContext('2d').drawImage(cv,b[0],b[1],b[2],b[3],(T-w)/2,(T-h)/2,w,h);return o.getContext('2d').getImageData(0,0,T,T)}
function pontuar(A,B){let uni=0,inter=0,dc=0;for(let i=0;i<A.data.length;i+=4){const a=A.data[i+3]>40,b=B.data[i+3]>40;if(a||b)uni++;if(a&&b){inter++;dc+=(Math.abs(A.data[i]-B.data[i])+Math.abs(A.data[i+1]-B.data[i+1])+Math.abs(A.data[i+2]-B.data[i+2]))/765}}const iou=uni?inter/uni:0,cor=inter?1-dc/inter:0;return{iou,cor,pct:Math.round((iou*.7+cor*.3)*1000)/10}}
async function comparar(o,F,prev){const R=o.__rast;if(!R||!R.lista)return{aplicavel:false,motivo:'sem referência vetorial (SWF achatado)'};const T=160,orig=await renderOriginal(o,R,F,360),pup=await renderPuppet(o,360);if(!orig)return{aplicavel:false,motivo:'sem original'};
 const A=normaliza(orig,T),B=normaliza(pup,T),s=pontuar(A,B);if(prev){const pc=prev.getContext('2d'),W=prev.width/3,H=prev.height;pc.fillStyle='#fff';pc.fillRect(0,0,prev.width,H);const put=(img,x)=>{const t=el('canvas',null,{width:T,height:T});t.getContext('2d').putImageData(img,0,0);pc.drawImage(t,x,0,W,H)};put(A,0);put(B,W);const df=pc.createImageData(T,T);for(let i=0;i<df.data.length;i+=4){const a=A.data[i+3]>40,b=B.data[i+3]>40;df.data[i]=a&&!b?230:0;df.data[i+1]=a&&b?180:0;df.data[i+2]=!a&&b?230:0;df.data[i+3]=a||b?255:0}put(df,2*W)}
 return{aplicavel:true,...s}}
/* ---------- verificar articulações e edição ---------- */
async function verificar(o){const falhas=[],ps=o.partes.filter(p=>p.id!=='raiz'),art=ps.filter(p=>p.pai!=='raiz');const M0=mundo(o);let ok=0;
 for(const p of art){const c=clone({...o,trilhas:{}}),q=c.partes.find(x=>x.id===p.id);q.rot=(q.rot||0)+30;const est=N.estado(c,0),M=N.locais(c,est),m0=M0[p.id],m1=M[p.id];if(!m1||Math.hypot(m1.x-m0.x,m1.y-m0.y)>.5){falhas.push(p.id+': pivô se mexeu ao girar');continue}
  const ds=[...descendentes(c,p.id)];if(ds.length&&!ds.some(id=>M[id]&&M0[id]&&Math.hypot(M[id].x-M0[id].x,M[id].y-M0[id].y)>.5)){const so=ds.every(id=>Math.hypot(M0[id].x-m0.x,M0[id].y-m0.y)<.5);if(!so){falhas.push(p.id+': filhos não acompanham a rotação');continue}}ok++}
 let chave=false;if(art[0]||ps[0]){const t=art[0]||ps[0],c=clone({...o,trilhas:{}});N.chave(c,'p:'+t.id,0,t.rot||0,'linear');N.chave(c,'p:'+t.id,12,(t.rot||0)+30,'linear');const e6=N.estado(c,6).partes[t.id];chave=Math.abs(e6-((t.rot||0)+15))<2.5}
 const P2=N.projeto();P2.cenas[0].objetos.push(clone({...o,trilhas:{}}));let rt=false;try{const b=N.abrir(N.salvar(P2));rt=b.cenas[0].objetos[0].partes.length===o.partes.length}catch(e){}
 let pixel=null;try{const A=await renderPuppet(o,360),sel=art.filter(p=>p.desenho.tipo==='imagem').slice(0,3);if(sel.length){const pose={};sel.forEach(p=>pose[p.id]=35);const B=await renderPuppet(o,360,pose),da=A.getContext('2d').getImageData(0,0,A.width,A.height).data,db=B.getContext('2d').getImageData(0,0,B.width,B.height).data;let dif=0;for(let i=3;i<da.length;i+=16)if(Math.abs(da[i]-db[i])>40)dif++;pixel=dif>20}}catch(e){}
 return{testadas:art.length,ok,falhas,chaveEditavel:chave,salvarAbrir:rt,giraNaTela:pixel}}
/* ---------- biblioteca ---------- */
async function salvarBiblioteca(o,nome,rel){const B=N.biblioteca2;if(!B||!N.guardarPuppet)throw Error('biblioteca indisponível');const ids=[],pasta=nome.replace(/\.(fla|xfl|zip|swf)$/i,'');const meta={origem:nome,sha256:rel.arquivo.sha256,metodo:rel.metodo,similaridade:rel.similaridade&&rel.similaridade.pct,convertidoEm:new Date().toISOString(),perdas:rel.perdas.length};
 const it=await N.guardarPuppet(o,{pasta,nome:pasta});it.conversao=meta;await B.por(it);ids.push(it.id);
 for(const a of(o.angulos||[]).slice(1)){const y={...o,partes:a.partes,nome:pasta+' — '+a.nome};const i2=await N.guardarPuppet(y,{pasta,nome:pasta+' — '+a.nome});i2.conversao=meta;await B.por(i2);ids.push(i2.id)}return ids}
/* ---------- pipeline ---------- */
const PASSOS=['Identificar o arquivo','Converter','Organizar partes e articulações','Reparar erros','Comparar com o original','Testar articulações','Salvar na biblioteca'];
async function converter(buf,nome,{ia=false,todasVistas=false,onProg=()=>{},prev=null,salvar=true,forcarSWF=null}={}){const t0=performance.now(),F=window.Fla2D,P=E.P,rel={arquivo:{nome,bytes:buf.byteLength},passos:[],metodo:null,recuperado:{},reconstrucoes:[],correcoes:[],perdas:[],avisos:[],ia:{pedida:ia,usada:false}},lista=[];let o=null;
 const passo=async(i,fn)=>{onProg(i/PASSOS.length,PASSOS[i]);const t=performance.now();let r;try{r=await fn();rel.passos.push({passo:PASSOS[i],estado:'ok',ms:Math.round(performance.now()-t)})}catch(e){rel.passos.push({passo:PASSOS[i],estado:'erro',det:e.message,ms:Math.round(performance.now()-t)});throw e}await esp(0);return r};
 /* proteção do projeto do usuário: foto das cenas antes; objetos novos saem da cena; se algo mudar, restaura */
 const antes=JSON.stringify(P.cenas),idsAntes=new Set(P.cenas.flatMap(c=>c.objetos.map(x=>x.id))),selAntes=E.sel,recAntes=new Set(Object.keys(P.recursos)),pr=window.prompt;
 try{
  const a=await passo(0,()=>analisar(buf,nome));rel.arquivo={...rel.arquivo,...a,plano:undefined};rel.plano=a.plano;rel.avisos.push(...a.avisos);rel.estrutura=a.estrutura;
  await passo(1,async()=>{window.prompt=(m,d)=>d;let ext=buf,nm=nome;
   if(a.formato==='fla-binario'){if(!forcarSWF)throw Object.assign(Error('FLA binário (CS4 ou anterior): escolha o SWF publicado deste arquivo ou use o script do Animate'),{binario:true});ext=forcarSWF;nm=nome.replace(/\.fla$/i,'')+'.swf';rel.avisos.push('Usado o SWF publicado informado no lugar do FLA binário.')}
   const eSWF=/^[FCZ]WS$/.test(String.fromCharCode.apply(null,new Uint8Array(ext,0,3)));
   if(eSWF){rel.metodo='SWF';try{await window.__estudioSWF(nm,ext);rel.metodo='leitor próprio de SWF'}catch(e){rel.avisos.push('leitor próprio de SWF falhou ('+e.message+')');const ok=await window.__estudioFFDec(nm,ext,e);if(!ok)throw Error('FFDec indisponível ou falhou (instale em 🩺 Diagnóstico; é pedida a sua autorização).');rel.metodo='JPEXS FFDec → FLA → leitor próprio'}}
   else{rel.metodo='leitor próprio de FLA/XFL';await window.__estudioFLA(nm,ext,{todas:!!todasVistas,progressivo:false,cache:false})}
   const cn=E.cena(),novos=cn.objetos.filter(x=>!idsAntes.has(x.id));if(!novos.length)throw Error('a conversão não produziu nenhum personagem');o=novos[novos.length-1];for(const x of novos)cn.objetos.splice(cn.objetos.indexOf(x),1);for(const c of P.cenas)for(const x of c.objetos)if(x!==o&&!idsAntes.has(x.id))c.objetos.splice(c.objetos.indexOf(x),1)});
  const R=o.__rast;const nPartes=o.partes.length-1,artic=o.partes.filter(p=>p.id!=='raiz'&&p.pai!=='raiz').length,vars=o.partes.filter(p=>p.desenho&&p.desenho.troca).length,chaves=Object.values(o.trilhas||{}).reduce((s,t)=>s+(t||[]).length,0);
  rel.recuperado={partes:nPartes,articuladas:artic,angulos:(o.angulos||[1]).length,variantesBocaOlhoExpressao:vars,chavesDeAnimacao:chaves,imagens:o.partes.filter(p=>p.desenho&&p.desenho.tipo==='imagem').length};
  rel.perdas.push('Vetores viram PNG de alta resolução (até 1500 px) por peça; o vetor original continua no seu arquivo, que não foi alterado.');
  const e=a.estrutura||{};if(e.filtros)rel.perdas.push(e.filtros+' filtro(s): fixados na imagem.');if(e.mascaras)rel.perdas.push(e.mascaras+' máscara(s): aproximadas.');if(e.tweensClassicos||e.tweensDeMovimento)rel.perdas.push('Tweens do Flash viram chaves interpoladas (aproximação).');if(e.scripts)rel.perdas.push('ActionScript ignorado de propósito (segurança).');if(e.sons)rel.perdas.push('Sons do arquivo não são importados.');
  const iaInfo=ia?await iaDisponivel():null;if(ia&&!iaInfo)rel.avisos.push('IA local (Ollama) não encontrada: usei só regras. Nada foi instalado.');if(iaInfo){rel.ia.usada=true;rel.ia.modelo=iaInfo.modelo}
  const melhor={o:null};
  await passo(2,async()=>{const r=[];if(hierarquiaPlana(o)){const x=reconstruir(o,{rel:r});if(x.pendentes.length&&iaInfo){const n=await reconstruirIA(o,iaInfo,x.pendentes,r);rel.ia.aceitas=(rel.ia.aceitas||0)+n}
    rel.avisos.push('Hierarquia estava plana: reconstruída ('+r.filter(z=>z.tipo.startsWith('reconstr')).length+' articulação(ões), aproximada pelas posições e pelos nomes).')}rel.reconstrucoes.push(...r)});
  await passo(3,async()=>{const r=[],n=reparar(o,P.recursos,r);for(const z of r)(z.tipo==='perda'?rel.perdas:rel.correcoes).push(z.tipo==='perda'?z.parte+': '+z.det:z);rel.reconstrucoes.push(...r.filter(z=>z.tipo==='reconstrução'));rel.correcoes=rel.correcoes.filter(z=>z.tipo!=='reconstrução')});
  let sim=await passo(4,()=>comparar(o,F,prev));let ver=await passo(5,()=>verificar(o));
  /* IA como último recurso: só se algo ficou ruim; ações em lista branca, aplicadas numa CÓPIA e aceitas só se não piorar */
  const ruim=(sim.aplicavel&&sim.pct<80)||ver.falhas.length||!ver.chaveEditavel;
  if(iaInfo&&ruim){const prompt='TAREFA: diagnostico\nConversão de puppet 2D com problemas. Proponha correções seguras em JSON: {"acoes":[{"acao":"reparentar","parte":"id","pai":"id"},{"acao":"pivo","parte":"id","ponto":"topo|base|esquerda|direita|centro"}]}\nfalhas='+JSON.stringify(ver.falhas.slice(0,20))+'\nsimilaridade='+(sim.pct||'n/a')+'\npartes='+JSON.stringify(o.partes.filter(p=>p.id!=='raiz').slice(0,120).map(p=>({id:p.id,pai:p.pai,papel:papelDe(p.id)})));
   const j=await perguntar(iaInfo,prompt);if(j&&Array.isArray(j.acoes)){const c=clone(o);Object.defineProperty(c,'__rast',{value:o.__rast,enumerable:false});let n=0;for(const ac of j.acoes.slice(0,30)){if(ac.acao==='reparentar'&&typeof ac.parte==='string'&&typeof ac.pai==='string'&&c.partes.some(p=>p.id===ac.pai)&&reparentar(c,ac.parte,ac.pai))n++;
     else if(ac.acao==='pivo'){const p=c.partes.find(x=>x.id===ac.parte),d=p&&p.desenho;if(d&&d.tipo==='imagem'){const pt={topo:[d.ix+d.iw/2,d.iy],base:[d.ix+d.iw/2,d.iy+d.ih],esquerda:[d.ix,d.iy+d.ih/2],direita:[d.ix+d.iw,d.iy+d.ih/2],centro:[d.ix+d.iw/2,d.iy+d.ih/2]}[ac.ponto];if(pt&&mudarPivo(c,p.id,pt[0],pt[1]))n++}}}
    if(n){const s2=await comparar(c,F,null),v2=await verificar(c),melhorou=(!sim.aplicavel||s2.pct>=sim.pct-.5)&&v2.ok>=ver.ok&&v2.falhas.length<=ver.falhas.length;rel.ia.propostas=n;if(melhorou){o.partes=c.partes;sim=await comparar(o,F,prev);ver=v2;rel.ia.aceitas=(rel.ia.aceitas||0)+n;rel.reconstrucoes.push({tipo:'reconstrução (IA)',det:n+' ajuste(s) sugerido(s) por '+iaInfo.modelo+' aceitos após teste'})}else{rel.ia.recusadas=n;rel.avisos.push('A IA sugeriu '+n+' ajuste(s), mas o teste mostrou que piorariam: descartados.')}}}}
  rel.similaridade=sim.aplicavel?{pct:sim.pct,iou:Math.round(sim.iou*1000)/10,cor:Math.round(sim.cor*1000)/10}:{aplicavel:false,motivo:sim.motivo};rel.articulacoes=ver;if(sim.aplicavel&&sim.pct<80)rel.avisos.push('Aparência com '+sim.pct+'% de semelhança: confira a prévia.');if(ver.falhas.length)rel.avisos.push(ver.falhas.length+' articulação(ões) com problema.');
  rel.ia.chamadas=iaInfo&&iaInfo.chamadas||0;
  await passo(6,async()=>{if(!salvar){rel.salvo=null;return}rel.salvo=await salvarBiblioteca(o,nome,rel)});
  rel.nota='Suas cenas e animações não foram alteradas.';
 }catch(err){rel.erro=err.message;rel.binario=!!err.binario;
  /* se o conversor falhou, a IA (se houver) explica o porquê e sugere o caminho; nada é executado por ela */
  const iaInfo=ia?await iaDisponivel():null;if(iaInfo){const j=await perguntar(iaInfo,'TAREFA: explicar\nUma conversão de arquivo Flash falhou. Explique em português simples, em 2 frases, a causa provável e o que fazer. JSON: {"explicacao":"..."}\nformato='+(rel.arquivo.formato||'?')+'\nversao='+(rel.arquivo.versao||'?')+'\nerro='+err.message,60000);if(j&&typeof j.explicacao==='string')rel.explicacaoIA=j.explicacao.slice(0,400)}}
 finally{window.prompt=pr;/* garantia final: nada do usuário mudou */const dep=JSON.stringify(P.cenas);if(dep!==antes){P.cenas.splice(0,P.cenas.length,...JSON.parse(antes));rel.avisos.push('Restaurei as suas cenas ao estado anterior (a importação mexeu nelas).')}if(selAntes!==E.sel)try{E.sel=selAntes}catch(e){}E.painel();E.desenhar();rel.recursosNovos=Object.keys(P.recursos).filter(k=>!recAntes.has(k));rel.ms=Math.round(performance.now()-t0)}
 rel.objeto=o;return rel}
function limparTemp(rel){const P=E.P;if(!rel||rel.usadoNoProjeto)return;for(const k of rel.recursosNovos||[])delete P.recursos[k]}
/* ---------- interface ---------- */
let painel=null,estado={buf:null,nome:null,rel:null};
function abrir(){if(painel){painel.style.display='flex';return}
 painel=el('div');painel.id='convIA';painel.style.cssText='position:fixed;inset:0;z-index:99996;background:#000c;display:flex;align-items:center;justify-content:center;font:14px system-ui';
 const c=el('div');c.style.cssText='background:#0d1b2a;color:#dfe;border:1px solid #2bd;border-radius:12px;padding:14px;width:min(860px,96vw);max-height:93vh;display:flex;flex-direction:column;gap:8px';
 const h=el('h3','🧪 Conversor de FLA (Astra) com IA local');h.style.margin='0';
 const arq=el('input',null,{type:'file',accept:'.fla,.xfl,.zip,.swf',hidden:true}),arqSwf=el('input',null,{type:'file',accept:'.swf',hidden:true});
 const barra=el('div');barra.style.cssText='display:flex;gap:6px;flex-wrap:wrap;align-items:center';
 const bI=el('button','Importar FLA'),bC=el('button','Converter com IA'),ckV=el('input',null,{type:'checkbox'}),lV=el('label');lV.append(ckV,' todos os ângulos (mais lento)');lV.style.fontSize='12.5px';
 const bX=el('button','Fechar');bC.disabled=true;barra.append(bI,bC,lV,bX);
 const pb=el('div');pb.style.cssText='height:10px;background:#123;border-radius:6px;overflow:hidden';const pbi=el('div');pbi.style.cssText='height:100%;width:0;background:#2bd;transition:width .2s';pb.append(pbi);const txt=el('div','Escolha um .fla, .xfl, .zip ou .swf. O arquivo original não é alterado.');txt.style.cssText='font-size:13px;color:#8fe';
 const meio=el('div');meio.style.cssText='display:flex;gap:10px;flex-wrap:wrap;overflow:auto;min-height:60px';const prev=el('canvas',null,{width:960,height:320});prev.style.cssText='width:100%;max-width:520px;background:#fff;border-radius:6px;display:none';const relD=el('div');relD.style.cssText='flex:1;min-width:260px;font-size:12.5px;white-space:pre-wrap;overflow:auto;max-height:46vh';meio.append(prev,relD);
 const acoes=el('div');acoes.style.cssText='display:flex;gap:6px;flex-wrap:wrap';
 c.append(h,barra,pb,txt,meio,acoes,arq,arqSwf);painel.append(c);document.body.append(painel);
 const prog=(f,t)=>{pbi.style.width=Math.round(f*100)+'%';txt.textContent=t};
 const mostrar=async(rel)=>{limparTemp(estado.rel);estado.rel=rel;const L=[];const a=rel.arquivo;L.push('Arquivo: '+a.nome+' ('+Math.round(a.bytes/1024)+' KB)\nFormato: '+(a.formato||'?')+' · '+(a.versao||''));L.push('Método: '+(rel.metodo||'—')+(rel.ia.usada?' + IA local ('+rel.ia.modelo+')':' (só regras)'));
  if(rel.erro)L.push('\n❌ '+rel.erro+(rel.explicacaoIA?'\n🧠 '+rel.explicacaoIA:''));const r=rel.recuperado;if(r.partes!=null)L.push('\nRecuperado: '+r.partes+' parte(s), '+r.articuladas+' articulada(s), '+r.angulos+' ângulo(s), '+r.variantesBocaOlhoExpressao+' variante(s) de boca/olho/expressão, '+r.chavesDeAnimacao+' chave(s) de animação');
  if(rel.similaridade)L.push('Semelhança com o original: '+(rel.similaridade.pct!=null?rel.similaridade.pct+'% (silhueta '+rel.similaridade.iou+'%, cor '+rel.similaridade.cor+'%)':'não aplicável: '+rel.similaridade.motivo));
  if(rel.articulacoes){const v=rel.articulacoes;L.push('Articulações: '+v.ok+'/'+v.testadas+' funcionam · animação editável por chaves: '+(v.chaveEditavel?'sim':'NÃO')+' · salva e reabre: '+(v.salvarAbrir?'sim':'NÃO')+' · gira na tela: '+(v.giraNaTela==null?'?':v.giraNaTela?'sim':'NÃO'))}
  if(rel.reconstrucoes.length)L.push('\nReconstruções aproximadas ('+rel.reconstrucoes.length+'):\n'+rel.reconstrucoes.slice(0,25).map(x=>' • '+(x.parte?x.parte+': ':'')+x.det).join('\n')+(rel.reconstrucoes.length>25?'\n … e mais '+(rel.reconstrucoes.length-25):''));
  if(rel.correcoes.length)L.push('\nCorreções ('+rel.correcoes.length+'):\n'+rel.correcoes.slice(0,15).map(x=>' • '+x.parte+': '+x.det).join('\n'));
  if(rel.perdas.length)L.push('\nPerdas / limites:\n'+rel.perdas.map(x=>' • '+x).join('\n'));if(rel.avisos.length)L.push('\nAvisos:\n'+rel.avisos.map(x=>' • '+x).join('\n'));
  L.push('\nTempo: '+(rel.ms/1000).toFixed(1)+' s'+(rel.salvo?' · salvo na Biblioteca ('+rel.salvo.length+' item(ns))':'')+'\n'+(rel.nota||''));relD.textContent=L.join('\n');
  acoes.replaceChildren();const b=(t,f)=>{const x=el('button',t);x.onclick=f;acoes.append(x)};
  if(rel.binario){b('Escolher o SWF publicado deste FLA',()=>arqSwf.click());b('Baixar script do Animate (JSFL)',()=>window.__flaAntigo.dialogo(a.nome,estado.buf))}
  if(rel.erro&&/FFDec/.test(rel.erro)){b('🩺 Pedir autorização e instalar o FFDec',()=>{const d=$('bDiag');if(d)d.click()})}
  if(rel.objeto&&!rel.erro){b('Usar no meu projeto (nova cena)',()=>{E.guardar();const P=E.P,cn=N.cena('Convertido: '+rel.objeto.nome.slice(0,24)),o2=clone(rel.objeto);delete o2.angulos;o2.base.x=P.largura/2;o2.base.y=P.altura*.8;cn.objetos.push(o2);cn.duracao=Math.max(P.fps*4,...Object.values(o2.trilhas||{}).map(t=>(t[t.length-1]||{f:0}).f+1));P.cenas.push(cn);rel.usadoNoProjeto=true;E.painel();E.aviso('Nova cena criada com o puppet e a animação recuperada. Ctrl+Z desfaz.',6000)});
   b('Abrir a Biblioteca',()=>{window.__biblioteca2&&window.__biblioteca2.abrir()})}
  b('💾 Salvar relatório',()=>{const j=clone({...rel,objeto:undefined});const x=el('a',null,{href:URL.createObjectURL(new Blob([JSON.stringify(j,null,1)],{type:'application/json'})),download:'conversao-'+a.nome.replace(/[^\w.-]+/g,'_')+'.json'});document.body.append(x);x.click();x.remove()})};
 const rodar=async(ia,swf)=>{if(!estado.buf)return;bI.disabled=bC.disabled=true;prev.style.display='block';try{prog(0,'Começando…');const rel=await converter(estado.buf,estado.nome,{ia,todasVistas:ckV.checked,onProg:prog,prev,forcarSWF:swf||null});prog(1,rel.erro?'Terminou com erro.':'Pronto.');await mostrar(rel)}catch(e){txt.textContent='Erro: '+e.message}finally{bI.disabled=false;bC.disabled=false}};
 const ler=async f=>{if(!f)return;estado.buf=await f.arrayBuffer();estado.nome=f.name;const a=await analisar(estado.buf,f.name);relD.textContent='Arquivo: '+f.name+'\nFormato: '+a.formato+' · '+(a.versao||'')+'\n'+JSON.stringify(a.estrutura,null,1).replace(/[{}",]/g,'')+'\nPlano:\n • '+a.plano.join('\n • ')+(a.avisos.length?'\nAvisos:\n • '+a.avisos.join('\n • '):'')};
 bI.onclick=()=>arq.click();arq.onchange=async()=>{const f=arq.files[0];arq.value='';await ler(f);if(f){bC.disabled=false;await rodar(false)}};
 bC.onclick=()=>rodar(true);arqSwf.onchange=async()=>{const f=arqSwf.files[0];arqSwf.value='';if(f)await rodar(true,await f.arrayBuffer())};
 bX.onclick=()=>{limparTemp(estado.rel);painel.style.display='none'};
 window.__conversorIAUI={ler,rodar,prog,bI,bC,prev}}
const bt=el('button','🧪 Conversor FLA');bt.id='bConvIA';bt.title='Importar FLA/SWF com conversão assistida por IA local';bt.onclick=abrir;const ref=$('bDesemp');if(ref)ref.parentNode.insertBefore(bt,ref);else document.body.append(bt);
window.__conversorIA={analisar,converter,reparar,reconstruir,reconstruirIA,verificar,comparar,hierarquiaPlana,papelDe,reparentar,mundo,limparTemp,salvarBiblioteca,abrir,iaDisponivel};
})();
