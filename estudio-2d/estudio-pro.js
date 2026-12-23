/* Estúdio 2D — camada "Pro" (motor, sem interface): curvas Bézier e molas, IK em cadeia (FABRIK) com alvo animável,
   deformação por malha, caminhos vetoriais (Bézier, pincéis, lápis suavizado), máscaras, brilho, cebola avançada,
   clipes reutilizáveis, faixas de áudio e comandos de pose por texto. Tudo opcional: sem estes campos o projeto roda como antes.
   Nada aqui acessa rede ou arquivos. Ângulos em graus. */
(function(g){'use strict';
const N=g.Estudio2D;if(!N)return;const D=Math.PI/180,cl=(v,a,b)=>Math.min(b,Math.max(a,v)),lerp=(a,b,t)=>a+(b-a)*t;

/* ---------- 1) curvas: cubic-bezier editável e predefinições (mola, quique, recuo) ---------- */
const bezier=(x1,y1,x2,y2)=>{const cx=3*x1,bx=3*(x2-x1)-cx,ax=1-cx-bx,cy=3*y1,by=3*(y2-y1)-cy,ay=1-cy-by,X=t=>((ax*t+bx)*t+cx)*t,Y=t=>((ay*t+by)*t+cy)*t,dX=t=>(3*ax*t+2*bx)*t+cx;
 return x=>{if(x<=0)return 0;if(x>=1)return 1;let t=x;for(let i=0;i<8;i++){const e=X(t)-x;if(Math.abs(e)<1e-6)return Y(t);const d=dX(t);if(Math.abs(d)<1e-6)break;t-=e/d}
  let lo=0,hi=1;t=x;for(let i=0;i<30;i++){const e=X(t);if(Math.abs(e-x)<1e-6)break;e<x?lo=t:hi=t;t=(lo+hi)/2}return Y(t)}};
N.bezierCurva=bezier;
const PRE={mola:t=>1-Math.cos(t*4.5*Math.PI)*Math.exp(-6*t),quique:t=>{const n=7.5625,d=2.75;if(t<1/d)return n*t*t;if(t<2/d)return n*(t-=1.5/d)*t+.75;if(t<2.5/d)return n*(t-=2.25/d)*t+.9375;return n*(t-=2.625/d)*t+.984375},
 recuo:t=>{const c=1.70158;return t*t*((c+1)*t-c)},passa:t=>{const c=1.70158;t-=1;return t*t*((c+1)*t+c)+1},seno:t=>-(Math.cos(Math.PI*t)-1)/2};
const cache=new Map(),base=N.ease;
N.ease=new Proxy(base,{get(t,k){if(k in t)return t[k];if(typeof k!=='string')return undefined;if(PRE[k])return PRE[k];if(k.startsWith('bz:')){let f=cache.get(k);if(!f){const v=k.slice(3).split(',').map(Number);if(v.length!==4||v.some(x=>!isFinite(x)))return undefined;f=bezier(cl(v[0],0,1),v[1],cl(v[2],0,1),v[3]);cache.set(k,f)}return f}return undefined},has(t,k){return k in t||!!PRE[k]||(typeof k==='string'&&k.startsWith('bz:'))}});
N.CURVAS=['linear','suave','entrada','saida','degrau','mola','quique','recuo','passa','seno'];
N.curvaBz=(x1,y1,x2,y2)=>'bz:'+[x1,y1,x2,y2].map(v=>Math.round(v*1000)/1000).join(',');
/** Aplica a curva (nome) a todas as chaves de saída de uma trilha entre os quadros [a,b]. */
N.curvaNasChaves=(o,prop,e,a=-Infinity,b=Infinity)=>{let n=0;for(const k of o.trilhas[prop]||[])if(k.f>=a&&k.f<=b){k.e=e;n++}return n};

/* ---------- 2) IK em cadeia (FABRIK): o.iks=[{nome,cadeia:[ids da raiz à ponta],mistura:0..1,ativo}] ---------- */
Object.assign(N.PROPS,{brilho:0});
N.novoIK=(o,nome,cadeia,alvo)=>{const ik={nome,cadeia:[...cadeia],mistura:1,ativo:true};(o.iks=o.iks||[]).push(ik);if(alvo){o.base['ikx:'+nome]=alvo.x;o.base['iky:'+nome]=alvo.y}return ik};
N.resolverCadeia=(pts,alvo,iter=16)=>{const n=pts.length,P=pts.map(p=>({x:p.x,y:p.y})),L=[];let tot=0;for(let i=0;i<n-1;i++){const l=Math.hypot(P[i+1].x-P[i].x,P[i+1].y-P[i].y)||1e-6;L.push(l);tot+=l}
 const r=P[0],d=Math.hypot(alvo.x-r.x,alvo.y-r.y);if(d>=tot){const ux=(alvo.x-r.x)/(d||1),uy=(alvo.y-r.y)/(d||1);let a=0;for(let i=1;i<n;i++){a+=L[i-1];P[i]={x:r.x+ux*a,y:r.y+uy*a}}return P}
 for(let k=0;k<iter;k++){P[n-1]={x:alvo.x,y:alvo.y};for(let i=n-2;i>=0;i--){const dx=P[i].x-P[i+1].x,dy=P[i].y-P[i+1].y,l=Math.hypot(dx,dy)||1e-6;P[i]={x:P[i+1].x+dx/l*L[i],y:P[i+1].y+dy/l*L[i]}}
  P[0]={x:r.x,y:r.y};for(let i=1;i<n;i++){const dx=P[i].x-P[i-1].x,dy=P[i].y-P[i-1].y,l=Math.hypot(dx,dy)||1e-6;P[i]={x:P[i-1].x+dx/l*L[i-1],y:P[i-1].y+dy/l*L[i-1]}}
  if(Math.hypot(P[n-1].x-alvo.x,P[n-1].y-alvo.y)<.01)break}return P};
const angD=a=>((a+540)%360)-180;
/** Resolve o IK e devolve {id: rotação local} para a cadeia (no espaço do objeto). */
N.aplicarIK=(o,e,ik)=>{const ids=ik.cadeia.map(id=>N.parte(o,id)).filter(Boolean);if(ids.length<2&&!(ids.length===1))return null;const M=N.locais(o,e),ps=ids;
 const pts=ps.map(p=>({x:M[p.id].x,y:M[p.id].y}));const u=M[ps[ps.length-1].id];pts.push({x:u.fx,y:u.fy});
 const alvo={x:e['ikx:'+ik.nome]??o.base['ikx:'+ik.nome]??pts[pts.length-1].x,y:e['iky:'+ik.nome]??o.base['iky:'+ik.nome]??pts[pts.length-1].y};
 const S=N.resolverCadeia(pts,alvo),out={};let pa=ps[0].pai&&M[ps[0].pai]?M[ps[0].pai].a:0;
 for(let i=0;i<ps.length;i++){const p=ps[i],dir=Math.atan2(S[i+1].y-S[i].y,S[i+1].x-S[i].x),fi=i<ps.length-1?Math.atan2(ps[i+1].y,ps[i+1].x):0,a=dir-fi;let r=angD((a-pa)/D);const atual=e.partes[p.id]??p.rot,m=cl(ik.mistura??1,0,1);r=angD(atual+angD(r-atual)*m);out[p.id]=r;pa+=r*D}
 return out};
const est1=N.estado;
N.estado=(o,f)=>{const e=est1(o,f);e.t=f;Object.defineProperty(e,'__o',{value:o,configurable:true});if(o.iks&&o.iks.length&&o.tipo==='boneco'){for(const ik of o.iks){if(ik.ativo===false)continue;e['ikx:'+ik.nome]=N.v(o,'ikx:'+ik.nome,f);e['iky:'+ik.nome]=N.v(o,'iky:'+ik.nome,f);
  try{const r=N.aplicarIK(o,e,ik);if(r)Object.assign(e.partes,r)}catch(x){}}}return e};
/** Grava o alvo do IK como chaves (px do espaço do objeto) */
N.alvoIK=(o,nome,f,x,y,e)=>{N.chave(o,'ikx:'+nome,f,x,e);N.chave(o,'iky:'+nome,f,y,e)};

/* ---------- 3) deformação por malha (imagens de partes): flexão, onda e vértices livres ---------- */
N.PARTE_PROP.pm=['malhaB',0];N.PARTE_PROP.pw=['malhaW',0];
const defParte0=N.defParte;N.defParte=prop=>{const m=/^(pm|pw):(.+)$/.exec(prop);return m?{k:m[1],id:m[2],campo:N.PARTE_PROP[m[1]][0],pad:0}:defParte0(prop)};
N.novaMalha=(nx=6,ny=6)=>({nx:cl(Math.round(nx),1,24),ny:cl(Math.round(ny),1,24),d:{},vel:2});
/** posição deformada do vértice (i,j) em coordenadas da imagem: u,v ∈ [0,1] */
N.vertice=(m,i,j,iw,ih,flex,onda,t)=>{const u=i/m.nx,v=j/m.ny;let x=u*iw,y=v*ih;const d=m.d&&m.d[i+','+j];if(d){x+=d[0];y+=d[1]}
 if(flex){const a=flex*D*u*u,cx=x,cy=y-ih/2,R=iw*.55;const ang=a;x=cx*Math.cos(ang)-cy*Math.sin(ang);y=cx*Math.sin(ang)+cy*Math.cos(ang)+ih/2;void R}
 if(onda)y+=onda*Math.sin(u*Math.PI*2-t*.25*(m.vel||2))*Math.sin(u*Math.PI*.999);return[x,y]};
const tri=(c,img,s0,s1,s2,d0,d1,d2)=>{const [x0,y0]=s0,[x1,y1]=s1,[x2,y2]=s2,det=(x1-x0)*(y2-y0)-(x2-x0)*(y1-y0);if(Math.abs(det)<1e-9)return;
 const a=((d1[0]-d0[0])*(y2-y0)-(d2[0]-d0[0])*(y1-y0))/det,cc=((d2[0]-d0[0])*(x1-x0)-(d1[0]-d0[0])*(x2-x0))/det,b=((d1[1]-d0[1])*(y2-y0)-(d2[1]-d0[1])*(y1-y0))/det,dd=((d2[1]-d0[1])*(x1-x0)-(d1[1]-d0[1])*(x2-x0))/det;
 c.save();const ex=.6,cx=(d0[0]+d1[0]+d2[0])/3,cy=(d0[1]+d1[1]+d2[1])/3,gr=p=>{const l=Math.hypot(p[0]-cx,p[1]-cy)||1;return[p[0]+(p[0]-cx)/l*ex,p[1]+(p[1]-cy)/l*ex]};
 c.beginPath();const A=gr(d0),B=gr(d1),C=gr(d2);c.moveTo(A[0],A[1]);c.lineTo(B[0],B[1]);c.lineTo(C[0],C[1]);c.closePath();c.clip();
 c.transform(a,b,cc,dd,d0[0]-a*x0-cc*y0,d0[1]-b*x0-dd*y0);c.drawImage(img,0,0);c.restore()};
/** Desenha a imagem com malha. Devolve false se não houver malha (desenho normal). */
N.desenharMalha=(c,img,m,ix,iy,iw,ih,flex,onda,t,sk)=>{if(!m||!img)return false;const sx=img.naturalWidth/iw,sy=img.naturalHeight/ih,V=[];
 for(let j=0;j<=m.ny;j++)for(let i=0;i<=m.nx;i++){const v=N.vertice(m,i,j,iw,ih,flex,onda,t);V.push(sk?sk(v,j*(m.nx+1)+i):v)}const id=(i,j)=>j*(m.nx+1)+i;c.save();c.translate(ix,iy);
 for(let j=0;j<m.ny;j++)for(let i=0;i<m.nx;i++){const S=(a,b)=>[a/m.nx*img.naturalWidth,b/m.ny*img.naturalHeight];void sx;void sy;
  tri(c,img,S(i,j),S(i+1,j),S(i,j+1),V[id(i,j)],V[id(i+1,j)],V[id(i,j+1)]);tri(c,img,S(i+1,j),S(i+1,j+1),S(i,j+1),V[id(i+1,j)],V[id(i+1,j+1)],V[id(i,j+1)])}c.restore();return true};
/* ---------- 3b) pele: pesos de esqueleto (linear blend skinning) sobre a malha ----------
   malha.pesos = {ossos:[idParte,...] (o 1º é a própria parte), w:[[w0,w1,...] por vértice, soma 1]}.
   O vértice acompanha os ossos que o influenciam: perto da articulação, a imagem dobra suave em vez de "quebrar". */
const mat=(M)=>{const c=Math.cos(M.a)*M.s,s=Math.sin(M.a)*M.s;return[c,s,-s,c,M.x,M.y]};
const mul=(A,B)=>[A[0]*B[0]+A[2]*B[1],A[1]*B[0]+A[3]*B[1],A[0]*B[2]+A[2]*B[3],A[1]*B[2]+A[3]*B[3],A[0]*B[4]+A[2]*B[5]+A[4],A[1]*B[4]+A[3]*B[5]+A[5]];
const inv=A=>{const d=A[0]*A[3]-A[1]*A[2]||1e-9,a=A[3]/d,b=-A[1]/d,c=-A[2]/d,dd=A[0]/d;return[a,b,c,dd,-(a*A[4]+c*A[5]),-(b*A[4]+dd*A[5])]};
const REPOUSO={partes:{}};
/** vértice (i,j) em coordenadas da parte (antes de flexão/onda) */
const vRepouso=(m,i,j,iw,ih,ix,iy)=>{const v=N.vertice(m,i,j,iw,ih,0,0,0);return[ix+v[0],iy+v[1]]};
/** Calcula pesos automáticos pela distância a cada osso (segmento articulação→ponta). dureza maior = transição mais curta. */
N.pesosAuto=(o,p,opc={})=>{const d=p.desenho,m=d&&d.malha;if(!m)throw Error('A parte não tem malha.');const dureza=Math.max(1,opc.dureza??3),proprio=opc.proprio??4,ix=d.ix??0,iy=d.iy??-(d.w/2),iw=d.iw??p.comp,ih=d.ih??d.w;
 let ossos=opc.ossos&&opc.ossos.length?opc.ossos.slice():[p.id,p.pai,...o.partes.filter(q=>q.pai===p.id).map(q=>q.id)].filter(Boolean);ossos=[p.id,...ossos.filter(x=>x!==p.id&&N.parte(o,x))];
 const Mb=N.locais(o,REPOUSO),mp=mat(Mb[p.id]),W=[];
 for(let j=0;j<=m.ny;j++)for(let i=0;i<=m.nx;i++){const[lx,ly]=vRepouso(m,i,j,iw,ih,ix,iy),X=mp[0]*lx+mp[2]*ly+mp[4],Y=mp[1]*lx+mp[3]*ly+mp[5],ws=ossos.map((id,n)=>{const b=Mb[id],vx=b.fx-b.x,vy=b.fy-b.y,l=vx*vx+vy*vy,t=l?Math.max(0,Math.min(1,((X-b.x)*vx+(Y-b.y)*vy)/l)):0,dist=Math.hypot(X-b.x-t*vx,Y-b.y-t*vy);return(n===0?proprio:1)/Math.pow(dist+4,dureza)});
  const sm=ws.reduce((a,b)=>a+b,0)||1;W.push(ws.map(x=>Math.round(x/sm*1000)/1000))}
 m.pesos={ossos,w:W,dureza};return m.pesos};
/** pinta o peso do osso idx no vértice: move o peso para 'alvo' (0..1) com força f e reequilibra os outros (soma continua 1) */
N.pintarPeso=(m,idx,i,j,alvo,f=1)=>{const P=m.pesos;if(!P)return;const k=j*(m.nx+1)+i,w=P.w[k];if(!w||idx<0||idx>=w.length)return;const novo=Math.max(0,Math.min(1,w[idx]+(alvo-w[idx])*f)),resto=1-novo,outros=w.reduce((a,x,n)=>n===idx?a:a+x,0);
 for(let n=0;n<w.length;n++){if(n===idx)w[n]=Math.round(novo*1000)/1000;else w[n]=Math.round((outros>1e-6?w[n]/outros*resto:(n===(idx===0?1:0)?resto:0))*1000)/1000}return w};
N.removerPesos=m=>{if(m)delete m.pesos};
/** função de pele para desenharMalha: (vértice em coords da imagem, índice) → vértice deformado; null se a malha não tem pesos */
N.pele=(p,m,e,ix,iy)=>{const P=m&&m.pesos,o=e&&e.__o;if(!P||!o||P.ossos[0]!==p.id)return null;
 const Mn=e.__Mn||(Object.defineProperty(e,'__Mn',{value:N.locais(o,e),configurable:true}),e.__Mn),Mb=e.__Mb||(Object.defineProperty(e,'__Mb',{value:N.locais(o,REPOUSO),configurable:true}),e.__Mb);
 if(!Mn[p.id]||!Mb[p.id])return null;const inP=inv(mat(Mn[p.id])),Bp=mat(Mb[p.id]),T=P.ossos.map(id=>Mn[id]&&Mb[id]?mul(inP,mul(mat(Mn[id]),mul(inv(mat(Mb[id])),Bp))):null);
 return(v,k)=>{const w=P.w[k];if(!w)return v;const x=ix+v[0],y=iy+v[1];let X=0,Y=0,S=0;for(let n=0;n<w.length;n++){const t=T[n];if(!t||!w[n])continue;X+=w[n]*(t[0]*x+t[2]*y+t[4]);Y+=w[n]*(t[1]*x+t[3]*y+t[5]);S+=w[n]}return S?[X/S-ix,Y/S-iy]:v}};
/* vetor original preservado por peça (desenho.vetor = recurso SVG). N.vetor=true desenha o SVG (nítido em qualquer zoom); false usa o PNG (rápido). */
N.vetor=false;
N.recDe=d=>{if(N.vetor&&d&&d.vetor){try{if(window.__estudio.P.recursos[d.vetor])return d.vetor}catch(e){}}return d.rec};
/** SVG só passa se for 100% desenho: sem script, sem eventos, sem recursos externos (só #ids internos e imagens data: png/jpeg/gif/webp) */
N.svgSeguro=t=>{if(typeof t!=='string'||t.length>3e6||!/^\s*<svg[\s>]/i.test(t))return false;if(/<\s*(script|foreignObject|iframe|embed|object|audio|video|link|meta|animate|set)\b|<!(ENTITY|DOCTYPE)|@import|javascript:|\bon[a-z]+\s*=/i.test(t))return false;
 for(const m of t.matchAll(/(?:xlink:)?href\s*=\s*("([^"]*)"|'([^']*)')/gi)){const v=m[2]??m[3];if(!(v[0]==='#'||/^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+\/=]+$/.test(v)))return false}
 for(const m of t.matchAll(/url\(\s*(['"]?)([^)'"]*)\1\s*\)/gi))if(m[2][0]!=='#')return false;return true};
const dp0=N.desenharParte;
N.desenharParte=(c,p,d,e)=>{if(dp0&&dp0(c,p,d,e))return true;if(d&&d.tipo==='imagem'&&d.malha&&N.imagemDe){const img=N.imagemDe(N.recDe(d));if(!img)return false;const fl=e.pm&&e.pm[p.id]||0,on=e.pw&&e.pw[p.id]||0;
  const ix=d.ix??0,iy=d.iy??-(d.w/2);return N.desenharMalha(c,img,d.malha,ix,iy,d.iw??p.comp,d.ih??d.w,fl,on,e.t||0,N.pele(p,d.malha,e,ix,iy))}return false};

/* ---------- 4) caminhos vetoriais: nós Bézier {x,y,ax,ay,bx,by} (alças relativas), preenchimento, borda, pincéis ---------- */
N.novoCaminho=(nos,extra)=>Object.assign({nos:nos||[],fechado:false,cor:'#7a5cd6',borda:'#222',esp:3,pincel:'liso',grad:null},extra||{});
N.caminhoPath=cm=>{const p=new Path2D(),n=cm.nos;if(!n.length)return p;p.moveTo(n[0].x,n[0].y);const seg=(a,b)=>p.bezierCurveTo(a.x+(a.bx||0),a.y+(a.by||0),b.x+(b.ax||0),b.y+(b.ay||0),b.x,b.y);for(let i=1;i<n.length;i++)seg(n[i-1],n[i]);if(cm.fechado&&n.length>1){seg(n[n.length-1],n[0]);p.closePath()}return p};
N.amostrarCaminho=(cm,passos=12)=>{const n=cm.nos,out=[],m=cm.fechado?n.length:n.length-1;for(let i=0;i<m;i++){const a=n[i],b=n[(i+1)%n.length];for(let k=0;k<(i===m-1?passos+1:passos);k++){const t=k/passos,u=1-t,x1=a.x+(a.bx||0),y1=a.y+(a.by||0),x2=b.x+(b.ax||0),y2=b.y+(b.ay||0);out.push([u*u*u*a.x+3*u*u*t*x1+3*u*t*t*x2+t*t*t*b.x,u*u*u*a.y+3*u*u*t*y1+3*u*t*t*y2+t*t*t*b.y])}}return out};
N.caixaCaminho=cm=>{const p=N.amostrarCaminho(cm,8);if(!p.length)return[-10,-10,20,20];const xs=p.map(q=>q[0]),ys=p.map(q=>q[1]),m=(cm.esp||0)/2+2;return[Math.min(...xs)-m,Math.min(...ys)-m,Math.max(...xs)-Math.min(...xs)+2*m,Math.max(...ys)-Math.min(...ys)+2*m]};
N.desenharCaminho=(c,o,e)=>{const cm=o.caminho;if(!cm||!cm.nos.length)return;const path=N.caminhoPath(cm);
 if(cm.cor&&cm.cor!=='none'){if(cm.grad){const b=N.caixaCaminho(cm),gr=c.createLinearGradient(b[0],b[1],b[0]+b[2]*(cm.grad.dx??1),b[1]+b[3]*(cm.grad.dy??0));gr.addColorStop(0,cm.cor);gr.addColorStop(1,cm.grad.cor2||'#fff');c.fillStyle=gr}else c.fillStyle=cm.cor;c.fill(path)}
 if(cm.borda&&cm.borda!=='none'&&cm.esp>0){c.strokeStyle=cm.borda;c.lineCap=c.lineJoin='round';const pc=cm.pincel||'liso';
  if(pc==='liso'){c.lineWidth=cm.esp;c.stroke(path)}
  else{const pts=N.amostrarCaminho(cm,10),n=pts.length;for(let i=1;i<n;i++){const t=i/(n-1),w=pc==='cone'?cm.esp*Math.sin(Math.PI*t)+.4:pc==='tinta'?cm.esp*(.55+.45*Math.sin(i*.9))+.3:cm.esp;c.lineWidth=Math.max(.3,w);c.beginPath();c.moveTo(pts[i-1][0],pts[i-1][1]);c.lineTo(pts[i][0],pts[i][1]);c.stroke()}
   if(pc==='spray'){c.fillStyle=cm.borda;let s=7;const r=()=>(s=(s*16807)%2147483647)/2147483647;for(const q of pts)for(let k=0;k<5;k++)c.fillRect(q[0]+(r()-.5)*cm.esp*2.2,q[1]+(r()-.5)*cm.esp*2.2,1.3,1.3)}}}};
/** Lápis: simplifica uma polilinha (Ramer–Douglas–Peucker) e ajusta Béziers suaves (Catmull-Rom → Bézier). */
N.suavizarPontos=(pts,tol=2.5,fechar=false)=>{const rdp=(a,t)=>{if(a.length<3)return a;const A=a[0],B=a[a.length-1],dx=B[0]-A[0],dy=B[1]-A[1],L=Math.hypot(dx,dy)||1e-9;let m=0,k=0;for(let i=1;i<a.length-1;i++){const d=Math.abs(dy*a[i][0]-dx*a[i][1]+B[0]*A[1]-B[1]*A[0])/L;if(d>m){m=d;k=i}}
  return m>t?[...rdp(a.slice(0,k+1),t).slice(0,-1),...rdp(a.slice(k),t)]:[A,B]};const s=rdp(pts,tol),nos=s.map((p,i)=>{const a=s[Math.max(0,i-1)],b=s[Math.min(s.length-1,i+1)],tx=(b[0]-a[0])/6,ty=(b[1]-a[1])/6;return{x:p[0],y:p[1],ax:-tx,ay:-ty,bx:tx,by:ty}});if(nos.length){nos[0].ax=nos[0].ay=0;nos[nos.length-1].bx=nos[nos.length-1].by=0}
 return N.novoCaminho(nos,{fechado:fechar})};
N.acharNo=(cm,x,y,r=10)=>{let m=null,d=r;cm.nos.forEach((n,i)=>{for(const[k,px,py]of[['no',n.x,n.y],['a',n.x+(n.ax||0),n.y+(n.ay||0)],['b',n.x+(n.bx||0),n.y+(n.by||0)]]){const dd=Math.hypot(px-x,py-y);if(dd<d&&(k==='no'||((n.ax||n.ay||n.bx||n.by)&&true))){d=dd;m={i,k}}}});return m};
/** Insere um nó no ponto mais próximo da curva (divide o segmento). */
N.inserirNo=(cm,x,y)=>{const n=cm.nos,m=cm.fechado?n.length:n.length-1;let best=null,bd=1e9;for(let i=0;i<m;i++){const a=n[i],b=n[(i+1)%n.length];for(let k=0;k<=20;k++){const t=k/20,u=1-t,x1=a.x+(a.bx||0),y1=a.y+(a.by||0),x2=b.x+(b.ax||0),y2=b.y+(b.ay||0),px=u*u*u*a.x+3*u*u*t*x1+3*u*t*t*x2+t*t*t*b.x,py=u*u*u*a.y+3*u*u*t*y1+3*u*t*t*y2+t*t*t*b.y,d=Math.hypot(px-x,py-y);if(d<bd){bd=d;best={i,t}}}}
 if(!best)return null;const a=n[best.i],b=n[(best.i+1)%n.length],t=best.t,L=(p,q,k)=>p+(q-p)*k,x1=a.x+(a.bx||0),y1=a.y+(a.by||0),x2=b.x+(b.ax||0),y2=b.y+(b.ay||0),ab=[L(a.x,x1,t),L(a.y,y1,t)],bc=[L(x1,x2,t),L(y1,y2,t)],cd=[L(x2,b.x,t),L(y2,b.y,t)],abc=[L(ab[0],bc[0],t),L(ab[1],bc[1],t)],bcd=[L(bc[0],cd[0],t),L(bc[1],cd[1],t)],p=[L(abc[0],bcd[0],t),L(abc[1],bcd[1],t)];
 const nn={x:p[0],y:p[1],ax:abc[0]-p[0],ay:abc[1]-p[1],bx:bcd[0]-p[0],by:bcd[1]-p[1]};a.bx=ab[0]-a.x;a.by=ab[1]-a.y;b.ax=cd[0]-b.x;b.ay=cd[1]-b.y;n.splice(best.i+1,0,nn);return best.i+1};
N.suavizarNo=(n,k=.3,vizA,vizB)=>{const a=vizA||{x:n.x,y:n.y},b=vizB||{x:n.x,y:n.y},tx=(b.x-a.x)*k,ty=(b.y-a.y)*k;n.ax=-tx;n.ay=-ty;n.bx=tx;n.by=ty};

/* ---------- 5) máscaras, brilho e sombra projetada (por objeto) ---------- */
const ant0=N.antesObjeto;
N.antesObjeto=(c,o,cn,q)=>{let pr=ant0?ant0(c,o,cn,q):0;if(pr===2)return 2;
 if(o.ehMascara&&!(N.mostrarMascaras)&&!(g.__estudio&&!g.__estudio.tocando&&c.canvas===g.document.getElementById('palco')))return pr===1?(c.restore(),2):2;
 const m=o.mascaraV&&cn.objetos.find(x=>x.id===o.mascaraV),br=N.v(o,'brilho',q),sb=o.sombraProj;
 if(!m&&!(br>0)&&!sb)return pr;if(pr!==1){c.save();pr=1}
 if(br>0){c.shadowColor=(o.brilhoCor||'#9ff');c.shadowBlur=br*40;}
 if(sb){c.shadowColor=sb.cor||'#0006';c.shadowBlur=sb.desfoque??8;c.shadowOffsetX=sb.dx??6;c.shadowOffsetY=sb.dy??8}
 if(m){const em=N.estado(m,q),pp=new Path2D();
  if(m.tipo==='forma'){const sf=m.forma;if(sf.tipo==='elipse')pp.ellipse(0,0,sf.w/2,sf.h/2,0,0,7);else pp.rect(-sf.w/2,-sf.h/2,sf.w,sf.h)}else if(m.tipo==='caminho')pp.addPath(N.caminhoPath(m.caminho));else if(m.tipo==='imagem')pp.rect(-m.img.w/2,-m.img.h/2,m.img.w,m.img.h);
  const T=new DOMMatrix().translate(em.x,em.y).rotate(em.rot).scale(em.esc*(em.esp<0?-1:1),em.esc),p=new Path2D();p.addPath(pp,T);
  if(o.mascaraInv){const big=new Path2D();big.rect(-6000,-6000,12000,12000);big.addPath(p);c.clip(big,'evenodd')}else c.clip(p)}
 return 1};
/** Gerenciador: usa o objeto `idMascara` para recortar `o`. */
N.definirMascara=(o,idMascara,inv)=>{o.mascaraV=idMascara||null;o.mascaraInv=!!inv};

/* ---------- 6) cebola avançada (fantasmas com cor, passo e queda de opacidade) ---------- */
N.cebola={ativo:false,antes:3,depois:3,passo:1,alfa:.28,tinta:true,corA:'#ff5a3c',corD:'#3c8cff'};
N.cebolaPro=(c,cn,q,desenharObjeto,W,H)=>{const C=N.cebola;if(!C.ativo)return false;const off=N._cebCv||(N._cebCv=g.document.createElement('canvas'));if(off.width!==W||off.height!==H){off.width=W;off.height=H}const oc=off.getContext('2d');
 const lista=[];for(let k=1;k<=C.antes;k++)lista.push([-k*C.passo,C.corA,k/C.antes]);for(let k=1;k<=C.depois;k++)lista.push([k*C.passo,C.corD,k/C.depois]);
 for(const[d,cor,t]of lista){const fq=q+d;if(fq<0||fq>=cn.duracao)continue;oc.setTransform(1,0,0,1,0,0);oc.globalCompositeOperation='source-over';oc.clearRect(0,0,W,H);oc.save();if(N.aplicarCamera&&0)N.aplicarCamera(oc,cn,fq,W,H);
  for(const o of cn.objetos){if(o.ehMascara||o.tipo==='camera'||o.tipo==='magia')continue;desenharObjeto(oc,o,N.estado(o,fq))}oc.restore();
  if(C.tinta){oc.globalCompositeOperation='source-atop';oc.fillStyle=cor;oc.globalAlpha=.55;oc.fillRect(0,0,W,H);oc.globalAlpha=1;oc.globalCompositeOperation='source-over'}
  c.save();c.globalAlpha=C.alfa*(1.15-t*.85);c.drawImage(off,0,0);c.restore()}return true};

/* ---------- 7) clipes reutilizáveis: copia as trilhas de um objeto e cola em outro (por id de parte) ---------- */
N.criarClipe=(o,nome,de,ate)=>{const tr={};for(const k in o.trilhas){const t=o.trilhas[k].filter(x=>x.f>=de&&x.f<=ate).map(x=>({f:x.f-de,v:x.v,e:x.e}));if(t.length)tr[k]=t}
 return{id:N.uid(),nome,duracao:ate-de+1,tipo:o.tipo,trilhas:tr,fonte:o.nome}};
N.aplicarClipe=(o,clipe,f0,{loop=1,escala=1}={})=>{let n=0,pulos=0;const ids=new Set((o.partes||[]).map(p=>p.id));for(const k in clipe.trilhas){const m=/^(?:p|px|py|ps|pa|pm|pw|ikx|iky)?:?(.+)$/.exec(k),id=k.includes(':')?k.slice(k.indexOf(':')+1):null;
   if(id&&/^(p|px|py|ps|pa|pm|pw):/.test(k)&&!ids.has(id)){pulos++;continue}void m;
   for(let r=0;r<loop;r++)for(const x of clipe.trilhas[k]){N.chave(o,k,f0+Math.round((x.f+r*clipe.duracao)*escala),x.v,x.e);n++}}return{chaves:n,pulados:pulos}};
/** Espelha um clipe (esquerda↔direita: _e↔_d, rotações invertidas) */
N.espelharClipe=cl2=>{const sw=s=>s.replace(/_e(\b|$)/,'_#').replace(/_d(\b|$)/,'_e$1').replace('_#','_d'),r={...cl2,trilhas:{}};for(const k in cl2.trilhas){const nk=k.includes(':')?k.slice(0,k.indexOf(':')+1)+sw(k.slice(k.indexOf(':')+1)):k;r.trilhas[nk]=cl2.trilhas[k].map(x=>({...x,v:/^p:/.test(k)?-x.v:/^px:/.test(k)||k==='x'?-x.v:x.v}))}return r};

/* ---------- 8) faixas de áudio (multifaixa) por cena ---------- */
N.novaFaixa=(cn,nome,rec,ini=0)=>{const fx={id:N.uid(),nome,rec,ini,vol:1,mudo:false};(cn.faixas=cn.faixas||[]).push(fx);return fx};
N.faixasAtivas=cn=>(cn.faixas||[]).filter(f=>!f.mudo&&f.vol>0);
/** Vogais por volume: converte volumes (0..1 por quadro) em abertura de boca com histerese e suavização. */
N.bocaDeVolumes=(vol,{limiar=.08,suave=.5,max=1}={})=>{let a=0;return vol.map(v=>{const alvo=v<limiar?0:Math.min(max,.25+v*1.1);a=a+(alvo-a)*suave;return Math.round(a*100)/100})};
N.chavesBoca=(o,vol,f0,opc)=>{const b=N.bocaDeVolumes(vol,opc);let ult=-9,n=0;b.forEach((v,i)=>{if(Math.abs(v-ult)>=.07||(i===b.length-1)){N.chave(o,'boca',f0+i,v,'linear');ult=v;n++}});return n};

/* ---------- 9) IA por texto → poses e movimentos (regras fixas, tudo vira chaves editáveis) ---------- */
const POSES={
 bracosCima:{pessoa:{braco_e:-70,braco_d:-70,antebraco_e:0,antebraco_d:0}},
 bracoDireitoCima:{pessoa:{braco_d:-100,antebraco_d:-10}},bracoEsquerdoCima:{pessoa:{braco_e:-100,antebraco_e:-10}},
 bracosAbertos:{pessoa:{braco_e:-25,braco_d:-25,antebraco_e:-5,antebraco_d:5}},
 agachar:{pessoa:{coxa_e:-70,coxa_d:-70,canela_e:110,canela_d:110,tronco:12}},
 pensar:{pessoa:{braco_d:-125,antebraco_d:-115,cabeca:-8}},chutar:{pessoa:{coxa_d:-85,canela_d:-5,tronco:-8}},socar:{pessoa:{braco_d:-95,antebraco_d:-5,tronco:-6}},
 olharCima:{pessoa:{cabeca:-22},qualquer:{cabeca:-18,pescoco:-18}},olharBaixo:{pessoa:{cabeca:20},qualquer:{cabeca:18,pescoco:18}},
 empinar:{qualquer:{corpo:-28,pescoco:-8,cabeca:10}},abaixarCabeca:{qualquer:{pescoco:32,cabeca:16}},
 repouso:{pessoa:{},qualquer:{}}};
const KEYS=[[/(levant|erg).*(dois|ambos).*bracos|bracos? (para|pra) cima|bracos levantados/,'bracosCima'],[/(levant|erg|acen).*braco.*direit/,'bracoDireitoCima'],[/(levant|erg).*braco.*esquerd/,'bracoEsquerdoCima'],[/abr.*bracos|bracos abertos/,'bracosAbertos'],
 [/(abaix|baix).*cabeca/,'abaixarCabeca'],[/agach|abaix|sentar/,'agachar'],[/pens(a|ar|ativ)/,'pensar'],[/chut/,'chutar'],[/soc[ao]|golpe/,'socar'],[/olh.*(cima|ceu)/,'olharCima'],[/olh.*(baixo|chao)/,'olharBaixo'],[/empin/,'empinar'],[/repouso|neutr|parad|volt/,'repouso']];
const tipoRig=o=>N.parte(o,'braco_d')||N.parte(o,'coxa_e')?'pessoa':'qualquer';
/** Converte uma frase em passos [{pose, expressao, dur(s)}] */
N.entenderPoses=texto=>{const t=String(texto||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');const passos=[];
 for(const parte of t.split(/\s*(?:,|;|\.|\bdepois\b|\be depois\b|\bem seguida\b|\bentao\b|\bpor fim\b)\s*/).filter(Boolean)){let pose=null;for(const[re,k]of KEYS)if(re.test(parte)){pose=k;break}
  let ex=null;for(const k of Object.keys(N.EXPRESSOES))if(new RegExp('\\b'+k+'\\b').test(parte))ex=k;if(/alegr|sorri/.test(parte))ex='feliz';if(/raiva|zang/.test(parte))ex='brava';
  const mm=/(\d+(?:[.,]\d+)?)\s*(?:s\b|seg)/.exec(parte);if(pose||ex)passos.push({pose,expressao:ex,dur:mm?+mm[1].replace(',','.'):1})}
 return passos};
N.POSES_NOMES=Object.keys(POSES);
/** Valida passos vindos de uma IA (nunca confia no formato): só poses/expressões conhecidas, duração limitada. */
N.validarPassos=j=>{if(!Array.isArray(j))j=j&&(j.passos||j.steps||Object.values(j).find(Array.isArray))||[];return j.slice(0,24).map(x=>{if(!x||typeof x!=='object')return null;const pose=POSES[x.pose]?x.pose:null,ex=N.EXPRESSOES[x.expressao]?x.expressao:null,dur=Math.min(10,Math.max(.3,+x.dur||1));return pose||ex?{pose,expressao:ex,dur}:null}).filter(Boolean)};
/** Aplica os passos como chaves: cada pose vira chaves de rotação nas partes (relativas ao repouso) com curva suave. */
N.aplicarPoses=(o,passos,f0,fps)=>{const rig=tipoRig(o),base={},cur={},tocados=new Set();for(const p of o.partes)base[p.id]=p.rot;let n=0;
 for(const s of passos){const T=s.pose&&POSES[s.pose]?(POSES[s.pose][rig]||POSES[s.pose].qualquer||{}):{};for(const id in T)if(N.parte(o,id))tocados.add(id)}
 for(const id of tocados){cur[id]=N.v(o,'p:'+id,f0);N.chave(o,'p:'+id,f0,cur[id],'suave');n++}
 let f=f0;for(const s of passos){f+=Math.round(s.dur*fps);const T=s.pose&&POSES[s.pose]?(POSES[s.pose][rig]||POSES[s.pose].qualquer||{}):{};
  if(s.pose){for(const id of tocados){if(s.pose==='repouso')cur[id]=base[id];else if(id in T&&N.parte(o,id))cur[id]=base[id]+T[id];N.chave(o,'p:'+id,f,cur[id],'suave');n++}}
  if(s.expressao){const E=N.EXPRESSOES[s.expressao];for(const k in E){N.chave(o,k,f,E[k],'suave');n++}}}
 return{chaves:n,fim:f}};

/* ---------- 10) episódios: agrupam cenas do projeto (ids), sem alterar as cenas ---------- */
N.novoEpisodio=(P,nome)=>{const e={id:N.uid(),nome,cenas:[]};(P.episodios=P.episodios||[]).push(e);return e};
N.cenasDoEpisodio=(P,ep)=>ep.cenas.map(id=>P.cenas.find(c=>c.id===id)).filter(Boolean);
N.duracaoEpisodio=(P,ep)=>N.cenasDoEpisodio(P,ep).reduce((s,c)=>s+c.duracao,0)/P.fps;

/* ---------- 11) modo leve (Ally): mede o custo do quadro e reduz efeitos pesados sozinho ---------- */
N.desempenho={ms:[],leve:false,auto:true};
N.medir=ms=>{const D2=N.desempenho;D2.ms.push(ms);if(D2.ms.length>40)D2.ms.shift();if(D2.auto&&D2.ms.length>=20){const m=D2.ms.reduce((a,b)=>a+b,0)/D2.ms.length;if(m>24&&!D2.leve){D2.leve=true;N.cebola.antes=Math.min(N.cebola.antes,1);N.cebola.depois=Math.min(N.cebola.depois,1);N.cebola.tinta=false}else if(m<9&&D2.leve&&D2.auto){D2.leve=false}}return D2.leve};
/* endereço do Ollama: configurável (localStorage 'astra.ollama'); em iPad/celular/Mac servidos pela Astra usa o proxy local /ollama */
N.ollamaBase=()=>{try{const v=localStorage.getItem('astra.ollama');if(v)return v.replace(/\/$/,'')}catch(e){}return['localhost','127.0.0.1',''].includes(location.hostname)&&location.port!=='8738'?'http://127.0.0.1:11434':'/ollama'};
/** pede passos de animação ao Ollama (frase livre → JSON validado). Devolve {modelo,passos,ms,bruto,erro?}. Nunca aplica nada sozinho. */
N.modeloOllama=lista=>(lista||[]).find(x=>/qwen2\.5|gemma|llama/.test(x))||(lista||[])[0]||null;
N.promptPoses=txt=>'Converta o pedido em passos de animação. Responda só com um array JSON de objetos {"pose":'+JSON.stringify(N.POSES_NOMES)+' ou null,"expressao":"feliz|triste|brava|surpresa|neutra" ou null,"dur":segundos}. Pedido: '+txt;
N.pedirPosesIA=async(txt,{base=N.ollamaBase(),modelo=null,sinal=null}={})=>{const t0=performance.now();let tags;try{tags=await fetch(base+'/api/tags',{signal:sinal}).then(r=>r.json())}catch(e){return{erro:'Ollama não está aberto neste aparelho ('+base+')',passos:[],ms:0}}
 const nomes=(tags.models||[]).map(x=>x.name),m=modelo||N.modeloOllama(nomes);if(!m)return{erro:'Nenhum modelo instalado no Ollama.',passos:[],ms:0,modelos:nomes};
 const r=await fetch(base+'/api/generate',{method:'POST',signal:sinal,body:JSON.stringify({model:m,prompt:N.promptPoses(txt),stream:false,format:'json',options:{temperature:0}})}).then(r=>r.json());let j;try{j=JSON.parse(r.response||'[]')}catch(e){j=[]}
 return{modelo:m,modelos:nomes,bruto:r.response||'',passos:N.validarPassos(Array.isArray(j)?j:(j&&j.passos)||[]),ms:Math.round(performance.now()-t0)}};
})(typeof window!=='undefined'?window:globalThis);
