/* Estúdio 2D — animação "pro": vida secundária (respiração, piscar, crina/cauda/asas com atraso), magia avançada
   (feixe, orbe, onda, explosão, escudo, portal, teletransporte, brilho, partículas, elo de levitação) ligada ao chifre e a objetos,
   profundidade (paralaxe), sombras, iluminação, transições e roteiro → cena (regras fixas; a IA local só reescreve o texto em roteiro).
   Tudo determinístico por quadro (prévia = exportação). Não acessa rede, só o Ollama local quando o usuário pede. */
(function(g){'use strict';
const N=g.Estudio2D,D=Math.PI/180,cl=(v,a,b)=>Math.min(b,Math.max(a,v)),lerp=(a,b,t)=>a+(b-a)*t;
const hash=n=>{n=Math.imul(n^61^(n>>>16),9);n^=n>>>4;n=Math.imul(n,0x27d4eb2d);return((n^(n>>>15))>>>0)/4294967296};
const sem=s=>{let h=7;for(const ch of String(s))h=Math.imul(h,31)+ch.charCodeAt(0)|0;return h};
const rgba=(hex,a)=>N.hexA?N.hexA(hex,a):hex;
Object.assign(N.PROPS,{forca:1,prog:1});

/* ---------- vida secundária: nada disso grava chaves; some se o.vida===false ---------- */
const est0=N.estado;
N.estado=(o,f)=>{const e=est0(o,f);if(o.vida===false||o.tipo==='camera')return e;const s=sem(o.id),t=o.trilhas||{};
 const vx=(N.v(o,'x',f)-N.v(o,'x',Math.max(0,f-3)))/3*(e.esp<0?-1:1),vy=(N.v(o,'y',f)-N.v(o,'y',Math.max(0,f-3)))/3;
 if(o.tipo==='boneco'&&e.partes){const P=e.partes,ad=(id,v)=>{if(id in P)P[id]+=v};
  ad('corpo',.9*Math.sin(f*.13+s%7));ad('pescoco',-.6*Math.sin(f*.13+s%7+.6));
  // crina e cauda: balanço + atraso pelo movimento (seguem o corpo, não o lideram)
  ad('crina',3.2*Math.sin(f*.17+1.1)+cl(-vx*.9,-14,14)+cl(vy*.6,-8,8));
  ad('cauda',5.5*Math.sin(f*.11+.4)+2.2*Math.sin(f*.29)+cl(-vx*1.6,-26,26)-cl(vy*.8,-10,10));
  if(!(e.bater>0)){ad('asa_e',1.6*Math.sin(f*.09+2));ad('asa_d',1.6*Math.sin(f*.09+2.3))}
  const tw=hash((Math.floor(f/48)+s)>>>0);if(tw>.7){const k=(f%48)/48;ad('orelha',k<.2?-14*Math.sin(k/.2*Math.PI):0)}
  // piscar automático (se o olho não tiver chaves): a cada 2,5–4,5 s, 5 quadros
  if(!t.olhos){const per=60+Math.floor(hash(s>>>0)*48),k=(f+s%per)%per;if(k<5)e.olhos*=[.55,.08,0,.15,.6][k]}}
 if(e.levita>0){e.y-=7*e.levita*Math.sin(f*.11+s%5);e.rot+=2.2*e.levita*Math.sin(f*.07+s%3)}
 return e};

/* ---------- desenho detalhado das partes (só visual; esqueleto e testes continuam iguais) ----------
   Pernas e pescoço afinam com joelho/jarrete arredondado e sombra de volume; crina e cauda viram mechas em duas cores
   com brilho e ondulação própria. d.simples=true volta ao desenho antigo da parte. */
const mistura=(h,k)=>{const m=/^#?(..)(..)(..)$/.exec(h||'');if(!m)return h;const f=x=>Math.round(cl(parseInt(x,16)*k,0,255)).toString(16).padStart(2,'0');return'#'+f(m[1])+f(m[2])+f(m[3])};
const parte0=N.desenharParte;
N.desenharParte=(c,p,d,e)=>{if(d.simples||!(d.tipo==='osso'||d.tipo==='crina'))return parte0?parte0(c,p,d,e):false;const L=p.comp,w=d.w,f=e.f||0,lw=d.contorno?2.2:0;
 if(d.tipo==='osso'){const perna=/^(perna|canela)/.test(p.id),r1=w*(p.id.startsWith('perna')?.78:p.id.startsWith('canela')?.52:.62),r2=w*(p.id.startsWith('perna')?.5:p.id.startsWith('canela')?.4:.5);
  const forma=()=>{c.beginPath();c.moveTo(0,-r1);c.bezierCurveTo(L*.4,-r1*(perna?1.02:1),L*.7,-r2*1.1,L,-r2);c.arc(L,0,r2,-Math.PI/2,Math.PI/2);c.bezierCurveTo(L*.7,r2*1.1,L*.35,r1*(perna?.9:1),0,r1);c.arc(0,0,r1,Math.PI/2,Math.PI*1.5);c.closePath()};
  forma();c.fillStyle=d.cor;c.fill();if(lw){c.strokeStyle=d.contorno;c.lineWidth=lw;c.lineJoin='round';c.stroke()}
  c.save();forma();c.clip();c.fillStyle=mistura(d.cor,.86);c.beginPath();c.ellipse(L*.5,r1*.75,L*.65,r1*.55,0,0,7);c.fill();c.strokeStyle=mistura(d.cor,1.12);c.globalAlpha=.7;c.lineWidth=Math.max(1.2,w*.12);c.lineCap='round';c.beginPath();c.moveTo(L*.12,-r1*.45);c.lineTo(L*.8,-r2*.45);c.stroke();c.restore();
  if(p.id.startsWith('canela')&&lw){c.strokeStyle=d.contorno;c.globalAlpha=.45;c.lineWidth=1.4;c.beginPath();c.arc(0,0,r1*.8,-.9,.9);c.stroke();c.globalAlpha=1}
  return true}
 // crina / cauda: 6 mechas, alternando cores, pontas onduladas e atrasadas
 const cauda=p.id==='cauda',n=6,s=sem(p.id);
 for(let i=0;i<n;i++){const k=i/(n-1),cor=i%3===1?(d.cor2||d.cor):d.cor,len=L*(cauda?.78+.3*Math.sin(i*1.7+1):.7+.32*Math.sin(i*2.1+.5)),abre=(k-.5)*w*(cauda?1.1:.85),
   onda=Math.sin(f*.16+i*.9+s%5)*w*.16,larg=w*(cauda?.42:.34)*(1-.25*Math.abs(k-.5)),tx=len,ty=abre*1.3+onda+len*(cauda?.18:.22);
  c.beginPath();c.moveTo(0,abre*.4-larg*.5);c.bezierCurveTo(len*.35,abre*.6-larg-onda*.3,len*.7,ty-larg*.6+onda*.5,tx,ty);c.bezierCurveTo(len*.72,ty+larg*.3+onda*.4,len*.38,abre*.7+larg*.6,0,abre*.4+larg*.5);c.closePath();
  c.fillStyle=cor;c.fill();if(lw){c.strokeStyle=d.contorno;c.lineWidth=lw*.8;c.lineJoin='round';c.stroke()}
  c.strokeStyle=mistura(cor,1.22);c.globalAlpha=.75;c.lineWidth=Math.max(1,larg*.14);c.lineCap='round';c.beginPath();c.moveTo(len*.15,abre*.45-larg*.15);c.quadraticCurveTo(len*.5,abre*.8-larg*.3+onda*.2,len*.78,ty*.92-larg*.1);c.stroke();c.globalAlpha=1}
 return true};

/* ---------- estilo de magia "suave" (padrão): brilho translúcido no chifre com miolo claro e objeto envolto na mesma cor,
   contorno luminoso e poucas faíscas. N.estiloMagia='antigo' volta aos efeitos anteriores. ---------- */
N.estiloMagia='suave';const aura0=N.desenharAura,lev0=N.desenharLevitacao;
N.desenharAura=(c,x,y,forca,cor,f,id='a',base)=>{if(N.estiloMagia!=='suave')return aura0(c,x,y,forca,cor,f,id,base);if(forca<=.01)return;const s=sem(id),p=1+.08*Math.sin(f*.3)+.08*(N.ruido(f*.2,s)-.5),R=26*forca*p;
 c.save();c.globalCompositeOperation='lighter';
 if(base){const g=c.createLinearGradient(base.x,base.y,x,y);g.addColorStop(0,rgba(cor,.15*forca));g.addColorStop(1,rgba(cor,.55*forca));c.strokeStyle=g;c.lineWidth=11*forca;c.lineCap='round';c.beginPath();c.moveTo(base.x,base.y);c.lineTo(x,y);c.stroke()}
 brilho(c,x,y,R*1.9,cor,.55*forca);brilho(c,x,y,R*.7,cor,.9*forca);const gc=c.createRadialGradient(x,y,0,x,y,R*.45);gc.addColorStop(0,rgba('#ffffff',.95*forca));gc.addColorStop(1,rgba('#ffffff',0));c.fillStyle=gc;c.beginPath();c.arc(x,y,R*.45,0,7);c.fill();
 faiscas(c,5,s,f,(i,h1,h2,h3)=>{const t=(h1+f*.025*(1+h2))%1,an=h2*6.28;estrela(c,x+Math.cos(an)*R*(.6+t),y+Math.sin(an)*R*(.6+t)-t*10,(2+2*h3)*(1-t),'#ffffff',forca*(1-t),an)});c.restore()};
N.desenharLevitacao=(c,[x,y,w,h],forca,cor,f,id='l')=>{if(N.estiloMagia!=='suave')return lev0(c,[x,y,w,h],forca,cor,f,id);if(forca<=.01)return;const s=sem(id),cx=x+w/2,cy=y+h/2,p=1+.04*Math.sin(f*.25);
 c.save();c.globalCompositeOperation='lighter';const R=Math.max(w,h)*.62*p,g=c.createRadialGradient(cx,cy,R*.35,cx,cy,R*1.25);g.addColorStop(0,rgba(cor,.28*forca));g.addColorStop(.75,rgba(cor,.22*forca));g.addColorStop(1,rgba(cor,0));c.fillStyle=g;c.beginPath();c.ellipse(cx,cy,w*.62*p+R*.35,h*.62*p+R*.35,0,0,7);c.fill();
 c.shadowColor=cor;c.shadowBlur=14*forca;c.strokeStyle=rgba(cor,.85*forca);c.lineWidth=3;c.beginPath();c.ellipse(cx,cy,w*.55*p,h*.55*p,0,0,7);c.stroke();c.shadowBlur=0;
 faiscas(c,4,s,f,(i,h1,h2,h3)=>{const t=(h1+f*.02)%1,an=h2*6.28;estrela(c,cx+Math.cos(an)*w*.7,cy+Math.sin(an)*h*.7-t*12,(2+2*h3)*(1-t),'#ffffff',forca*(1-t)*.9,an)});c.restore()};

/* ---------- estilo "cartoon" (padrão): magia em cores chapadas como em desenho animado — o chifre fica envolto numa
   bolha de luz de borda ondulada (miolo claro, borda mais escura), o objeto levitado fica dentro de uma bolha translúcida
   da mesma cor com contorno, poucas estrelinhas; teletransporte é um clarão com raios. ---------- */
N.estiloMagia='cartoon';
const bolha=(c,pts,cor,a,borda,lw)=>{c.beginPath();const n=pts.length;for(let i=0;i<=n;i++){const p=pts[i%n],q=pts[(i+1)%n],mx=(p[0]+q[0])/2,my=(p[1]+q[1])/2;i?c.quadraticCurveTo(p[0],p[1],mx,my):c.moveTo(mx,my)}c.closePath();c.fillStyle=rgba(cor,a);c.fill();if(lw){c.strokeStyle=rgba(borda,Math.min(1,a+.2));c.lineWidth=lw;c.lineJoin='round';c.stroke()}};
const contornoOndulado=(cx,cy,rx,ry,f,s,amp=.08,n=18)=>{const r=[];for(let i=0;i<n;i++){const an=i/n*6.283,w=1+amp*((N.ruido(f*.2+i*.7,s)-.5)*1.6+.6*Math.sin(an*3-f*.22));r.push([cx+Math.cos(an)*rx*w,cy+Math.sin(an)*ry*w])}return r};
const auraS=N.desenharAura,levS=N.desenharLevitacao;
N.desenharAura=(c,x,y,forca,cor,f,id='a',base)=>{if(N.estiloMagia!=='cartoon')return auraS(c,x,y,forca,cor,f,id,base);if(forca<=.01)return;const s=sem(id),b=base||{x:x,y:y+20},dx=x-b.x,dy=y-b.y,L=Math.hypot(dx,dy)||1,ux=dx/L,uy=dy/L,R=(13+5*forca)*Math.min(1,forca*1.6);
 const pts=[],n=22;for(let i=0;i<n;i++){const t=i/n,an=t*6.283,lado=Math.sin(an),ao=Math.cos(an),k=(ao+1)/2,rr=R*(1.15-.45*k)*(1+.1*(N.ruido(f*.25+i*.8,s)-.5)*2+.08*Math.sin(an*2+k*5-f*.35)),px=b.x+dx*k*1.12-ux*R*.25,py=b.y+dy*k*1.12-uy*R*.25;pts.push([px-uy*lado*rr+ux*ao*rr*.35,py+ux*lado*rr+uy*ao*rr*.35])}
 c.save();c.globalAlpha*=Math.min(1,forca*1.4);bolha(c,pts,cor,.82,mistura(cor,.7),2.4);const pu=.55+.1*Math.sin(f*.3),inn=pts.map(([px,py])=>[b.x+(px-b.x)*pu+dx*.2,b.y+(py-b.y)*pu+dy*.2]);bolha(c,inn,mistura(cor,1.35),.6+.15*Math.sin(f*.3),null,0);const fx=(f*.04)%1,hx=b.x+dx*fx*1.1,hy=b.y+dy*fx*1.1;c.fillStyle=rgba('#ffffff',.35*Math.sin(fx*Math.PI));c.beginPath();c.ellipse(hx,hy,R*.5,R*.28,Math.atan2(dy,dx)+1.57,0,7);c.fill();
 faiscas(c,3,s,f,(i,h1,h2,h3)=>{const t=(h1+f*.02)%1,an=h2*6.28;estrela(c,x+Math.cos(an)*R*1.6,y+Math.sin(an)*R*1.6-t*8,(2.5+2*h3)*Math.sin(t*Math.PI),'#ffffff',.9,0)});c.restore()};
N.desenharLevitacao=(c,[x,y,w,h],forca,cor,f,id='l')=>{if(N.estiloMagia!=='cartoon')return levS(c,[x,y,w,h],forca,cor,f,id);if(forca<=.01)return;const s=sem(id),cx=x+w/2,cy=y+h/2,k=Math.min(1,forca*1.3),rx=(w/2+14)*k,ry=(h/2+14)*k;
 c.save();const pts=contornoOndulado(cx,cy,rx,ry,f,s,.1);bolha(c,pts,cor,.42*k,mistura(cor,.65),4.5*k);const pu=.8+.06*Math.sin(f*.25);bolha(c,contornoOndulado(cx,cy,rx*pu,ry*pu,f+40,s+3,.1),mistura(cor,1.3),(.16+.06*Math.sin(f*.25))*k,null,0);const ga=f*.09;c.strokeStyle=rgba('#ffffff',.55*k);c.lineWidth=3;c.lineCap='round';c.beginPath();c.ellipse(cx,cy,rx*.97,ry*.97,0,ga,ga+.7);c.stroke();
 faiscas(c,4,s,f,(i,h1,h2,h3)=>{const t=(h1+f*.02)%1,an=h2*6.28;estrela(c,cx+Math.cos(an)*rx*1.05,cy+Math.sin(an)*ry*1.05,(2.5+2*h3)*Math.sin(t*Math.PI),'#ffffff',.9*k,0)});c.restore()};

/* ---------- magia ---------- */
N.MAGIAS={
 feixe:{efeito:'feixe',cor:'#ff9a3c',cor2:'#fff4c2',largura:16,curva:.12,particulas:40},
 orbe:{efeito:'orbe',cor:'#64d8ff',cor2:'#ffffff',raio:22,curva:.35,particulas:30},
 onda:{efeito:'onda',cor:'#c08bff',cor2:'#ffffff',raio:320,aneis:3},
 explosao:{efeito:'explosao',cor:'#ff6a3c',cor2:'#fff2a8',raio:220,particulas:70},
 escudo:{efeito:'escudo',cor:'#7fe0ff',cor2:'#ffffff',raio:150},
 portal:{efeito:'portal',cor:'#9b6bff',cor2:'#ffd1ff',raio:120,particulas:50},
 teletransporte:{efeito:'teletransporte',cor:'#ffd35a',cor2:'#ffffff',raio:90,particulas:40},
 brilho:{efeito:'brilho',cor:'#ffe68a',cor2:'#ffffff',raio:80,particulas:18},
 particulas:{efeito:'particulas',cor:'#ff9ad5',cor2:'#ffffff',raio:60,particulas:45},
 elo:{efeito:'elo',cor:'#ffb347',cor2:'#fff1cc',largura:5,curva:.25,particulas:24}};
const minhas=()=>{try{return JSON.parse(localStorage.getItem('astra.magias')||'{}')}catch(e){return{}}};
N.magiasTodas=()=>({...N.MAGIAS,...minhas()});
N.guardarMagia=(nome,m)=>{const t=minhas();t[String(nome).slice(0,40)]={...m};localStorage.setItem('astra.magias',JSON.stringify(t))};
/** Cria o objeto de magia: forca 0→1→0 e prog 0→1 no intervalo; de/para podem ser ids de objetos (chifre do personagem). */
N.novaMagia=(cena,tipo,{de=null,para=null,x=0,y=0,dx=200,dy=0,inicio=0,dur=36,...ajuste}={})=>{const base=N.magiasTodas()[tipo];if(!base)throw Error('magia desconhecida: '+tipo);
 const o=N.objeto('magia',tipo[0].toUpperCase()+tipo.slice(1),{magia:{...base,...ajuste,de,para,dx,dy}});o.base.x=x;o.base.y=y;
 const a=Math.max(2,Math.round(dur*.18));N.chave(o,'forca',inicio,0,'saida');N.chave(o,'forca',inicio+a,1,'suave');N.chave(o,'forca',inicio+dur-a,1,'suave');N.chave(o,'forca',inicio+dur,0);
 N.chave(o,'prog',inicio,0,'saida');N.chave(o,'prog',inicio+Math.round(dur*.55),1);cena.objetos.push(o);cena.duracao=Math.max(cena.duracao,inicio+dur+1);return o};
const ponto=(cn,q,ref,o,e,fim)=>{if(ref){const a=cn.objetos.find(x=>x.id===ref);if(a){const ea=N.estado(a,q);if(!fim&&N.pontaChifre){const pc=N.pontaChifre(a,ea);if(pc)return N.paraTela(ea,pc)}return{x:ea.x,y:ea.y-(a.tipo==='boneco'&&!fim?0:0)}}}
 return fim?{x:e.x+o.magia.dx,y:e.y+o.magia.dy}:{x:e.x,y:e.y}};
const bez=(a,b,cv,t)=>{const mx=(a.x+b.x)/2,my=(a.y+b.y)/2,dx=b.x-a.x,dy=b.y-a.y,cx=mx-dy*cv,cy=my+dx*cv,u=1-t;return{x:u*u*a.x+2*u*t*cx+t*t*b.x,y:u*u*a.y+2*u*t*cy+t*t*b.y}};
function brilho(c,x,y,r,cor,a){const gr=c.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,rgba('#ffffff',a));gr.addColorStop(.25,rgba(cor,a*.8));gr.addColorStop(1,rgba(cor,0));c.fillStyle=gr;c.beginPath();c.arc(x,y,r,0,7);c.fill()}
function estrela(c,x,y,r,cor,a,rot){c.save();c.translate(x,y);c.rotate(rot);c.fillStyle=rgba(cor,a);c.beginPath();for(let i=0;i<8;i++){const rr=i%2?r*.22:r,an=i*Math.PI/4;c.lineTo(Math.cos(an)*rr,Math.sin(an)*rr)}c.fill();c.restore()}
function faiscas(c,n,s,q,fn){for(let i=0;i<n;i++){const h1=hash((s+i*977)>>>0),h2=hash((s+i*313+7)>>>0),h3=hash((s+i*131+3)>>>0);fn(i,h1,h2,h3)}}
N.desenharMagia=(c,o,e,cn,q)=>{const m=o.magia,F=cl(e.forca,0,1)*cl(e.opac,0,1);if(F<=.01)return;const s=sem(o.id),cor=m.cor,c2=m.cor2||'#fff',k=e.esc||1,P=cl(e.prog,0,1);
 const A=ponto(cn,q,m.de,o,e,false),B=ponto(cn,q,m.para,o,e,true),fl=.85+.15*N.ruido(q*.5,s);
 c.save();c.globalCompositeOperation='lighter';
 if(m.efeito==='feixe'||m.efeito==='elo'){const n=40,L=(m.largura||12)*k*F*fl;
  for(const [w,cc,al] of[[L*2.6,cor,.18],[L*1.4,cor,.45],[L*.45,c2,.95]]){c.strokeStyle=rgba(cc,al*F);c.lineWidth=w;c.lineCap='round';c.beginPath();for(let i=0;i<=n;i++){const t=i/n*P,p=bez(A,B,m.curva||0,t),j=m.efeito==='elo'?Math.sin(t*20-q*.6)*3*k:(N.ruido(q*.8+i*.4,s)-.5)*L*.3;i?c.lineTo(p.x,p.y+j):c.moveTo(p.x,p.y)}c.stroke()}
  const pt=bez(A,B,m.curva||0,P);brilho(c,pt.x,pt.y,L*3,cor,F);brilho(c,A.x,A.y,L*2.2,cor,F*.9);
  faiscas(c,m.particulas||20,s,q,(i,h1,h2,h3)=>{const t=((h1+q*.03*(1+h2))%1)*P,p=bez(A,B,m.curva||0,t),r=(2+3*h3)*k,dx=(h2-.5)*L*2.2,dy=(h3-.5)*L*2.2-((q*.7+i)%20)*.6;estrela(c,p.x+dx,p.y+dy,r*1.6,c2,F*(.5+.5*Math.sin(q*.5+i)),q*.1+i)})}
 else if(m.efeito==='orbe'){const p=bez(A,B,m.curva||0,P),R=(m.raio||20)*k*(.9+.1*Math.sin(q*.6));for(let i=1;i<=10;i++){const pp=bez(A,B,m.curva||0,Math.max(0,P-i*.025));brilho(c,pp.x,pp.y,R*(1-i*.07),cor,F*.25*(1-i/11))}
  brilho(c,p.x,p.y,R*2.2,cor,F);brilho(c,p.x,p.y,R*.8,c2,F);faiscas(c,m.particulas||20,s,q,(i,h1,h2,h3)=>{const an=h1*6.28+q*(.1+h2*.1),r=R*(1.2+h3*1.3);estrela(c,p.x+Math.cos(an)*r,p.y+Math.sin(an)*r,2+3*h3,c2,F*.8,an)})}
 else if(m.efeito==='onda'||m.efeito==='explosao'){const R=(m.raio||200)*k,n=m.aneis||(m.efeito==='explosao'?2:3);
  for(let i=0;i<n;i++){const t=cl(P*1.15-i*.15,0,1);if(t<=0)continue;c.strokeStyle=rgba(i%2?c2:cor,F*(1-t)*.9);c.lineWidth=(m.efeito==='explosao'?26:12)*(1-t)*k+1;c.beginPath();c.ellipse(A.x,A.y,R*t,R*t*.82,0,0,7);c.stroke()}
  if(m.efeito==='explosao'){brilho(c,A.x,A.y,R*.9*(.3+P),cor,F*(1-P*.6));brilho(c,A.x,A.y,R*.35,c2,F*(1-P));faiscas(c,m.particulas||50,s,q,(i,h1,h2,h3)=>{const an=h1*6.28,d=R*(.2+P*(.6+h2*.8)),r=(2+5*h3)*k*(1-P*.7);c.fillStyle=rgba(h3>.5?c2:cor,F*(1-P*.8));c.beginPath();c.arc(A.x+Math.cos(an)*d,A.y+Math.sin(an)*d*.85+P*P*40*h2,r,0,7);c.fill()})}}
 else if(m.efeito==='escudo'){const C=m.para?B:A,R=(m.raio||140)*k*(.96+.04*Math.sin(q*.2))*(.6+.4*F),gr=c.createRadialGradient(C.x,C.y,R*.55,C.x,C.y,R);gr.addColorStop(0,rgba(cor,0));gr.addColorStop(.8,rgba(cor,.18*F));gr.addColorStop(.97,rgba(c2,.55*F));gr.addColorStop(1,rgba(cor,0));c.fillStyle=gr;c.beginPath();c.arc(C.x,C.y,R,0,7);c.fill();
  c.strokeStyle=rgba(c2,.35*F);c.lineWidth=1.5;for(let i=0;i<6;i++){const a0=q*.03+i*1.047;c.beginPath();c.arc(C.x,C.y,R*.93,a0,a0+.5+.3*Math.sin(q*.1+i));c.stroke()}brilho(c,C.x-R*.35,C.y-R*.4,R*.3,c2,.35*F)}
 else if(m.efeito==='portal'){const C=m.para?B:A,R=(m.raio||110)*k*cl(F*1.2,0,1);c.save();c.translate(C.x,C.y);c.scale(.55,1);for(let i=0;i<5;i++){c.strokeStyle=rgba(i%2?c2:cor,F*(.9-i*.14));c.lineWidth=(8-i)*k;c.beginPath();c.arc(0,0,R*(1-i*.09),q*.08*(i%2?-1:1)+i,q*.08*(i%2?-1:1)+i+5.2);c.stroke()}
  const gr=c.createRadialGradient(0,0,0,0,0,R);gr.addColorStop(0,rgba(c2,.7*F));gr.addColorStop(.6,rgba(cor,.35*F));gr.addColorStop(1,rgba(cor,0));c.fillStyle=gr;c.beginPath();c.arc(0,0,R,0,7);c.fill();c.restore();
  faiscas(c,m.particulas||40,s,q,(i,h1,h2,h3)=>{const t=(h1+q*.02*(1+h2))%1,an=h2*6.28+t*5,r=R*(1.4-t*1.3);estrela(c,C.x+Math.cos(an)*r*.55,C.y+Math.sin(an)*r,2+2*h3,c2,F*t,an)})}
 else if(m.efeito==='teletransporte'&&N.estiloMagia==='cartoon'){const C=A,R=(m.raio||80)*k*(.4+P*.9),fa=F;c.globalCompositeOperation='source-over';
  c.fillStyle=rgba(cor,.55*fa);c.beginPath();for(let i=0;i<16;i++){const an=i/16*6.283+q*.05,r=i%2?R*.55:R*(1.1+.15*N.ruido(q*.3+i,s));c.lineTo(C.x+Math.cos(an)*r,C.y+Math.sin(an)*r*.9)}c.closePath();c.fill();c.strokeStyle=rgba(mistura(cor,.7),.9*fa);c.lineWidth=3;c.stroke();
  bolha(c,contornoOndulado(C.x,C.y,R*.5,R*.45,q,s,.12),mistura(cor,1.4),.9*fa,null,0);faiscas(c,8,s,q,(i,h1,h2,h3)=>{const an=h1*6.28,d=R*(1.1+h2*.6);estrela(c,C.x+Math.cos(an)*d,C.y+Math.sin(an)*d,(3+3*h3)*fa,'#ffffff',fa,0)})}
 else if(m.efeito==='teletransporte'){const C=A,R=(m.raio||80)*k,gr=c.createLinearGradient(C.x,C.y-R*3,C.x,C.y+R*.8);gr.addColorStop(0,rgba(cor,0));gr.addColorStop(.5,rgba(c2,.75*F));gr.addColorStop(1,rgba(cor,0));c.fillStyle=gr;c.fillRect(C.x-R*.6*F,C.y-R*3,R*1.2*F,R*3.8);
  brilho(c,C.x,C.y,R*1.4,cor,F);faiscas(c,m.particulas||30,s,q,(i,h1,h2,h3)=>{const t=(h1+q*.03)%1;estrela(c,C.x+(h2-.5)*R*1.6,C.y+R*.6-t*R*3.4,2+3*h3,i%3?c2:cor,F*(1-t),q*.2+i)})}
 else {const C=A,R=(m.raio||70)*k;faiscas(c,m.particulas||20,s,q,(i,h1,h2,h3)=>{if(m.efeito==='particulas'){const t=(h1+q*.012*(1+h2))%1;c.fillStyle=rgba(i%2?cor:c2,F*(1-t)*.9);c.beginPath();c.arc(C.x+(h2-.5)*R*2+Math.sin(q*.05+i)*8,C.y-t*R*2.5,(1.5+3*h3)*k,0,7);c.fill()}
  else{const tw=.5+.5*Math.sin(q*.25+i*1.7);estrela(c,C.x+(h1-.5)*R*2,C.y+(h2-.5)*R*2,(3+7*h3)*k*tw,i%2?cor:c2,F*tw,q*.05+i)}})}
 c.restore()};

/* ---------- hooks chamados por desenharCena (estudio.js) ---------- */
/** Antes de cada objeto: 2 = já desenhado aqui (magia); 1 = fez c.save() (paralaxe/sombra) e o estúdio dá restore; 0 = nada. */
N.antesObjeto=(c,o,cn,q)=>{if(o.tipo==='magia'){N.desenharMagia(c,o,N.estado(o,q),cn,q);return 2}
 const pr=o.prof||1,cam=cn.camera&&pr!==1?N.estado(cn.camera,q):null;let r=0;
 if(cam){c.save();r=1;c.translate(cam.x*(1-1/pr),cam.y*(1-1/pr))}
 if(cn.sombras&&o.sombra!==false&&(o.tipo==='boneco'||o.levitavel)){const e=N.estado(o,q),chao=cn.chao??(o.chao??e.y+N.alturaPata*e.esc*.98),alt=Math.max(0,chao-(e.y+(o.tipo==='boneco'?N.alturaPata*e.esc*.98:(o.forma?o.forma.h/2:40)*e.esc)));
  const w=(o.tipo==='boneco'?110:(o.forma?o.forma.w*.6:60))*e.esc*Math.max(.35,1-alt/400);c.save();c.fillStyle=`rgba(0,0,0,${(.28*Math.max(.25,1-alt/350)*e.opac).toFixed(3)})`;c.beginPath();c.ellipse(e.x,chao,w,w*.16,0,0,7);c.fill();c.restore()}
 return r};
/** Depois da cena, em coordenadas da tela: luz ambiente, luz pontual, clarão das magias, vinheta e transições. */
N.posCena=(c,cn,q,W,H)=>{const L=cn.luz;c.save();
 if(L){if(L.amb&&L.amb<1){c.globalCompositeOperation='multiply';c.fillStyle=rgba(L.ambCor||'#2a3a6a',1-L.amb);c.fillRect(0,0,W,H)}
  if(L.int){c.globalCompositeOperation='lighter';const x=(L.x??.5)*W,y=(L.y??.2)*H,gr=c.createRadialGradient(x,y,0,x,y,(L.raio||.7)*W);gr.addColorStop(0,rgba(L.cor||'#ffe7b0',.35*L.int));gr.addColorStop(1,rgba(L.cor||'#ffe7b0',0));c.fillStyle=gr;c.fillRect(0,0,W,H)}
  if(L.vinheta){c.globalCompositeOperation='source-over';const gr=c.createRadialGradient(W/2,H/2,H*.35,W/2,H/2,W*.75);gr.addColorStop(0,'rgba(0,0,0,0)');gr.addColorStop(1,`rgba(0,0,0,${L.vinheta})`);c.fillStyle=gr;c.fillRect(0,0,W,H)}}
 c.globalCompositeOperation='lighter';for(const o of cn.objetos)if(o.tipo==='magia'&&o.magia.efeito==='explosao'){const e=N.estado(o,q),fl=cl(e.forca,0,1)*(1-cl(e.prog,0,1))*.55;if(fl>.01){c.fillStyle=rgba(o.magia.cor2||'#fff',fl);c.fillRect(0,0,W,H)}}
 const T=cn.transicao;if(T){c.globalCompositeOperation='source-over';const d=T.dur||12,ent=q<d?1-q/d:0,sai=q>cn.duracao-1-d?(q-(cn.duracao-1-d))/d:0,a=cl(Math.max(T.entrada?ent:0,T.saida?sai:0),0,1);if(a>0){c.fillStyle=`rgba(0,0,0,${a.toFixed(3)})`;c.fillRect(0,0,W,H)}}
 c.restore()};

/* ---------- roteiro → cena (regras fixas, sem IA) ----------
   Uma linha por ação: "<segundos>s <Nome> <ação> [detalhes]"  ex.: "2s Lumi feliz", "4.5s Lumi feixe em Cristal", "6s Lumi levita Cristal 120".
   Ações: entra|anda|corre [esquerda] [N] · voa|pousa · feliz|triste|brava|surpresa|neutra · pisca · fala "texto" · aura [cor] · solta
   feixe|orbe|onda|explosao|escudo|portal|brilho|particulas [em Alvo] [cor #hex] [por N s] · levita Alvo [altura] · teleporta [N]
   Câmera zoom N [em Nome] · Câmera treme · Cena fade · Cena luz noite|dia|magica */
const HEX=/#[0-9a-f]{6}\b/i,num=(t,d)=>{const m=t.match(/(-?\d+(?:[.,]\d+)?)(?!\s*s\b)/);return m?parseFloat(m[1].replace(',','.')):d};
N.roteiro=(texto,cena,{fps=24}={})=>{const feito=[],acha=n=>cena.objetos.find(o=>o.nome.toLowerCase()===String(n).toLowerCase());
 for(const linha0 of String(texto).split(/\r?\n/)){const linha=linha0.trim();if(!linha||linha.startsWith('#'))continue;
  const m=linha.match(/^(\d+(?:[.,]\d+)?)\s*s\s+(\S+)\s+(\S+)\s*(.*)$/i);if(!m){feito.push('ignorado: '+linha);continue}
  const f0=Math.round(parseFloat(m[1].replace(',','.'))*fps),quem=m[2],ac=m[3].toLowerCase(),resto=m[4]||'',por=(resto.match(/por\s+(\d+(?:[.,]\d+)?)\s*s/i)||[])[1],dur=Math.round((por?parseFloat(por.replace(',','.')):0)*fps);
  const alvoN=(resto.match(/\bem\s+(\S+)/i)||resto.match(/^(\S+)/)||[])[1],cor=(resto.match(HEX)||[])[0];
  try{
   if(/^c[aâ]mera$/i.test(quem)){const z=num(resto.replace(/em\s+\S+/,''),1.4),a=alvoN&&acha(alvoN);const op={fps,largura:cena.largura||1280,altura:cena.altura||720},du=dur||fps*2;if(ac==='treme'||ac==='zoom')feito.push(N.executar({acao:'camera',inicio:f0,duracao:du,zoom:ac==='zoom'?z:undefined,tremor:ac==='treme'?1:0},cena,op));if(a)feito.push(N.executar({acao:'camera',inicio:f0,duracao:du,seguir:a.id},cena,op));continue}
   if(/^cena$/i.test(quem)){if(ac==='fade')cena.transicao={entrada:true,saida:true,dur:Math.round(fps*.6)};else if(ac==='luz'){cena.luz={noite:{amb:.55,ambCor:'#1c2c5c',int:.6,cor:'#9fc4ff',x:.8,y:.1,vinheta:.45},dia:{amb:1,int:.5,cor:'#fff0c8',vinheta:.2},magica:{amb:.7,ambCor:'#3a2a6a',int:.8,cor:'#ffd1ff',vinheta:.4}}[resto.trim().toLowerCase()]||{amb:1,vinheta:.25}}else if(ac==='sombras')cena.sombras=true;feito.push('cena '+ac);continue}
   const o=acha(quem);if(!o)throw Error('não achei "'+quem+'"');const E=N.EXPRESSOES[ac];
   if(E){feito.push(N.executar({acao:'expressao',alvo:o.id,inicio:f0,duracao:dur||fps,expressao:ac},cena,{fps}));continue}
   if(/^(entra|anda|corre)$/.test(ac)){feito.push(N.executar({acao:o.especie==='quadrupede'?'correr':'andar',alvo:o.id,inicio:f0,duracao:dur||fps*2,dist:num(resto,ac==='corre'?600:300),esquerda:/esquerda/i.test(resto)},cena,{fps}));continue}
   if(ac==='voa'||ac==='pousa'){feito.push(N.executar({acao:ac==='voa'?'voar':'pousar',alvo:o.id,inicio:f0,duracao:dur||fps*2,altura:num(resto,140),dist:num(resto.replace(/^\s*\d+/,''),0)},cena,{fps}));continue}
   if(ac==='pisca'){feito.push(N.executar({acao:'piscar',alvo:o.id,inicio:f0,duracao:dur||8},cena,{fps}));continue}
   if(ac==='fala'){const t=(resto.match(/"([^"]*)"/)||[,resto])[1],sil=t.toLowerCase().match(/[^aeiouáéíóúãõâêô]*[aeiouáéíóúãõâêô]+/g)||[],pf=Math.max(3,Math.round(fps*.16));sil.forEach((x,i)=>{const ab=/[aáã]/.test(x)?.9:/[oóõôuú]/.test(x)?.6:.45;N.chave(o,'boca',f0+i*pf,0,'suave');N.chave(o,'boca',f0+i*pf+Math.round(pf/2),ab,'suave')});N.chave(o,'boca',f0+sil.length*pf,0);cena.duracao=Math.max(cena.duracao,f0+sil.length*pf+1);feito.push(o.nome+' fala ('+sil.length+' sílabas)');continue}
   if(ac==='aura'){if(cor)o.auraCor=cor;N.chave(o,'aura',f0,0,'saida');N.chave(o,'aura',f0+8,1,'suave');if(dur){N.chave(o,'aura',f0+dur-8,1,'suave');N.chave(o,'aura',f0+dur,0)}feito.push(o.nome+' aura');continue}
   if(ac==='solta'){const a=acha(alvoN);if(!a)throw Error('solta o quê?');const y=N.v(a,'y',f0);N.chave(a,'levita',f0,N.v(a,'levita',f0),'entrada');N.chave(a,'levita',f0+10,0);N.chave(a,'y',f0,y,'entrada');N.chave(a,'y',f0+14,a.chaoY??y+120,'degrau');N.chave(o,'aura',f0,N.v(o,'aura',f0),'suave');N.chave(o,'aura',f0+10,0);feito.push(o.nome+' solta '+a.nome);continue}
   if(ac==='levita'){const a=acha(alvoN);if(!a)throw Error('levita o quê?');const d=dur||fps*3,h=num(resto.replace(alvoN,''),120),y=N.v(a,'y',f0);a.levitavel=true;a.chaoY=a.chaoY??y;if(cor)a.levitaCor=cor;else a.levitaCor=o.auraCor||a.levitaCor;
     N.chave(o,'aura',f0,N.v(o,'aura',f0),'saida');N.chave(o,'aura',f0+8,1,'suave');N.chave(a,'levita',f0,0,'saida');N.chave(a,'levita',f0+10,1,'suave');N.chave(a,'y',f0,y,'saida');N.chave(a,'y',f0+d,y-h,'suave');
     if(N.estiloMagia==='antigo')N.novaMagia(cena,'elo',{de:o.id,para:a.id,inicio:f0,dur:d+fps,cor:o.auraCor||N.MAGIAS.elo.cor});feito.push(o.nome+' levita '+a.nome);continue}
   if(ac==='teleporta'){const d=dur||Math.round(fps*1.2),dx=num(resto,300)*(/esquerda/i.test(resto)?-1:1),x=N.v(o,'x',f0),y=N.v(o,'y',f0),h=Math.round(d/2);
     N.novaMagia(cena,'teletransporte',{x,y:y+60,inicio:f0,dur:h+6,cor:o.auraCor||undefined});N.novaMagia(cena,'teletransporte',{x:x+dx,y:y+60,inicio:f0+h-4,dur:h+8,cor:o.auraCor||undefined});
     N.chave(o,'opac',f0,1,'saida');N.chave(o,'opac',f0+h-2,0,'degrau');N.chave(o,'x',f0,x,'degrau');N.chave(o,'x',f0+h,x+dx,'degrau');N.chave(o,'opac',f0+h,0,'entrada');N.chave(o,'opac',f0+d,1);feito.push(o.nome+' teleporta');continue}
   if(N.magiasTodas()[ac]){const a=alvoN&&acha(alvoN),d=dur||Math.round(fps*1.6),aj=cor?{cor}:{};if(!cor&&o.auraCor)aj.cor=o.auraCor;
     const sobre=ac==='escudo'||ac==='portal'||ac==='brilho'||ac==='particulas'||ac==='onda'||ac==='explosao',ea=N.estado(a||o,f0);
     const mg=N.novaMagia(cena,ac,{de:sobre?null:o.id,para:sobre?null:(a?a.id:null),x:ea.x,y:ea.y-(a&&a.tipo!=='boneco'?0:40),dx:(N.estado(o,f0).esp<0?-1:1)*500,inicio:f0,dur:d,...aj});
     if(!sobre||!a){N.chave(o,'aura',f0,N.v(o,'aura',f0),'saida');N.chave(o,'aura',f0+6,1,'suave');N.chave(o,'aura',f0+d,0)}feito.push(o.nome+' '+ac+(a?' em '+a.nome:''));continue}
   throw Error('ação desconhecida "'+ac+'"')}catch(err){feito.push('ERRO na linha "'+linha+'": '+err.message)}}
 return feito};
/** IA local (Ollama): só reescreve texto livre no formato de roteiro acima; a cena é montada pelas regras, e o usuário revisa antes. */
N.roteiroIA=async(pedido,nomes,{modelo='gemma3:4b',seg=15}={})=>{const ex='0s Cena luz magica\n0s Cena fade\n0s Lumi entra 250\n2s Lumi feliz\n2.5s Lumi fala "Olá!"\n4s Lumi levita Cristal 120 por 3s\n8s Lumi feixe em Cristal\n9s Câmera zoom 1.5 em Lumi por 2s';
 const r=await fetch('http://127.0.0.1:11434/api/generate',{method:'POST',body:JSON.stringify({model:modelo,stream:false,keep_alive:'2m',options:{temperature:.2,num_predict:500,num_ctx:2048},
  prompt:`Converta o pedido num roteiro de animação de ${seg} segundos, uma ação por linha, só neste formato (exemplo):\n${ex}\nAções válidas: entra, anda, corre, voa, pousa, feliz, triste, brava, surpresa, neutra, pisca, fala "texto", aura, levita Alvo, solta Alvo, teleporta N, feixe, orbe, onda, explosao, escudo, portal, brilho, particulas [em Alvo], Câmera zoom N, Câmera treme, Cena fade, Cena luz noite|dia|magica.\nPersonagens e objetos existentes: ${nomes.join(', ')}.\nPedido: ${pedido}\nResponda só com as linhas do roteiro.`})});
 if(!r.ok)throw Error('Ollama respondeu '+r.status);const j=await r.json();return String(j.response||'').split('\n').map(x=>x.replace(/^[-*\d.)\s]*(?=\d+(?:[.,]\d+)?\s*s\b)/,'').trim()).filter(x=>/^\d+(?:[.,]\d+)?\s*s\s/.test(x)).join('\n')};
})(typeof window!=='undefined'?window:globalThis);

/* ---------- chifre importado inclinado: mede ponta e base pelos pixels opacos da imagem (uma vez, em cache) ---------- */
(()=>{const N=window.Estudio2D,pc0=N.pontaChifre,cache={};if(!pc0)return;
 const medir=(rec)=>{if(cache[rec]!==undefined)return cache[rec];const src=window.__estudio&&window.__estudio.P.recursos[rec];if(typeof src!=='string')return null;cache[rec]=null;
  const im=new Image();im.onload=()=>{const W=im.naturalWidth,H=im.naturalHeight,cv=document.createElement('canvas');cv.width=W;cv.height=H;const g=cv.getContext('2d');g.drawImage(im,0,0);const a=g.getImageData(0,0,W,H).data,pts=[];
   for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(a[(y*W+x)*4+3]>128)pts.push([x,y]);if(pts.length<8)return;
   let mx=0,my=0;for(const[x,y]of pts){mx+=x;my+=y}mx/=pts.length;my/=pts.length;let sxx=0,syy=0,sxy=0;for(const[x,y]of pts){sxx+=(x-mx)**2;syy+=(y-my)**2;sxy+=(x-mx)*(y-my)}
   const an=.5*Math.atan2(2*sxy,sxx-syy),ux=Math.cos(an),uy=Math.sin(an);let mn=1e9,mxp=-1e9,pa,pb;for(const[x,y]of pts){const t=(x-mx)*ux+(y-my)*uy;if(t<mn){mn=t;pa=[x,y]}if(t>mxp){mxp=t;pb=[x,y]}}
   /* a ponta é a extremidade mais fina: conta pixels perto de cada uma */
   const larg=(p)=>pts.filter(([x,y])=>Math.hypot(x-p[0],y-p[1])<(mxp-mn)*.2).length;let tip=pa,bas=pb;if(larg(pa)>larg(pb)){tip=pb;bas=pa}
   const bm=[0,0,0];for(const[x,y]of pts)if(Math.hypot(x-bas[0],y-bas[1])<(mxp-mn)*.25){bm[0]+=x;bm[1]+=y;bm[2]++}
   cache[rec]={tx:tip[0]/W,ty:tip[1]/H,bx:bm[0]/bm[2]/W,by:bm[1]/bm[2]/H}};im.src=src;return null};
 N.pontaChifre=(o,e)=>{const r=pc0(o,e);const p=N.acharChifre&&N.acharChifre(o);if(!r||!p||p.desenho.tipo!=='imagem')return r;const d=p.desenho,k=medir(d.rec);if(!k)return r;
  const m=N.locais(o,e)[p.id],c=Math.cos(m.a),s=Math.sin(m.a),ix=d.ix??0,iy=d.iy??-(d.w/2),iw=d.iw??p.comp,ih=d.ih??d.w,T=(u,v)=>{const lx=ix+u*iw,ly=iy+v*ih;return{x:m.x+lx*c-ly*s,y:m.y+lx*s+ly*c}};
  const t=T(k.tx,k.ty);t.base=T(k.bx,k.by);return t};})();
