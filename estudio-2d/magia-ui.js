/* Estúdio 2D: botões de personagens, biblioteca, importação de puppets (PNG, SVG, JSON), busca em fontes autorizadas e câmera.
   Arquivos de fora nunca são executados: SVG é limpo e convertido em PNG; JSON só é lido como dados; downloads passam pelo servidor da Astra
   (só HTTPS, só Openverse e OpenGameArt, só licenças que permitem modificar) e sempre pedem confirmação. */
(()=>{'use strict';
const N=window.Estudio2D,E=window.__estudio,$=i=>document.getElementById(i);if(!E)return;
const {el,botao,aviso,caixa}=E,P=()=>E.P;
const chave=(()=>{try{return parent!==window&&parent.document.querySelector('meta[name=chave]')?.content||''}catch(e){return''}})();
const api=async(rota,op={})=>{if(!chave)throw Error('a busca na internet só funciona com o Estúdio aberto dentro da Astra');const r=await fetch('/api/'+rota,{...op,headers:{'X-Astra':chave,'Content-Type':'application/json'}});const j=await r.json().catch(()=>({erro:'resposta inválida'}));if(!r.ok||j.erro)throw Error(j.erro||('erro '+r.status));return j};
const creditar=c=>{const p=P();p.creditos=p.creditos||[];if(c&&!p.creditos.some(x=>x.pagina===c.pagina&&x.nome===c.nome))p.creditos.push(c)};

/* ---------- botões na barra de ferramentas ---------- */
const ferr=$('ferr'),bt=(txt,tit,fn)=>{const b=el('button',txt,{title:tit});b.onclick=fn;ferr.appendChild(b);return b};
bt('🦄','Adicionar Lumi (alicórnio original da Astra)',()=>{const n=E.cena().objetos.filter(o=>o.especie==='quadrupede').length,o=N.alicornio(n?'Lumi '+(n+1):'Lumi');E.novo(o);o.base.y=P().altura-N.alturaPata-70;o.chao=o.base.y;E.desenhar()});
bt('📚','Biblioteca: personagens, poses, bocas, olhos, expressões e movimentos',()=>biblioteca());
const arq=el('input',null,{type:'file',multiple:true,accept:'.fla,.xfl,.zip,.swf,.png,.jpg,.jpeg,.webp,.svg,.json,image/png,image/jpeg,image/webp,image/svg+xml,application/json',hidden:true});ferr.appendChild(arq);
bt('🧩','Importar puppet: Flash .fla (CS5+), SVG em camadas (grupos = articulações), vários PNGs (um por parte) ou personagem .json',()=>arq.click());
bt('🌐','Buscar puppets livres na internet (Openverse, OpenGameArt)',()=>busca());
bt('🎥','Câmera da cena',()=>camera());

/* ---------- montagem de puppet a partir de peças ---------- */
const imgDe=u=>new Promise((ok,erro)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>erro(Error('imagem inválida'));i.src=u});
const caixaAlfa=(cv)=>{const c=cv.getContext('2d'),d=c.getImageData(0,0,cv.width,cv.height).data;let x0=cv.width,y0=cv.height,x1=-1,y1=-1;for(let y=0;y<cv.height;y++)for(let x=0;x<cv.width;x++)if(d[(y*cv.width+x)*4+3]>8){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}return x1<0?null:[x0,y0,x1-x0+1,y1-y0+1]};
const recorte=(cv,[x,y,w,h])=>{const r=el('canvas',null,{width:w,height:h});r.getContext('2d').drawImage(cv,x,y,w,h,0,0,w,h);return r.toDataURL('image/png')};
/** Peças [{nome,url,x,y,w,h,pai,px,py,troca}] numa moldura W×H viram um boneco: a hierarquia vira articulações; (px,py) é o ponto de giro. */
function montar(nome,pecas,W,H,credito){const p=P(),ids=[],usado=new Set(['raiz']),partes=[{id:'raiz',pai:null,x:0,y:0,rot:0,comp:1,z:0,desenho:{tipo:'nada',w:1,cor:'#000000'}}];
 const idDe=n=>{const b=(n||'parte').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\w]/g,'_').replace(/^_+|_+$/g,'').slice(0,24)||'parte';let x=b,k=2;while(usado.has(x))x=b+'_'+k++;usado.add(x);return x};
 const L=pecas.slice(0,200),pv=L.map(q=>q.px!=null?{x:q.px,y:q.py}:q.w?(q.h>q.w*1.5?{x:q.x+q.w/2,y:q.y+q.w/2}:{x:q.x+q.w/2,y:q.y+q.h/2}):{x:W/2,y:H/2});
 L.forEach((q,i)=>{const id=idDe(q.nome);ids.push(id);const pp=q.pai!=null?pv[q.pai]:{x:W/2,y:H/2},m=pv[i];let d={tipo:'nada',w:1,cor:'#888888'};
  if(q.url){const rid='p'+N.uid();p.recursos[rid]=q.url;d={tipo:'imagem',rec:rid,ix:q.x-m.x,iy:q.y-m.y,iw:q.w,ih:q.h,w:Math.max(6,Math.min(q.w,q.h)),cor:'#888888'}}if(q.troca)d.troca=q.troca;
  partes.push({id,pai:q.pai!=null?q.pai:'raiz',x:m.x-pp.x,y:m.y-pp.y,rot:0,comp:Math.max(8,q.w?Math.hypot(q.w,q.h)/2:8),z:i+1,desenho:d})});for(const x of partes)if(typeof x.pai==='number')x.pai=ids[x.pai]||'raiz';/* mãe pode vir depois na ordem das camadas */
 const o=N.objeto('boneco',nome.slice(0,40),{partes});if(credito){o.creditos=[credito];creditar(credito)}E.novo(o);const k=Math.min(1,p.largura*.55/W,p.altura*.7/H);o.base.esc=Math.round(k*100)/100;o.chao=o.base.y;E.painel();E.desenhar();
 const tr=L.filter(q=>q.troca).length;aviso(nome+': '+L.length+' parte(s), '+L.filter(q=>q.pai!=null).length+' articulada(s), '+tr+' variante(s) de boca/olho/expressão.',6000);return o}
const renderiza=async(svg,W,H)=>{const i=await imgDe('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg.replace(/<svg\b/,`<svg width="${W}" height="${H}"`))),cv=el('canvas',null,{width:W,height:H});cv.getContext('2d').drawImage(i,0,0,W,H);return cv};
/** SVG: limpa, mantém a hierarquia de grupos (articulações), pivôs e variantes; cada grupo vira um PNG no traço original. */
async function deSVG(nome,txt,credito){const {w,h,pecas:E2}=N.estruturaSVG(txt),k=Math.min(4,Math.max(1,1400/Math.max(w,h))),W=Math.round(w*k),H=Math.round(h*k),pecas=[];
 for(const c of E2.slice(0,200)){const cv=await renderiza(c.svg,W,H),b=caixaAlfa(cv),q={nome:c.nome,pai:c.pai,troca:c.troca};if(b)Object.assign(q,{url:recorte(cv,b),x:b[0],y:b[1],w:b[2],h:b[3]});
  if(c.pivo){const pb=caixaAlfa(await renderiza(c.pivo,W,H));if(pb){q.px=pb[0]+pb[2]/2;q.py=pb[1]+pb[3]/2}}pecas.push(q)}
 if(!pecas.some(q=>q.url))throw Error('o SVG não tem nada visível');return montar(nome,pecas,W,H,credito)}
/** Vários PNGs (camadas exportadas na mesma moldura): cada arquivo é uma parte; boca_/olho_/expr_/chifre/orelha/crina ficam presos à cabeça. */
async function dePNGs(arqs){const ims=[];for(const a of arqs.slice(0,200)){const u=await lerURL(a);if(!/^data:image\/(png|webp);base64,/.test(u))throw Error(a.name+': use PNG');ims.push({nome:a.name.replace(/\.[^.]+$/,''),i:await imgDe(u)})}
 const W=Math.max(...ims.map(x=>x.i.naturalWidth)),H=Math.max(...ims.map(x=>x.i.naturalHeight));if(W*H>4096*4096)throw Error('imagens grandes demais');
 const pecas=ims.map(x=>{const cv=el('canvas',null,{width:W,height:H});cv.getContext('2d').drawImage(x.i,0,0);const b=caixaAlfa(cv);return b?{nome:x.nome,url:recorte(cv,b),x:b[0],y:b[1],w:b[2],h:b[3],pai:null}:null}).filter(Boolean);
 const ci=pecas.findIndex(q=>/^(cabeca|cabeça|head)/i.test(q.nome));if(ci>=0)pecas.forEach((q,i)=>{if(i!==ci&&/^(boca|mouth|olho|eye|expr|chifre|horn|orelha|ear|crina|mane|franja)/i.test(q.nome))q.pai=ci});
 const ord=[...pecas.keys()].sort((a,b)=>(pecas[a].pai!=null)-(pecas[b].pai!=null)),mapa=new Map(ord.map((v,i)=>[v,i])),L=ord.map(i=>({...pecas[i],pai:pecas[i].pai!=null?mapa.get(pecas[i].pai):null}));
 N.marcarTrocas(L);return montar(ims.length>1?'Puppet':ims[0].nome,L,W,H)}
/** PNG: uma peça só, ou separada pelas áreas transparentes (peças soltas de um puppet). */
async function dePNG(nome,url,credito,separar){const i=await imgDe(url),W=i.naturalWidth,H=i.naturalHeight;if(W*H>4096*4096)throw Error('imagem grande demais');const cv=el('canvas',null,{width:W,height:H});cv.getContext('2d').drawImage(i,0,0);
 if(!separar){const b=caixaAlfa(cv)||[0,0,W,H];return montar(nome,[{nome:'inteiro',url:recorte(cv,b),x:b[0],y:b[1],w:b[2],h:b[3]}],W,H,credito)}
 const k=Math.min(1,256/Math.max(W,H)),w=Math.max(1,Math.round(W*k)),h=Math.max(1,Math.round(H*k)),pq=el('canvas',null,{width:w,height:h}),pc=pq.getContext('2d');pc.drawImage(i,0,0,w,h);const d=pc.getImageData(0,0,w,h).data,rot=new Int32Array(w*h).fill(-1),caixas=[];
 for(let s=0;s<w*h;s++){if(rot[s]>=0||d[s*4+3]<=20)continue;const id=caixas.length,pilha=[s];rot[s]=id;let x0=w,y0=h,x1=0,y1=0,n=0;while(pilha.length){const q=pilha.pop(),x=q%w,y=(q/w)|0;n++;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;for(const v of[q-1,q+1,q-w,q+w]){if(v<0||v>=w*h||rot[v]>=0||d[v*4+3]<=20||(v===q-1&&x===0)||(v===q+1&&x===w-1))continue;rot[v]=id;pilha.push(v)}}caixas.push({n,b:[x0,y0,x1-x0+1,y1-y0+1]})}
 const min=w*h*.002,boas=caixas.filter(c=>c.n>=min).slice(0,60);if(boas.length<2)return autoRig(nome,i,credito);
 const pecas=boas.map((c,i)=>{const b=[Math.max(0,Math.floor(c.b[0]/k)-1),Math.max(0,Math.floor(c.b[1]/k)-1),0,0];b[2]=Math.min(W-b[0],Math.ceil(c.b[2]/k)+2);b[3]=Math.min(H-b[1],Math.ceil(c.b[3]/k)+2);return{nome:'peça',url:recorte(cv,b),x:b[0],y:b[1],w:b[2],h:b[3]}});return montar(nome,pecas,W,H,credito)}
/** .fla (XFL, CS5+): converte camadas do Animate em partes; pontos de giro viram articulações; bocas e olhos com vários quadros viram variantes. */
const VAZIO='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
/** Imagem comum (um desenho só) -> puppet articulado, sem redesenhar o personagem:
    1) tira fundo liso; 2) acha pernas (trechos separados acima da sombra), corpo e cabeça (lado mais alto);
    3) reconstrói o que fica escondido: pernas ganham um "toco" por baixo do corpo, o corpo é completado sob a cabeça (cor vizinha);
    4) rosto gerado com as cores do próprio desenho: pupila solta (olhar), pálpebras (piscar), 7 bocas (fonemas) e sobrancelhas (expressões). */
async function autoRig(nome,img,credito){const W=img.naturalWidth,H=img.naturalHeight,cv=el('canvas',null,{width:W,height:H}),c=cv.getContext('2d',{willReadFrequently:true});c.drawImage(img,0,0);const id=c.getImageData(0,0,W,H),d=id.data;
 let tr=0;for(let k=3;k<d.length;k+=4*7)if(d[k]<20)tr++;if(tr<W*H/7*.02){const ref=[d[0],d[1],d[2]],tol=48,vis=new Uint8Array(W*H),pilha=[];for(let x=0;x<W;x++)pilha.push(x,(H-1)*W+x);for(let y=0;y<H;y++)pilha.push(y*W,y*W+W-1);
  const parecido=q=>Math.abs(d[q*4]-ref[0])+Math.abs(d[q*4+1]-ref[1])+Math.abs(d[q*4+2]-ref[2])<tol;while(pilha.length){const q=pilha.pop();if(vis[q]||!parecido(q))continue;vis[q]=1;d[q*4+3]=0;const x=q%W;if(x>0)pilha.push(q-1);if(x<W-1)pilha.push(q+1);if(q>=W)pilha.push(q-W);if(q<W*(H-1))pilha.push(q+W)}c.putImageData(id,0,0)}
 const b=caixaAlfa(cv);if(!b)throw Error('não achei o desenho (imagem vazia ou fundo igual ao desenho)');const[bx,by,bw,bh]=b,a=(x,y)=>d[(y*W+x)*4+3]>40,lum=q=>.3*d[q]+.59*d[q+1]+.11*d[q+2];
 const trechos=y=>{const r=[];let ini=-1;for(let x=bx;x<bx+bw;x++){const v=a(x,y);if(v&&ini<0)ini=x;if(!v&&ini>=0){if(x-ini>=Math.max(2,bw*.01))r.push([ini,x]);ini=-1}}if(ini>=0)r.push([ini,bx+bw]);return r};
 let quadril=by+bh,yA=-1;for(let y=by+bh-1;y>by+bh*.6;y--)if(trechos(y).length>=2){yA=y;break}if(yA>0){let falha=0;for(let y=yA;y>by+bh*.3;y--){if(trechos(y).length>=2){quadril=y;falha=0}else if(++falha>bh*.02)break}}
 const alturaPernas=yA-quadril,temPernas=yA>0&&alturaPernas>bh*.1;let pernas=[];if(temPernas){const yb=quadril+Math.round(alturaPernas*.3);pernas=trechos(yb).filter(t=>t[1]-t[0]>bw*.02)}
 const qua=bw>bh*1.05,cimaY=x=>{for(let yy=by;yy<by+bh;yy++)if(a(x,yy))return yy;return by+bh},esq=cimaY(bx+Math.round(bw*.15)),dir=cimaY(bx+Math.round(bw*.85)),ladoCab=qua?(esq<dir?-1:1):0;
 const cx=ladoCab<0?bx+bw*.32:bx+bw*.68,cyCab=by+bh*.45,sob=Math.max(3,Math.round(bw*.01));
 /* caixa da cabeça: quadrúpede = lado alto; em pé = terço de cima */
 const cab=ladoCab?{x0:ladoCab<0?bx:cx,x1:ladoCab<0?cx:bx+bw,y0:by,y1:cyCab}:(bh>bw*1.2?{x0:bx,x1:bx+bw,y0:by,y1:by+bh*.3}:null);
 /* cores do próprio desenho: contorno (mais escuro frequente) e pele (mediana da cabeça) */
 const amostra=[];for(let q=0;q<d.length;q+=4*13)if(d[q+3]>200)amostra.push(q);amostra.sort((p,q)=>lum(p)-lum(q));const qc=amostra[Math.floor(amostra.length*.03)]??0,contorno=`rgb(${d[qc]},${d[qc+1]},${d[qc+2]})`;
 let pele='rgb(230,200,240)';if(cab){const ps=[];for(let y=Math.round(cab.y0);y<cab.y1;y+=3)for(let x=Math.round(cab.x0);x<cab.x1;x+=3){const q=(y*W+x)*4;if(d[q+3]>200&&lum(q)>90)ps.push(q)}ps.sort((p,q)=>lum(p)-lum(q));const qm=ps[ps.length>>1];if(qm!=null)pele=`rgb(${d[qm]},${d[qm+1]},${d[qm+2]})`}
 /* olho: maior mancha escura compacta na cabeça; a pupila vira parte própria e o buraco é preenchido com o branco do olho */
 let olho=null;if(cab){const x0=Math.round(cab.x0),y0=Math.round(cab.y0),w=Math.round(cab.x1-cab.x0),h=Math.round(cab.y1-cab.y0),rot=new Int32Array(w*h).fill(-1),esc0=(x,y)=>{if(x<0||y<0||x>=w||y>=h)return false;const q=((y0+y)*W+x0+x)*4;return d[q+3]>200&&lum(q)<70},R2=Math.max(2,Math.round(Math.min(w,h)*.012)),escuro=(x,y)=>esc0(x,y)&&esc0(x-R2,y)&&esc0(x+R2,y)&&esc0(x,y-R2)&&esc0(x,y+R2)/* tira traços finos (contorno, cílios) */;let melhor=null;
  for(let s=0;s<w*h;s++){if(rot[s]>=0||!escuro(s%w,(s/w)|0))continue;const pil=[s],pts=[];rot[s]=s;while(pil.length){const q=pil.pop(),x=q%w,y=(q/w)|0;pts.push(q);for(const[v,ok]of[[q-1,x>0],[q+1,x<w-1],[q-w,y>0],[q+w,y<h-1]])if(ok&&rot[v]<0&&escuro(v%w,(v/w)|0)){rot[v]=s;pil.push(v)}}
   let a0=w,b0=h,a1=0,b1=0;for(const q of pts){const x=q%w,y=(q/w)|0;a0=Math.min(a0,x);a1=Math.max(a1,x);b0=Math.min(b0,y);b1=Math.max(b1,y)}const ww=a1-a0+1,hh=b1-b0+1,ench=pts.length/(ww*hh);
   /* olho de verdade tem entorno claro (branco do olho); crina e contorno não */let cl=0,tot=0;const m=R2*3+2;for(let k=0;k<48;k++){const an=k/48*2*Math.PI,xx=Math.round(x0+a0+ww/2+Math.cos(an)*(ww/2+m)),yy=Math.round(y0+b0+hh/2+Math.sin(an)*(hh/2+m));if(xx<0||yy<0||xx>=W||yy>=H)continue;const q=(yy*W+xx)*4;if(d[q+3]<100)continue;tot++;if(lum(q)>105)cl++}/* branco ou íris clara */const sc=tot?cl/tot:0;
   if(pts.length>w*h*.002&&ench>.28&&ww/hh>.35&&ww/hh<2.6&&b0<h*.85&&sc>.5&&(!melhor||sc*Math.sqrt(pts.length)>melhor.sc*Math.sqrt(melhor.pts.length)))melhor={pts,x:x0+a0,y:y0+b0,w:ww,h:hh,sc}}
  if(melhor){const pc=el('canvas',null,{width:W,height:H}),pd=pc.getContext('2d'),o=pd.createImageData(W,H);let br=[255,255,255];
   {const cxo=melhor.x+melhor.w/2,cyo=melhor.y+melhor.h/2,r=Math.max(melhor.w,melhor.h);let mx=-1;for(let y=Math.round(cyo-r);y<cyo+r;y++)for(let x=Math.round(cxo-r);x<cxo+r;x++){if(x<0||y<0||x>=W||y>=H)continue;const q=(y*W+x)*4;if(d[q+3]>200&&lum(q)>mx){mx=lum(q);br=[d[q],d[q+1],d[q+2]]}}}
   {const S=new Set(melhor.pts);for(const s of melhor.pts){const x=s%w,y=(s/w)|0;for(let dy=-R2;dy<=R2;dy++)for(let dx=-R2;dx<=R2;dx++)if(esc0(x+dx,y+dy))S.add((y+dy)*w+x+dx)}melhor.pts=[...S]}
   for(const s of melhor.pts){const x=x0+s%w,y=y0+((s/w)|0),q=(y*W+x)*4;o.data.set(d.subarray(q,q+4),q);d[q]=br[0];d[q+1]=br[1];d[q+2]=br[2]}pd.putImageData(o,0,0);c.putImageData(id,0,0);
   melhor.x-=R2;melhor.y-=R2;melhor.w+=2*R2;melhor.h+=2*R2;olho={...melhor,url:recorte(pc,[melhor.x,melhor.y,melhor.w,melhor.h]),cx:melhor.x+melhor.w/2,cy:melhor.y+melhor.h/2,r:Math.max(melhor.w,melhor.h)*.56}}}
 const pecas=[],corte=(nome,f,piv,pai)=>{const pc=el('canvas',null,{width:W,height:H}),pd=pc.getContext('2d'),o=pd.createImageData(W,H);let x0=W,y0=H,x1=-1,y1=-1;for(let y=by;y<by+bh;y++)for(let x=bx;x<bx+bw;x++){const q=(y*W+x)*4;if(d[q+3]>8&&f(x,y)){o.data.set(d.subarray(q,q+4),q);if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}}if(x1<0)return-1;pd.putImageData(o,0,0);const bb=[x0,y0,x1-x0+1,y1-y0+1];pecas.push({nome,url:recorte(pc,bb),x:x0,y:y0,w:bb[2],h:bb[3],px:piv.x,py:piv.y,pai});return pecas.length-1};
 const desenho=(nome,x,y,w,h,fn,pai,troca,extra)=>{const k=el('canvas',null,{width:Math.max(1,Math.ceil(w)),height:Math.max(1,Math.ceil(h))}),g=k.getContext('2d');fn(g,w,h);pecas.push({nome,url:k.toDataURL(),x,y,w:k.width,h:k.height,px:x+w/2,py:y+h/2,pai,troca,...extra});return pecas.length-1};
 /* ordem de desenho: pernas atrás do corpo (o toco fica escondido), corpo, cabeça e rosto na frente */
 const iCorpo=pernas.length?pernas.length:0;
 pernas.forEach((t,i)=>{const m=Math.round((t[0]+t[1])/2),lg=t[1]-t[0],x0=t[0]-lg*.35,x1=t[1]+lg*.35,toco=lg*.6;corte('perna_'+(i+1),(x,y)=>y>=quadril-toco&&x>=x0&&x<=x1,{x:m,y:quadril},iCorpo)});
 const corpo=corte('corpo',(x,y)=>(!temPernas||y<quadril+sob)&&(!ladoCab||(ladoCab<0?x>cx-sob*4:x<cx+sob*4)||y>cyCab),{x:bx+bw/2,y:temPernas?quadril:by+bh/2},null);
 let cabeca=-1;if(ladoCab)cabeca=corte('cabeca',(x,y)=>(ladoCab<0?x<=cx:x>=cx)&&y<=cyCab+sob,{x:cx,y:cyCab-bh*.08},corpo);
 const pai=cabeca>=0?cabeca:corpo;
 /* chifre: ponta estreita no alto da cabeça (unicórnio) vira parte própria, presa à cabeça */
 let chifre=false;if(cab&&cabeca>=0){const larg=y=>{let n=0,x0=-1;for(let x=Math.round(cab.x0);x<cab.x1;x++)if(a(x,y)){n++;if(x0<0)x0=x}return[n,x0]};let topo=Math.round(cab.y0);while(topo<cab.y1&&!larg(topo)[0])topo++;const hw=cab.x1-cab.x0;let y=topo;while(y<cab.y1&&larg(y)[0]<hw*.16)y++;
  if(y-topo>(cab.y1-cab.y0)*.12){const[n,x0]=larg(y-1);const xb=x0+n/2,mg=hw*.1;chifre=true;const xs=[];for(let yy=topo;yy<y;yy++){const[m,xx]=larg(yy);xs.push(xx,xx+m)}const xa=Math.min(...xs)-2,xz=Math.max(...xs)+2;corte('chifre',(x,yy)=>yy<y+2&&yy>=topo&&x>=xa&&x<=xz,{x:xb,y:y},cabeca)}}
 if(cab){const hw=cab.x1-cab.x0,hh=cab.y1-cab.y0,s=Math.min(hw,hh),mw=s*.3,mh=s*.22;let frente=ladoCab<0?cab.x0+hw*.2:ladoCab>0?cab.x1-hw*.2:cab.x0+hw/2,my=ladoCab?cab.y0+hh*.78:cab.y0+hh*.75;
  /* boca em relação ao olho: abaixo e para a frente do focinho, procurando pele por perto */if(olho){const R=olho.r;frente=olho.cx+(ladoCab||0)*R*1.1;my=olho.cy+R*2.3;let melhorP=null;for(let dy=-R;dy<=R*1.5;dy+=2)for(let dx=-R*1.5;dx<=R*1.5;dx+=2){const x=Math.round(frente+dx),y=Math.round(my+dy);if(x<0||y<0||x>=W||y>=H)continue;const q=(y*W+x)*4;if(d[q+3]>200&&lum(q)>150){const dd=dx*dx+dy*dy;if(!melhorP||dd<melhorP[2])melhorP=[x,y,dd]}}if(melhorP){frente=melhorP[0];my=melhorP[1]}}
  if(olho)pecas.push({nome:'pupila',url:olho.url,x:olho.x,y:olho.y,w:olho.w,h:olho.h,px:olho.cx,py:olho.cy,pai,extra:{olhar:Math.max(2,olho.r*.3)}});
  const linha=g=>{g.strokeStyle=contorno;g.lineWidth=Math.max(1.5,s*.018);g.lineCap='round';g.lineJoin='round'};
  /* 7 bocas por abertura: M/B/P, neutra, F/V, E, L, O, A */const BOC=[['M',0,.05],['neutra',.1,.1],['F',.2,.2],['E',.35,.22],['L',.5,.35],['O',.7,.5],['A',1,.62]];
  BOC.forEach(([fon,ab,lar],i)=>desenho('boca_'+fon,frente-mw/2,my-mh/2,mw,mh,(g,w,h)=>{if(fon==='M')return;/* boca fechada = a boca original do desenho */linha(g);const ab2=ab*h*.8,lw=fon==='O'?w*.38:w*(.55+lar*.4);g.beginPath();if(ab2<2){g.moveTo(w/2-lw/2,h/2);g.quadraticCurveTo(w/2,h/2+(fon==='M'?0:h*.08),w/2+lw/2,h/2);g.stroke();return}
   g.ellipse(w/2,h/2,lw/2,ab2/2,0,0,7);g.fillStyle='#5a1624';g.fill();g.save();g.clip();if(fon==='F'||fon==='E'){g.fillStyle='#fff';g.fillRect(0,h/2-ab2/2,w,ab2*.35)}if(ab>.45){g.fillStyle='#e06a84';g.beginPath();g.ellipse(w/2,h/2+ab2*.38,lw*.32,ab2*.3,0,0,7);g.fill()}g.restore();g.stroke()},pai,{grupo:'boca',i,n:BOC.length,chave:null,chaves:[]}));
  if(olho){const ex=olho.cx-olho.r,ey=olho.cy-olho.r,er=olho.r*2;['aberto','meio','fechado'].forEach((k,i)=>desenho('palpebra_'+k,ex,ey,er,er,(g,w,h)=>{if(!i)return;linha(g);const fim=i===1?h*.5:h*.82;g.fillStyle=pele;g.beginPath();g.ellipse(w/2,h/2,w*.5,h*.5,0,Math.PI,2*Math.PI);g.lineTo(w,h/2);g.ellipse(w/2,h/2,w*.5,fim-h/2,0,0,Math.PI);g.closePath();g.fill();g.beginPath();g.ellipse(w/2,h/2,w*.48,fim-h/2,0,0,Math.PI);g.stroke()},pai,{grupo:'olho',i,n:3,inv:1,chave:null,chaves:[]}));
   /* sobrancelhas por expressão */const EX=[['neutra',0,0],['feliz',-.15,-.1],['triste',.35,.05],['brava',-.45,.08],['surpresa',0,-.35]],CH=EX.map(x=>x[0]);EX.forEach(([k,ang,sub],i)=>desenho('sobr_'+k,olho.cx-olho.r*1.3,olho.cy-olho.r*2.1,olho.r*2.6,olho.r*1.4,(g,w,h)=>{if(k==='neutra')return;linha(g);g.lineWidth*=1.6;const lad=ladoCab||1,y=h*(.55+sub);g.beginPath();g.moveTo(w*.1,y+ang*h*lad*.6);g.quadraticCurveTo(w/2,y-h*.18,w*.9,y-ang*h*lad*.6);g.stroke()},pai,{grupo:'expr',i,n:EX.length,chave:k,chaves:CH}))}}
 pernas.forEach((_,i)=>{pecas[i].pai=corpo});
 if(pecas.length<2)return montar(nome,[{nome:'inteiro',url:recorte(cv,b),x:bx,y:by,w:bw,h:bh}],W,H,credito);
 const o=montar(nome,pecas,W,H,credito);pecas.forEach((q,k)=>{const p=o&&o.partes&&o.partes[k+1];if(q.extra&&p)Object.assign(p.desenho,q.extra)});
 aviso('Imagem virou puppet: '+[ladoCab?'cabeça':'',olho?'olho com pupila, piscar e sobrancelhas':'',cab?'7 bocas':'',chifre?'chifre (magia)':'','corpo',pernas.length+' perna(s)'].filter(Boolean).join(', ')+'. Ajuste tudo em Boneco → Parte.',8000);return o}
/* ---------- cache (IndexedDB) e indicador de progresso da importação de puppets ---------- */
const CACHE_V='c3',CACHE_MAX=6;
const idb=()=>new Promise((ok,no)=>{try{const r=indexedDB.open('astra-estudio-cache',1);r.onupgradeneeded=()=>r.result.createObjectStore('c');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)}catch(e){no(e)}});
const idbOp=async(modo,fn)=>{const d=await idb();return new Promise((ok,no)=>{const t=d.transaction('c',modo),st=t.objectStore('c'),r=fn(st);t.oncomplete=()=>{d.close();ok(r&&r.result)};t.onerror=()=>{d.close();no(t.error)}})};
/** hash do arquivo: SHA-256 quando o navegador deixa (https/localhost); senão FNV-1a sobre todos os bytes (iPad/celular via http na rede local) */
async function hashBuf(buf){try{if(crypto&&crypto.subtle){const h=new Uint8Array(await crypto.subtle.digest('SHA-256',buf));return[...h].map(b=>b.toString(16).padStart(2,'0')).join('')}}catch(e){}let a=0x811c9dc5,b=0x1b873593;const u=new Uint8Array(buf);for(let i=0;i<u.length;i++){a=Math.imul(a^u[i],16777619)>>>0;b=Math.imul(b+u[i]+i,2246822519)>>>0}return'f'+u.length+'-'+a.toString(16)+b.toString(16)}
const cacheLer=async k=>{try{return await idbOp('readonly',s=>s.get(k))}catch(e){return null}};
const cacheGravar=async(k,v)=>{try{await idbOp('readwrite',s=>s.put(v,k));const ks=await idbOp('readonly',s=>s.getAllKeys());if(ks&&ks.length>CACHE_MAX){const todos=[];for(const x of ks)todos.push([x,(await cacheLer(x))?.t||0]);todos.sort((a,b)=>a[1]-b[1]);await idbOp('readwrite',s=>{todos.slice(0,todos.length-CACHE_MAX).forEach(z=>s.delete(z[0]))})}}catch(e){}};
window.__astraCacheLimpar=()=>idbOp('readwrite',s=>s.clear());
let barra=null;const prog=(pct,txt)=>{if(!barra){barra=document.createElement('div');barra.id='impProg';barra.style.cssText='position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:99999;min-width:min(420px,92vw);background:#0d1b2a;color:#cfe;border:1px solid #2bd;border-radius:10px;padding:8px 12px;font:13px system-ui;box-shadow:0 4px 18px #000a';barra.innerHTML='<div class="t"></div><div style="height:8px;background:#123;border-radius:5px;margin-top:6px;overflow:hidden"><div class="b" style="height:100%;width:0;background:linear-gradient(90deg,#2bd,#6f8);transition:width .2s"></div></div>';document.body.append(barra)}
 if(pct==null){barra.remove();barra=null;return}barra.querySelector('.t').textContent=txt||'';barra.querySelector('.b').style.width=Math.max(0,Math.min(100,pct))+'%';barra.setAttribute('role','progressbar');barra.setAttribute('aria-valuenow',Math.round(pct))};
window.__astraProg=prog;
/** SWF que o leitor próprio não entendeu: tenta o FFDec (JPEXS) do servidor local da Astra, se o usuário o instalou. Retorna true se importou. */
async function viaFFDec(nome,sb,erro){try{const st=await fetch('/api/status',{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null);if(!st||!st.ffdec||!st.java){aviso('SWF não importado ('+erro.message+'). Para formatos Flash antigos, instale o FFDec (ffdec/instalar-ffdec.sh) e abra a Astra pelo servidor Mac (mac-web/servir.js).',9000);return false}
 aviso('Convertendo com o FFDec (JPEXS)…',60000);prog(15,'FFDec: convertendo o SWF para FLA…');const r=await fetch('/api/ffdec/converter?formato=fla&versao=cs6',{method:'POST',body:sb});if(!r.ok){prog(null);const j=await r.json().catch(()=>({}));throw Error(j.erro||'FFDec falhou')}
 const bytes=await r.arrayBuffer();prog(40,'Importando o FLA convertido…');const L=await window.Fla2D.leitorZip(bytes);const pr=window.prompt;window.prompt=(m,d)=>d;try{await deFLA(nome.replace(/\.swf$/i,''),bytes,{todas:true,progressivo:true,leitor:L})}finally{window.prompt=pr}return true}catch(e){prog(null);aviso('FFDec: '+e.message,8000);return false}}
window.__estudioFFDec=viaFFDec;
window.__estudioFLA=(n,b,op)=>deFLA(n,b,op);window.__estudioSWF=deSWF;async function deFLA(nome,buf,op={}){if(buf&&buf.byteLength>8&&window.__flaAntigo&&window.__flaAntigo.ehBinario(buf)){await window.__flaAntigo.dialogo(nome,buf);return null}const usaCache=op.cache!==false&&buf&&op.todas;let chave=null;
 if(usaCache){try{chave='puppet:'+CACHE_V+':'+await hashBuf(buf);const c=await cacheLer(chave);if(c&&c.o){prog(100,'Puppet já importado antes: carregando do cache…');const o=restaurar(c.o,nome);prog(null);aviso(nome+': carregado do cache (instantâneo). '+(c.info||''),5000);return o}}catch(e){}}
 const o=await deFLA2(nome,buf,op);if(o&&chave){const grava=async()=>{try{await o.__prontos;cacheGravar(chave,{t:Date.now(),info:o.partes.length+' partes, '+(o.angulos||[]).length+' ângulo(s)',o:serializar(o)})}catch(e){}};grava()}return o}
/** objeto → JSON portátil: imagens inline (ids de recurso viram data-URLs) */
function serializar(o){const rec=P().recursos,c=JSON.parse(JSON.stringify(o)),R={};const colhe=ps=>{for(const p of ps||[])if(p.desenho&&p.desenho.rec&&rec[p.desenho.rec])R[p.desenho.rec]=rec[p.desenho.rec]};colhe(c.partes);for(const a of c.angulos||[])colhe(a.partes);return{obj:c,rec:R}}
function restaurar(z,nome){const rec=P().recursos,mapa={};for(const k in z.rec){const n='p'+N.uid();mapa[k]=n;rec[n]=z.rec[k]}const re=ps=>{for(const p of ps||[])if(p.desenho&&p.desenho.rec&&mapa[p.desenho.rec])p.desenho.rec=mapa[p.desenho.rec]};const c=z.obj;re(c.partes);for(const a of c.angulos||[])re(a.partes);
 const o=N.objeto('boneco',(c.nome||nome).slice(0,40),{partes:c.partes}),id=o.id;Object.assign(o,c);o.id=id;E.novo(o);E.painel();E.desenhar();return o}
async function deFLA2(nome,buf,op={}){const F=window.Fla2D;if(!F)throw Error('leitor de FLA não carregado');aviso('Lendo o .fla…',8000);const X=op.leitor?await F.abrirLeitor(op.leitor):await F.abrir(buf),v=F.vistas(X);
 let vista=v.atual;if(v.lista.length>1&&!op.todas){const r=prompt('Este puppet tem '+v.lista.length+' vistas (quadros '+v.lista.join(', ')+').\nQual quadro usar? (o atual do palco é '+v.atual+')',String(v.atual));if(r===null)return;vista=Math.max(0,parseInt(r,10)||0)}
 const PG={v:0,n:1},conv=async(vista,nome)=>{const lista=F.pecas(X,vista),pecas=[],mapa=new Map(),cnt=new Map();
 /* 1ª passada barata: acha a caixa do puppet no palco (baixa resolução) e só renderiza essa região, mais rápido e mais nítido */
 let ux0=1e9,uy0=1e9,ux1=-1e9,uy1=-1e9;{const SW=X.largura,SH=X.altura,k0=Math.min(.35,700/Math.max(SW,SH)),w0=Math.round(SW*k0),h0=Math.round(SH*k0),uni=async d=>{const cv=await renderiza(F.svg(d.c,d.defs,[0,0,SW,SH]),w0,h0),b=caixaAlfa(cv);if(b){ux0=Math.min(ux0,b[0]/k0);uy0=Math.min(uy0,b[1]/k0);ux1=Math.max(ux1,(b[0]+b[2])/k0);uy1=Math.max(uy1,(b[1]+b[3])/k0)}};
  for(const q of lista){if(q.svg)await uni(q.svg);else if(q.variantes)for(const x of q.variantes.slice(0,4))await uni(x)}}
 if(!(ux1>ux0)){ux0=0;uy0=0;ux1=X.largura;uy1=X.altura}const mg=Math.max(6,.06*Math.max(ux1-ux0,uy1-uy0)),cx=Math.floor(ux0-mg),cy=Math.floor(uy0-mg),W0=Math.ceil(ux1-ux0+2*mg),H0=Math.ceil(uy1-uy0+2*mg),s=Math.min(2,1500/Math.max(W0,H0)),W=Math.round(W0*s),H=Math.round(H0*s);
 for(let i=0;i<lista.length;i++){const q=lista[i],piv=q.pivo?{px:(q.pivo.x-cx)*s,py:(q.pivo.y-cy)*s}:{},pai=q.pai!=null?'@'+q.pai:null;aviso('Convertendo '+(i+1)+' de '+lista.length+': '+q.nome,8000);prog(((PG.v+i/lista.length)/PG.n)*100,(PG.n>1?'Ângulo '+(PG.v+1)+' de '+PG.n+' · ':'')+'Convertendo '+(i+1)+'/'+lista.length+': '+q.nome);
  if(q.variantes){const vs=[],cvs=[];for(let k=0;k<q.variantes.length;k+=4)cvs.push(...await Promise.all(q.variantes.slice(k,k+4).map(x=>renderiza(F.svg(x.c,x.defs,[cx,cy,W0,H0]),W,H))));for(let kk=0;kk<q.variantes.length;kk++){const x=q.variantes[kk],cv=cvs[kk],b=caixaAlfa(cv);if(!b){/* quadro vazio (olho aberto sem pálpebra) continua sendo variante */vs.push({url:VAZIO,x:q.pivo?(q.pivo.x-cx)*s:0,y:q.pivo?(q.pivo.y-cy)*s:0,w:1,h:1,area:0});continue}const d=cv.getContext('2d').getImageData(b[0],b[1],b[2],b[3]).data;let area=0;for(let k=3;k<d.length;k+=4)if(d[k]>40)area++;vs.push({url:recorte(cv,b),x:b[0],y:b[1],w:b[2],h:b[3],area})}
   const v0=q.grupo==='boca'?vs.filter((x,k)=>k===0||x.area>0):vs;if(!v0.some(x=>x.area))continue;/* boca: quadro vazio não é boca; olho/asa: vazio = aberto/sem pálpebra *//* olho: quadro 0 = aberto, seguintes fecham (ordem do autor); boca: quadro 0 = neutra, demais por abertura *//* quadro 0 = como o autor deixou (olho aberto / boca neutra); demais por área: a pálpebra mais fechada e a boca mais aberta ficam no fim */const ok=q.grupo==='asa'?v0:[v0[0],...v0.slice(1).sort((a,b)=>a.area-b.area)];mapa.set(i,pecas.length);cnt.set(i,ok.length);ok.forEach((x,j)=>pecas.push({nome:q.grupo+'_'+(j+1),...x,...piv,pai,troca:ok.length>1?{grupo:q.grupo,i:j,n:ok.length,inv:q.grupo==='olho'?1:undefined,chave:null,chaves:[]}:undefined}));continue}
  if(!q.svg){mapa.set(i,pecas.length);pecas.push({nome:q.nome,pai,...(q.pivo?piv:{px:W/2,py:H/2})});continue}
  const cv=await renderiza(F.svg(q.svg.c,q.svg.defs,[cx,cy,W0,H0]),W,H),b=caixaAlfa(cv);if(!b)continue;mapa.set(i,pecas.length);pecas.push({nome:q.nome,url:recorte(cv,b),x:b[0],y:b[1],w:b[2],h:b[3],pai,...piv})}
 for(const x of pecas)if(typeof x.pai==='string')x.pai=mapa.get(+x.pai.slice(1))??null;if(!pecas.some(q=>q.url))throw Error('o .fla não tem nada visível nesta vista');
 /* recorta a moldura ao redor do puppet para não carregar o palco inteiro */const xs=pecas.filter(q=>q.url),x0=Math.min(...xs.map(q=>q.x)),y0=Math.min(...xs.map(q=>q.y)),x1=Math.max(...xs.map(q=>q.x+q.w)),y1=Math.max(...xs.map(q=>q.y+q.h));
 for(const q of pecas){if(q.url){q.x-=x0;q.y-=y0}if(q.px!=null){q.px-=x0;q.py-=y0}}const o=montar(nome,pecas,x1-x0,y1-y0);Object.defineProperty(o,'__rast',{value:{lista,mapa,vista,cnt,s,cx,cy,x0,y0,W:x1-x0,H:y1-y0},enumerable:false,configurable:true});return o}
 const vistasOk=op.todas&&v.lista.length>1?v.lista.filter(q=>q===vista||F.pecas(X,q).length):[vista];PG.n=vistasOk.length;PG.v=0;
 const o=await conv(vista,nome);const info=[];
 const angulos=async()=>{o.angulos=[{nome:'vista '+vista,partes:o.partes}];for(const q of vistasOk){if(q===vista)continue;PG.v++;try{const o2=await conv(q,nome+' v'+q),ob=E.cena().objetos,ix=ob.indexOf(o2);if(ix>=0)ob.splice(ix,1);o.angulos.push({nome:'vista '+q,partes:o2.partes});if(op.progressivo){E.painel()}}catch(e){info.push('vista '+q+': '+e.message)}}E.sel=o.id;info.push(o.angulos.length+' ângulo(s)')};
 const pronto=async()=>{try{await angulos()}finally{prog(100,'Pronto');setTimeout(()=>prog(null),1200)}if(info.length)aviso(nome+': '+info.join('; ')+'.',7000);E.painel();E.desenhar()};
 /* progressivo: o puppet já aparece na vista principal; os outros ângulos chegam em segundo plano (o.__prontos resolve quando terminar) */
 if(op.todas&&vistasOk.length>1){if(op.progressivo){o.__prontos=pronto();Object.defineProperty(o,'__prontos',{enumerable:false,value:o.__prontos});aviso(nome+': vista principal pronta; carregando '+(vistasOk.length-1)+' ângulo(s) em segundo plano…',6000)}else{await angulos();prog(null)}}else prog(null);
 if(op.animar!==false&&F.aplicarPoses&&o.__rast){try{const n=F.aplicarPoses(o,X,o.__rast,P().fps,+X.doc.getAttribute('frameRate')||24);if(n)info.push(n+' chave(s) de pose das partes')}catch(e){info.push('poses não lidas: '+e.message)}}
 if(op.animar!==false&&F.animacao){try{const ks=F.animacao(X);if(ks){const n=F.aplicarAnimacao(o,ks,o.base.esc,P().fps,+X.doc.getAttribute('frameRate')||24);info.push(n+' quadro(s)-chave de movimento do palco')}}catch(e){info.push('animação não lida: '+e.message)}}
 if(info.length&&!o.__prontos)aviso(nome+': '+info.join('; ')+'.',7000);E.painel();E.desenhar();return o}
const F2=()=>window.Fla2D;
/** animação do SWF: cada camada achatada vira uma parte; D = m_quadro · inv(m_1º) dá posição, rotação, escala e transparência independentes por quadro */
function animaSWF(o,pecas,I,s,x0,y0,W,H){if(!(I.nq>1)||!I.quadroDe)return 0;const F=F2(),fps=P().fps,r=fps/(I.fps||fps),mx=Math.min(I.nq,1200),inv=m=>{const d=m[0]*m[3]-m[1]*m[2]||1e-9;return[m[3]/d,-m[1]/d,-m[2]/d,m[0]/d,(m[2]*m[5]-m[3]*m[4])/d,(m[1]*m[4]-m[0]*m[5])/d]};
 const S=pecas.map(()=>({a:[],e:[],al:[],x:[],y:[]})),prev=pecas.map(()=>null);
 for(let f=0;f<mx;f++){const R=I.quadroDe(f),fr=Math.round(f*r);pecas.forEach((q,i)=>{const c=q._c,it=R.get(c.nome),ok=it&&it.id===c.id;let m=ok?it.m:c.m,al=ok?it.al:0;const D=F.mult(m,inv(c.m)),ang=Math.atan2(D[1],D[0])*180/Math.PI,e=Math.sqrt(Math.abs(D[0]*D[3]-D[1]*D[2]))||1e-3,px=q.px+x0,py=q.py+y0,sx=px/s,sy=py/s,X=(D[0]*sx+D[2]*sy+D[4])*s-x0-W/2,Y=(D[1]*sx+D[3]*sy+D[5])*s-y0-H/2,A=c.al?al/c.al:al,v=[ang,e,Math.min(1,A),X,Y],pv=prev[i],tw=!!pv&&v.some((z,k)=>Math.abs(z-pv[k])>1e-6);
  let ar=v[0];const L=S[i].a;if(L.length){const u=L[L.length-1].v;while(ar-u>180)ar-=360;while(u-ar>180)ar+=360}
  S[i].a.push({f:fr,v:ar,tw});S[i].e.push({f:fr,v:e,tw});S[i].al.push({f:fr,v:v[2],tw});S[i].x.push({f:fr,v:X,tw});S[i].y.push({f:fr,v:Y,tw});prev[i]=v})}
 let n=0;pecas.forEach((q,i)=>{const pt=o.partes[i+1];if(!pt)return;const t=S[i];n+=F.serieChaves(o,'p',pt.id,t.a,0,.5,10);n+=F.serieChaves(o,'ps',pt.id,t.e,1,.01,1000);n+=F.serieChaves(o,'pa',pt.id,t.al,1,.01,1000);n+=F.serieChaves(o,'px',pt.id,t.x,pt.x,.75,10);n+=F.serieChaves(o,'py',pt.id,t.y,pt.y,.75,10)});return n}
async function deSWF(nome,buf){const F=F2(),I=await F.swf(buf);
 if(I.camadas.length){const W0=Math.max(1,Math.round(I.larg)),H0=Math.max(1,Math.round(I.alt)),s=Math.min(2,2600/Math.max(W0,H0)),W=Math.round(W0*s),H=Math.round(H0*s),pecas=[];
  for(const c of I.camadas.slice(0,200)){aviso('Convertendo '+c.nome+'…',8000);const cv=await renderiza(F.svg(`<g transform="matrix(${c.m.join(' ')})">${c.svg}</g>`,[],[0,0,W0,H0]),W,H),b=caixaAlfa(cv);if(!b)continue;pecas.push({nome:c.nome.split(' ► ').pop().replace(/camada /,'camada_'),url:recorte(cv,b),x:b[0],y:b[1],w:b[2],h:b[3],px:b[0]+b[2]/2,py:b[1]+b[3]/2,_c:c})}
  if(pecas.length){const x0=Math.min(...pecas.map(q=>q.x)),y0=Math.min(...pecas.map(q=>q.y)),x1=Math.max(...pecas.map(q=>q.x+q.w)),y1=Math.max(...pecas.map(q=>q.y+q.h));for(const q of pecas){q.x-=x0;q.y-=y0;q.px-=x0;q.py-=y0}
   const o=montar(nome,pecas,x1-x0,y1-y0);let nAn=0;
   try{nAn=animaSWF(o,pecas,I,s,x0,y0,x1-x0,y1-y0)}catch(e){I.avisos.push('animação não lida: '+e.message)}
   aviso('SWF: '+pecas.length+' camada(s) vetorial(is) viraram partes'+(nAn?' com '+nAn+' chave(s) de animação ('+I.nq+' quadros)':' (1º quadro)')+'. '+I.avisos.join('; ')+'.',9000);return o}}
 const ims=[];for(const b of I.bitmaps){let cv;if(b.canvas)cv=b.canvas;else{const u=URL.createObjectURL(b.blob);try{const im=await imgDe(u);cv=el('canvas',null,{width:im.naturalWidth,height:im.naturalHeight});cv.getContext('2d').drawImage(im,0,0)}finally{URL.revokeObjectURL(u)}}
  ims.push(new File([await new Promise(r=>cv.toBlob(r,'image/png'))],'bitmap_'+b.id+'.png',{type:'image/png'}))}
 if(!ims.length)throw Error('SWF lido (v'+I.versao+', '+I.quadros+' quadros) mas sem formas visíveis nem imagens no 1º quadro');
 await dePNGs(ims.slice(0,60));aviso('SWF: '+ims.length+' imagem(ns) importada(s) como partes. '+I.avisos.join('; ')+'.',9000)}
async function importar(nome,tipo,conteudo,credito){
 if(tipo==='json'){const o=N.lerPersonagem(conteudo),im=N.imagensPersonagem(conteudo);Object.assign(P().recursos,im);const j=JSON.parse(conteudo);if(Array.isArray(j.creditos))for(const c of j.creditos.slice(0,10))creditar({nome:String(c.nome||'').slice(0,120),autor:String(c.autor||'').slice(0,80),licenca:String(c.licenca||'').slice(0,40),pagina:/^https:\/\//.test(c.pagina)?String(c.pagina).slice(0,300):'',fonte:String(c.fonte||'').slice(0,30)});E.novo(o);if(N.ehQuadrupede(o))o.base.y=P().altura-N.alturaPata-70;E.desenhar();aviso('Personagem '+o.nome+' importado.');return o}
 if(tipo==='svg')return deSVG(nome,conteudo,credito);
 return dePNG(nome,conteudo,credito,confirm('Transformar a imagem em puppet articulado?\n(OK = separa as peças soltas; se for um desenho inteiro, tira o fundo liso e cria pernas, corpo e cabeça que se mexem.\nCancelar = imagem inteira numa parte só)'))}
const lerTexto=a=>a.text(),lerURL=a=>new Promise((ok,erro)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>erro(r.error);r.readAsDataURL(a)});
arq.onchange=async()=>{const fs=[...arq.files];arq.value='';const a=fs[0];if(!a)return;if(fs.some(x=>x.size>15*2**20))return aviso('Arquivo maior que 15 MB.');if(fs.length>1){if(!fs.every(x=>/\.png$/i.test(x.name)))return aviso('Para várias partes, escolha só arquivos PNG.');try{E.guardar();await dePNGs(fs)}catch(e){aviso('Não importei: '+e.message,6000)}return}if(a.size>15*2**20)return aviso('Arquivo maior que 15 MB.');const nome=a.name.replace(/\.[^.]+$/,'').slice(0,40)||'Puppet';
 try{const ext=(a.name.match(/\.(\w+)$/)||[])[1]?.toLowerCase();
  if(ext==='json'){await importar(nome,'json',await lerTexto(a));return}
  if(ext==='svg'){await importar(nome,'svg',await lerTexto(a));return}
  if(ext==='fla'||ext==='zip'){E.guardar();const buf=await a.arrayBuffer();await deFLA(nome,buf,{todas:true,progressivo:true,leitor:ext==='zip'||new Uint8Array(buf,0,2)[0]===0x50?await F2().leitorZip(buf):undefined});return}
  if(ext==='xfl')throw Error('um .xfl é só um marcador: escolha a PASTA do XFL (botão 📁 Pasta XFL) ou o .fla/.zip');
  if(ext==='swf'){E.guardar();const sb=await a.arrayBuffer();try{await deSWF(nome,sb)}catch(e){if(!(await viaFFDec(nome,sb,e)))throw e}return}
  const u=await lerURL(a);if(!/^data:image\/(png|jpeg|webp|gif);base64,/.test(u))throw Error('formato não aceito (use PNG, SVG ou .json do Estúdio)');await importar(nome,'png',u)}catch(e){aviso('Não importei: '+e.message,6000)}};

/* ---------- busca em fontes autorizadas ---------- */
function busca(){const q=el('input',null,{placeholder:'Ex.: horse, wing, cartoon eye',style:'flex:1'}),fo=el('select');fo.append(el('option','Openverse',{value:'openverse'}),el('option','OpenGameArt',{value:'opengameart'}));
 const lista=el('div',null,{className:'lista',style:'max-height:55vh;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px'}),st=el('p','Só aparecem licenças que permitem usar e modificar (CC0, domínio público, CC BY, CC BY-SA, OGA-BY). Nada é baixado sem a sua confirmação.',{className:'s'});
 const ir=async()=>{const t=q.value.trim();if(t.length<2)return;st.textContent='Buscando…';lista.replaceChildren();try{const r=await api('puppets/buscar?fonte='+fo.value+'&q='+encodeURIComponent(t));st.textContent=r.resultados.length+' resultado(s). Clique em Importar para ver a licença e confirmar.';
  lista.replaceChildren(...r.resultados.map(x=>{const c=el('div',null,{style:'border:1px solid #ccc;border-radius:6px;padding:6px;font-size:12px'});if(x.mini)c.append(el('img',null,{src:x.mini,style:'width:100%;height:110px;object-fit:contain;background:#eee'}));c.append(el('div',x.titulo.slice(0,60)),el('div',(x.autor?x.autor+' · ':'')+x.licenca,{className:'s'}),botao('Importar',()=>baixar(x)));return c}))}catch(e){st.textContent='Falhou: '+e.message}};
 q.onkeydown=e=>{if(e.key==='Enter')ir()};caixa([el('h3','Buscar puppets livres'),el('div',null,{className:'lin'}),st,lista]);$('dlgTxt').children[1].append(q,fo,botao('Buscar',ir));q.focus()}
async function baixar(x){try{const i=await api('puppets/info?fonte='+x.fonte+'&id='+encodeURIComponent(x.id)),kb=i.tamanho?Math.round(i.tamanho/1024)+' KB':'tamanho não informado';
  if(!confirm(`Baixar este arquivo?\n\n${i.nome}\nAutor: ${i.autor||'não informado'}\nLicença: ${i.licenca}\nOrigem: ${i.fonte} (${new URL(i.arquivo).host})\nTamanho: ${kb}\n\nO crédito fica guardado no projeto.`))return;
  const r=await api('puppets/baixar',{method:'POST',body:JSON.stringify({fonte:x.fonte,id:x.id})}),cred={nome:r.nome,autor:r.autor,licenca:r.licenca,pagina:r.pagina,fonte:r.fonte};E.guardar();
  if(r.tipo==='image/svg+xml'){const b=atob(r.dados.split(',')[1]),txt=new TextDecoder().decode(Uint8Array.from(b,ch=>ch.charCodeAt(0)));await importar((r.nome||'Puppet').slice(0,40),'svg',txt,cred)}else await importar((r.nome||'Puppet').slice(0,40),'png',r.dados,cred)}catch(e){aviso('Não importei: '+e.message,6000)}}

/* ---------- biblioteca ---------- */
function biblioteca(){const B=N.BIBLIOTECA,M=N.minhaBiblioteca(),o=E.obj(),f=E.f,sec=(t,itens)=>{const d=el('div',null,{style:'margin:6px 0'});d.append(el('h4',t,{style:'margin:4px 0'}));const l=el('div',null,{className:'lin',style:'flex-wrap:wrap;gap:4px'});l.append(...itens);d.append(l);return d};
 const naSel=(fn,precisa)=>()=>{const x=E.obj();if(!x||x.tipo!=='boneco')return aviso('Selecione um personagem primeiro.');if(precisa&&!precisa(x))return aviso('Este personagem não tem as partes para isso.');E.guardar();try{const r=fn(x);E.painel();E.desenhar();aviso(x.nome+' '+(r||'ok'))}catch(e){aviso(e.message,5000)}};
 const chaves=v=>naSel(x=>{for(const k in v)N.chave(x,k,E.f,v[k]);return 'atualizado no quadro '+E.f});
 const mov=(ac,seg)=>naSel(x=>{const r=N.executar({acao:ac,alvo:x.id,nome:x.nome,inicio:E.f,duracao:Math.round(seg*E.fps())},E.cena(),{fps:E.fps(),largura:P().largura,altura:P().altura});return r.replace(x.nome+' ','')});
 const pers=[...Object.entries(B.personagens).map(([n,fn])=>botao(n,()=>{const x=fn();E.novo(x);if(N.ehQuadrupede(x)){x.base.y=P().altura-N.alturaPata-70;x.chao=x.base.y}else x.base.y=P().altura-N.alturaPerna-40;E.desenhar();$('dlg').close()})),
  ...Object.entries(M.personagens).map(([n,txt])=>botao('★ '+n,()=>{importar(n,'json',txt).then(()=>$('dlg').close()).catch(e=>aviso(e.message))}))];
 const poses=[...Object.entries(B.poses.quadrupede).map(([n,p])=>botao(n,naSel(x=>{const base=Object.fromEntries(x.partes.map(q=>[q.id,q.rot]));N.aplicarPose(x,E.f,{...base,...p});return 'pose '+n},N.ehQuadrupede))),
  ...Object.entries(M.poses).map(([n,p])=>botao('★ '+n,naSel(x=>{N.aplicarPose(x,E.f,p);return 'pose '+n})))];
 const creditos=(P().creditos||[]);
 caixa([el('h3','Biblioteca'),
  sec('Personagens',pers),sec('Poses (Lumi e quadrúpedes; ★ = suas)',poses),
  sec('Bocas (sincronia labial manual)',Object.entries(B.bocas).map(([n,v])=>botao(n,chaves(v)))),
  sec('Olhos',Object.entries(B.olhos).map(([n,v])=>botao(n,chaves(v)))),
  sec('Expressões',Object.entries(B.expressoes).map(([n,v])=>botao(n,chaves(v)))),
  sec('Movimentos a partir do quadro atual',[botao('Andar 3 s',mov('andar',3)),botao('Correr 2 s',mov('correr',2)),botao('Pular 1 s',mov('pular',1)),botao('Voar 3 s',mov('voar',3)),botao('Pousar 1,2 s',mov('pousar',1.2)),botao('Magia 2,5 s',mov('magia',2.5)),botao('Piscar',mov('piscar',4)),botao('Falar (áudio da cena)',async()=>{const x=E.obj();if(!x||!E.cena().audio)return aviso('Selecione um personagem e carregue um áudio na cena.');E.guardar();try{const v=await E.analisarAudio(E.cena().audio);N.executar({acao:'falar',alvo:x.id,nome:x.nome,inicio:0,duracao:E.cena().duracao},E.cena(),{fps:E.fps(),volumes:v});E.painel();E.desenhar();aviso(x.nome+' fala')}catch(e){aviso(e.message,5000)}})]),
  sec('Guardar na biblioteca (vale para todos os projetos)',[botao('Guardar personagem selecionado',()=>{const x=E.obj();if(!x||x.tipo!=='boneco')return aviso('Selecione um personagem.');try{N.guardarNaBiblioteca('personagens',x.nome,N.salvarPersonagem(x,P().recursos));aviso('Guardado: '+x.nome)}catch(e){aviso('Não coube na memória do navegador: '+e.message,6000)}}),
   botao('Guardar pose atual',()=>{const x=E.obj();if(!x||x.tipo!=='boneco')return aviso('Selecione um personagem.');const n=prompt('Nome da pose:','Pose '+(Object.keys(M.poses).length+1));if(n){N.guardarNaBiblioteca('poses',n,N.pose(x,E.f));aviso('Pose guardada')}}),
   botao('Exportar personagem (.json)',()=>{const x=E.obj();if(!x||x.tipo!=='boneco')return aviso('Selecione um personagem.');const a=el('a',null,{href:URL.createObjectURL(new Blob([N.salvarPersonagem(x,P().recursos)],{type:'application/json'})),download:x.nome.replace(/[^\w-]+/g,'_')+'.json'});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)})]),
  sec('Créditos de puppets importados',creditos.length?creditos.map(c=>el('div',`${c.nome} — ${c.autor||'autor não informado'} — ${c.licenca} — ${c.fonte} ${c.pagina||''}`,{className:'s'})):[el('span','Nenhum.',{className:'s'})])])}

/* ---------- câmera ---------- */
function camera(){const cn=E.cena(),cam=N.camera(cn),k=N.estado(cam,E.f),campo=(r,v,p)=>el('input',null,{type:'number',value:v,step:p||1,style:'width:80px','aria-label':r});
 const z=campo('Zoom',k.esc||1,.1),x=campo('X',k.x),y=campo('Y',k.y),rt=campo('Giro',k.rot),tr=campo('Tremor',k.tremor||0,.1),ver=el('input',null,{type:'checkbox',checked:!!window.__verCamera});
 ver.onchange=()=>{window.__verCamera=ver.checked;E.desenhar()};
 const linha=(...a)=>{const d=el('div',null,{className:'lin',style:'gap:6px;flex-wrap:wrap;align-items:center'});d.append(...a);return d};
 caixa([el('h3','Câmera — '+cn.nome),el('p','Valores no quadro '+E.f+'. "Gravar chave" anima a câmera; na prévia e no vídeo a cena é vista por ela.',{className:'s'}),
  linha(el('span','Zoom'),z,el('span','X'),x,el('span','Y'),y,el('span','Giro °'),rt,el('span','Tremor'),tr),
  linha(el('label',null,{}),ver,el('span','Ver pela câmera enquanto edito')),
  linha(botao('Gravar chave',()=>{E.guardar();for(const[p,i]of[['esc',z],['x',x],['y',y],['rot',rt],['tremor',tr]])N.chave(cam,p,E.f,+i.value||(p==='esc'?1:0));E.desenhar();aviso('Chave da câmera no quadro '+E.f)}),
   botao('Seguir o selecionado até o fim',()=>{const o=E.obj();if(!o)return aviso('Selecione quem a câmera segue.');E.guardar();N.gerar.camera(cam,E.f,Math.max(1,cn.duracao-E.f-1),{seguir:o.id,cena:{...cn,largura:P().largura,altura:P().altura}});E.desenhar();aviso('A câmera segue '+o.nome)}),
   botao('Apagar animação da câmera',()=>{E.guardar();delete cn.camera;E.desenhar();aviso('Câmera voltou ao normal')}))])}
/* ---- edição manual de qualquer parte (inclusive as geradas) ---- */
(()=>{const sec=$('secBoneco');if(!sec)return;const box=el('div',null,{className:'g',id:'edParte'});const campo=(rot,id,tit,passo)=>{box.append(el('span',rot),el('input',null,{id,type:'number',step:passo||1,title:tit}))};
 campo('Olhar ↔','o_olhar','-1 esquerda, 1 direita (pupila gerada)',.1);campo('Olhar ↕','o_olharY','-1 cima, 1 baixo',.1);campo('Junta X','eX','posição da junta em relação à parte mãe');campo('Junta Y','eY','');campo('Desenho X','eIX','move só o desenho em volta do ponto de giro');campo('Desenho Y','eIY','');campo('Escala %','eEsc','tamanho do desenho da parte',5);campo('Camada','eZ','maior = mais na frente');
 const lin=el('div',null,{className:'lin'}),bNome=el('button','Renomear parte'),bApaga=el('button','Apagar parte'),bMae=el('button','Trocar parte mãe');lin.append(bNome,bMae,bApaga);const ref=sec.querySelector('.lin');(ref||sec).after(box,lin);
 const at=()=>{const o=E.obj(),p=o&&N.parte(o,$('bParte').value);return o&&p?{o,p}:null},f=()=>+qAtual?.value||0;
 const encher=()=>{const x=at();if(!x)return;const{p}=x,d=p.desenho,e=N.estado(x.o,f());const v={o_olhar:e.olhar||0,o_olharY:e.olharY||0,eX:Math.round(p.x),eY:Math.round(p.y),eIX:Math.round(d.ix??0),eIY:Math.round(d.iy??0),eEsc:Math.round(100*(d.esc??1)),eZ:p.z??0};for(const k in v)if(document.activeElement!==$(k))$(k).value=v[k];for(const k of['eIX','eIY','eEsc'])$(k).disabled=d.tipo!=='imagem'};
 new MutationObserver(encher).observe($('bParte'),{childList:true,attributes:true});$('bParte').addEventListener('change',encher);setInterval(()=>{if(!sec.hidden)encher()},700);
 const mudar=fn=>()=>{const x=at();if(!x)return;E.guardar();fn(x);E.painel();E.desenhar();encher()};
 for(const k of['olhar','olharY'])$('o_'+k).onchange=mudar(({o})=>N.definir(o,k,f(),Math.max(-1,Math.min(1,+$('o_'+k).value||0)),true));
 $('eX').onchange=mudar(({p})=>{p.x=+$('eX').value||0});$('eY').onchange=mudar(({p})=>{p.y=+$('eY').value||0});
 $('eIX').onchange=mudar(({p})=>{p.desenho.ix=+$('eIX').value||0});$('eIY').onchange=mudar(({p})=>{p.desenho.iy=+$('eIY').value||0});
 $('eEsc').onchange=mudar(({p})=>{const d=p.desenho,s=Math.max(.1,Math.min(5,(+$('eEsc').value||100)/100)),r=s/(d.esc??1);d.ix*=r;d.iy*=r;d.iw*=r;d.ih*=r;d.esc=s});
 $('eZ').onchange=mudar(({p})=>{p.z=+$('eZ').value||0});
 bNome.onclick=mudar(({o,p})=>{const n=prompt('Novo nome da parte (letras, números e _; use perna, asa, chifre, boca, olho para os movimentos automáticos):',p.id);if(!n)return;const id=n.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\w]/g,'_').slice(0,24);if(!id||N.parte(o,id))return aviso('Nome inválido ou já usado.');const ant=p.id;p.id=id;for(const q of o.partes)if(q.pai===ant)q.pai=id;for(const k of Object.keys(o.trilhas))if(k==='p:'+ant){o.trilhas['p:'+id]=o.trilhas[k];delete o.trilhas[k]}$('bParte').value=id});
 bMae.onclick=mudar(({o,p})=>{const n=prompt('Nome da nova parte mãe (vazio = raiz). Partes: '+o.partes.map(q=>q.id).join(', '),p.pai||'');if(n===null)return;const m=n.trim()||'raiz';if(!N.parte(o,m)||m===p.id)return aviso('Parte mãe não encontrada.');let q=N.parte(o,m);while(q){if(q.id===p.id)return aviso('Isso criaria um ciclo.');q=q.pai&&N.parte(o,q.pai)}const M=N.locais(o,N.estado(o,f())),a=M[p.id],b=M[m];p.pai=m;const ca=Math.cos(-b.a),sa=Math.sin(-b.a),dx=a.x-b.x,dy=a.y-b.y;p.x=dx*ca-dy*sa;p.y=dx*sa+dy*ca});
 bApaga.onclick=mudar(({o,p})=>{if(p.id==='raiz')return aviso('A raiz não pode ser apagada.');if(!confirm('Apagar a parte '+p.id+'? As partes presas nela passam para a parte mãe. (Ctrl+Z desfaz)'))return;for(const q of o.partes)if(q.pai===p.id){q.pai=p.pai;q.x+=p.x;q.y+=p.y}o.partes.splice(o.partes.indexOf(p),1);delete o.trilhas['p:'+p.id]});
})();})();
