/* Estúdio 2D: interface. Tudo roda neste aparelho; a única conexão possível é com a IA local (Ollama em 127.0.0.1), só quando você pede. */
(()=>{'use strict';
const N=window.Estudio2D,$=i=>document.getElementById(i),D=Math.PI/180;
let P=N.projeto(),ci=0,f=0,sel=null,parteSel=null,chSel=null,ferr='sel',tocando=false,mudou=false,pendentes=[];
const pilha=[],refazer=[],imgs=new Map(),volumes=new Map();
const cena=()=>P.cenas[ci],obj=()=>cena().objetos.find(o=>o.id===sel)||null,fps=()=>P.fps;
const aviso=(t,ms=2600)=>{const a=$('aviso');a.textContent=t;a.classList.add('v');clearTimeout(aviso.t);aviso.t=setTimeout(()=>a.classList.remove('v'),ms)};
const caixa=(html)=>{$('dlgTxt').replaceChildren(...html);$('dlg').showModal()};
const el=(t,txt,props)=>{const e=document.createElement(t);if(txt!=null)e.textContent=txt;if(props)Object.assign(e,props);return e};

/* ---------- desfazer ---------- */
const foto=()=>JSON.stringify({...P,recursos:undefined});
const guardar=()=>{pilha.push(foto());if(pilha.length>150)pilha.shift();refazer.length=0;mudou=true};
const voltarA=t=>{const r=P.recursos;P=JSON.parse(t);P.recursos=r;ci=Math.min(ci,P.cenas.length-1);if(!obj())sel=null;tudo()};
const desfazer=()=>{if(!pilha.length)return aviso('Nada para desfazer');refazer.push(foto());voltarA(pilha.pop())};
const refaz=()=>{if(!refazer.length)return;pilha.push(foto());voltarA(refazer.pop())};

/* ---------- desenho ---------- */
const palco=$('palco'),ctx=palco.getContext('2d');
const imagem=id=>{if(!id||!P.recursos[id])return null;let i=imgs.get(id);if(!i){i=new Image();i.onload=()=>desenhar();i.src=P.recursos[id];imgs.set(id,i)}return i.complete&&i.naturalWidth?i:null};
N.imagemDe=imagem;
function desenharObjeto(c,o,e){c.save();c.translate(e.x,e.y);c.rotate(e.rot*D);c.scale(e.esc*(e.esp<0?-1:1),e.esc);c.globalAlpha*=Math.max(0,Math.min(1,e.opac));
 if(o.tipo==='forma'){const s=o.forma;c.fillStyle=s.cor;c.beginPath();if(s.tipo==='elipse')c.ellipse(0,0,s.w/2,s.h/2,0,0,7);else c.rect(-s.w/2,-s.h/2,s.w,s.h);c.fill();if(s.borda){c.lineWidth=s.borda;c.strokeStyle=s.corBorda||'#000';c.stroke()}}
 else if(o.tipo==='texto'){const s=o.texto;c.fillStyle=s.cor;c.font=`600 ${s.tam}px system-ui,sans-serif`;c.textAlign='center';c.textBaseline='middle';s.t.split('\n').forEach((l,i,a)=>c.fillText(l,0,(i-(a.length-1)/2)*s.tam*1.15))}
 else if(o.tipo==='imagem'){const i=imagem(o.img.rec);if(i)c.drawImage(i,-o.img.w/2,-o.img.h/2,o.img.w,o.img.h);else{c.strokeStyle='#888';c.strokeRect(-o.img.w/2,-o.img.h/2,o.img.w,o.img.h)}}
 else if(o.tipo==='traco'){const s=o.traco,p=s.pts;c.strokeStyle=s.cor;c.lineWidth=s.esp;c.lineCap=c.lineJoin='round';c.beginPath();c.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2){const mx=(p[i-2]+p[i])/2,my=(p[i-1]+p[i+1])/2;c.quadraticCurveTo(p[i-2],p[i-1],mx,my)}if(p.length>2)c.lineTo(p[p.length-2],p[p.length-1]);else c.lineTo(p[0]+.1,p[1]);c.stroke()}
 else if(o.tipo==='caminho'){if(N.desenharCaminho)N.desenharCaminho(c,o,e)}
 else if(o.tipo==='boneco'){const M=N.locais(o,e);for(const p of[...o.partes].sort((a,b)=>a.z-b.z)){const m=M[p.id],d=p.desenho;c.save();c.translate(m.x,m.y);c.rotate(m.a);if(m.s!==1)c.scale(m.s,m.s);if(m.al!==1)c.globalAlpha*=Math.max(0,Math.min(1,m.al));
   if(N.desenharParte&&N.desenharParte(c,p,d,e)){}else if(d.tipo==='imagem'){const i=imagem(N.recDe?N.recDe(d):d.rec);if(i)c.drawImage(i,d.ix??0,d.iy??-(d.w/2),d.iw??p.comp,d.ih??d.w)}
   else if(d.tipo==='circulo'){c.fillStyle=d.cor;c.beginPath();c.arc(p.comp/2,0,d.w/2,0,7);c.fill()}
   else if(d.tipo==='cabeca'){c.fillStyle=d.cor;c.beginPath();c.ellipse(p.comp/2,0,p.comp/2,d.w/2,0,0,7);c.fill();c.fillStyle='#1d1d1d';c.beginPath();c.ellipse(p.comp*.62,d.w*.2,4.5,Math.max(.6,6.5*e.olhos),0,0,7);c.fill();c.beginPath();c.ellipse(p.comp*.62,-d.w*.12,4,Math.max(.6,6*e.olhos),0,0,7);c.fill();c.fillStyle='#7a2a2a';const so=e.sorriso||0,sb=e.sobr||0,bx=p.comp*.27,by=d.w*.22;if(Math.abs(so)<.15||e.boca>.35){c.beginPath();c.ellipse(bx,by,7,1.2+9*e.boca,0,0,7);c.fill()}else{c.strokeStyle='#7a2a2a';c.lineWidth=2.6;c.lineCap='round';c.beginPath();c.moveTo(bx,by-8);c.quadraticCurveTo(bx-7*so,by,bx,by+8);c.stroke();if(e.boca>.05){c.beginPath();c.ellipse(bx,by,3,1+6*e.boca,0,0,7);c.fill()}}if(Math.abs(sb)>.05){c.strokeStyle='#1d1d1d';c.lineWidth=2.4;c.lineCap='round';const b0=p.comp*.62+11,sobe=sb>0?4*sb:0,bravo=sb<0?-sb:0;for(const ey of[d.w*.2,-d.w*.12]){c.beginPath();c.moveTo(b0+sobe+2*bravo,ey-5);c.lineTo(b0+sobe-4*bravo,ey+5);c.stroke()}}}
   else{c.strokeStyle=d.cor;c.lineWidth=d.w;c.lineCap='round';c.beginPath();c.moveTo(0,0);c.lineTo(p.comp,0);c.stroke()}
   c.restore()}}
 if(o.tipo==='boneco'&&e.aura>0&&N.desenharAura){const pc=N.pontaChifre(o,e);if(pc)N.desenharAura(c,pc.x,pc.y,e.aura,o.auraCor||'#ffb347',e.f||0,o.id,pc.base)}
 if(e.levita>0&&N.desenharLevitacao)N.desenharLevitacao(c,caixaLocal(o,e),e.levita,o.levitaCor||'#ffb347',e.f||0,o.id);
 c.restore()}
function desenharCena(c,cn,q,{guias=false}={}){c.save();c.fillStyle=cn.fundo;c.fillRect(0,0,P.largura,P.altura);if(N.aplicarCamera&&(!guias||tocando||window.__verCamera))N.aplicarCamera(c,cn,q,P.largura,P.altura);
 if(guias&&N.cebolaPro&&N.cebola.ativo&&N.cebolaPro(c,cn,q,desenharObjeto,P.largura,P.altura)){}else if(guias&&$('cebola').checked){for(const[d,cor]of[[-3,'#e0503a'],[3,'#2f7fe0']]){if(q+d<0)continue;c.globalAlpha=.22;for(const o of cn.objetos)desenharObjeto(c,o,N.estado(o,q+d));c.globalAlpha=1}}
 for(const o of cn.objetos){const pr=N.antesObjeto?N.antesObjeto(c,o,cn,q):0;if(pr!==2)desenharObjeto(c,o,N.estado(o,q));if(pr===1)c.restore()}c.restore();if(N.posCena)N.posCena(c,cn,q,P.largura,P.altura)}
/** Caixa do objeto no espaço dele. */
function caixaLocal(o,e){if(o.tipo==='forma')return[-o.forma.w/2,-o.forma.h/2,o.forma.w,o.forma.h];if(o.tipo==='imagem')return[-o.img.w/2,-o.img.h/2,o.img.w,o.img.h];
 if(o.tipo==='texto'){ctx.font=`600 ${o.texto.tam}px system-ui`;const l=o.texto.t.split('\n'),w=Math.max(...l.map(x=>ctx.measureText(x).width));return[-w/2,-l.length*o.texto.tam*.6,w,l.length*o.texto.tam*1.2]}
 if(o.tipo==='caminho'&&N.caixaCaminho)return N.caixaCaminho(o.caminho);
 let xs=[],ys=[];if(o.tipo==='traco'){const p=o.traco.pts;for(let i=0;i<p.length;i+=2){xs.push(p[i]);ys.push(p[i+1])}const m=o.traco.esp/2;return[Math.min(...xs)-m,Math.min(...ys)-m,Math.max(...xs)-Math.min(...xs)+2*m,Math.max(...ys)-Math.min(...ys)+2*m]}
 const M=N.locais(o,e);for(const k in M){xs.push(M[k].x,M[k].fx);ys.push(M[k].y,M[k].fy)}return[Math.min(...xs)-30,Math.min(...ys)-30,Math.max(...xs)-Math.min(...xs)+60,Math.max(...ys)-Math.min(...ys)+60]}
function desenhar(){const t0=performance.now();desenhar0();N.medir&&N.medir(performance.now()-t0)}
function desenhar0(){desenharCena(ctx,cena(),f,{guias:true});const o=obj();if(o&&!tocando){const e=N.estado(o,f),[x,y,w,h]=caixaLocal(o,e);ctx.save();ctx.translate(e.x,e.y);ctx.rotate(e.rot*D);ctx.scale(e.esc*(e.esp<0?-1:1),e.esc);const k=1/Math.max(.05,e.esc);
  ctx.strokeStyle='#ffb84d';ctx.lineWidth=1.5*k;ctx.setLineDash([6*k,4*k]);ctx.strokeRect(x,y,w,h);ctx.setLineDash([]);
  if(o.tipo==='boneco'){const M=N.locais(o,e);for(const p of o.partes){const m=M[p.id],ik=N.cadeiaIK(o,p.id);ctx.fillStyle=p.id===parteSel?'#ffb84d':'#5fd3c6';ctx.beginPath();ctx.arc(m.x,m.y,4*k,0,7);ctx.fill();if(ik&&ik.ponta){ctx.strokeStyle='#ff8080';ctx.lineWidth=2*k;ctx.beginPath();ctx.arc(m.fx,m.fy,9*k,0,7);ctx.stroke()}}}
  ctx.restore()}
 $('qAtual').value=f;$('qTempo').textContent=(f/fps()).toFixed(2)+' s de '+(cena().duracao/fps()).toFixed(1)+' s';desenharTL()}

/* ---------- palco: escolher, mover, posar, pincel ---------- */
const ponto=ev=>{const r=palco.getBoundingClientRect();return{x:(ev.clientX-r.left)*P.largura/r.width,y:(ev.clientY-r.top)*P.altura/r.height}};
function objetoEm(pt){const l=cena().objetos;for(let i=l.length-1;i>=0;i--){const o=l[i],e=N.estado(o,f),lp=N.paraLocal(e,pt);if(o.tipo==='boneco'){const p=N.parteEm(o,e,lp);if(p)return{o,p}}else{const[x,y,w,h]=caixaLocal(o,e);if(lp.x>=x&&lp.x<=x+w&&lp.y>=y&&lp.y<=y+h)return{o}}}return null}
let arrasto=null;
palco.addEventListener('pointerdown',ev=>{if(tocando)parar();const pt=ponto(ev);palco.setPointerCapture(ev.pointerId);
 if(ferr==='pincel'){guardar();const o=N.objeto('traco','Traço '+(cena().objetos.length+1),{traco:{pts:[0,0],cor:$('pincelCor')?.value||'#222',esp:+($('pincelEsp')?.value||6)}});o.base.x=pt.x;o.base.y=pt.y;cena().objetos.push(o);sel=o.id;arrasto={tipo:'pincel',o};return}
 const h=objetoEm(pt);if(!h){sel=null;parteSel=null;painel();desenhar();return}
 guardar();sel=h.o.id;const e=N.estado(h.o,f),auto=$('autoCh').checked;
 if(h.p&&!ev.shiftKey){parteSel=h.p.id;const ik=N.cadeiaIK(h.o,h.p.id);
  if(ik&&ik.ponta)arrasto={tipo:'ik',o:h.o,b:ik.b,auto};else if(h.p.pai)arrasto={tipo:'girar',o:h.o,p:h.p,auto};else arrasto={tipo:'mover',o:h.o,dx:pt.x-e.x,dy:pt.y-e.y,auto}}
 else arrasto={tipo:'mover',o:h.o,dx:pt.x-e.x,dy:pt.y-e.y,auto};painel();desenhar()});
palco.addEventListener('pointermove',ev=>{if(!arrasto)return;const pt=ponto(ev),a=arrasto,o=a.o,e=N.estado(o,f);
 if(a.tipo==='pincel'){const p=o.traco.pts,x=pt.x-o.base.x,y=pt.y-o.base.y;if(Math.hypot(x-p[p.length-2],y-p[p.length-1])>2)p.push(Math.round(x*10)/10,Math.round(y*10)/10)}
 else if(a.tipo==='mover'){N.definir(o,'x',f,Math.round(pt.x-a.dx),a.auto);N.definir(o,'y',f,Math.round(pt.y-a.dy),a.auto)}
 else if(a.tipo==='girar'){const M=N.locais(o,e),m=M[a.p.id],lp=N.paraLocal(e,pt),paiA=M[a.p.pai].a;let r=(Math.atan2(lp.y-m.y,lp.x-m.x)-paiA)/D;while(r>180)r-=360;while(r<-180)r+=360;N.definir(o,'p:'+a.p.id,f,Math.round(r*10)/10,a.auto)}
 else if(a.tipo==='ik'){const r=N.ik(o,e,a.b,N.paraLocal(e,pt));if(r)for(const id in r)N.definir(o,'p:'+id,f,r[id],a.auto)}
 desenhar()});
const soltar=()=>{if(!arrasto)return;if(arrasto.tipo==='pincel'&&arrasto.o.traco.pts.length<4)arrasto.o.traco.pts.push(arrasto.o.traco.pts[0]+.5,arrasto.o.traco.pts[1]);arrasto=null;mudou=true;painel();desenhar()};
palco.addEventListener('pointerup',soltar);palco.addEventListener('pointercancel',soltar);
function ajustarPalco(){const b=$('palcoBox').getBoundingClientRect(),k=Math.min((b.width-24)/P.largura,(b.height-24)/P.altura);palco.width=P.largura;palco.height=P.altura;palco.style.width=P.largura*k+'px';palco.style.height=P.altura*k+'px';desenhar()}
addEventListener('resize',ajustarPalco);

/* ---------- linha do tempo ---------- */
const tl=$('tl'),tc=tl.getContext('2d'),NOME=150,LIN=18,REGUA=20;let linhas=[];
const zoom=()=>+$('tlZoom').value,inicioTL=()=>+$('tlRolo').value,xDe=q=>NOME+(q-inicioTL())*zoom(),qDe=x=>Math.max(0,Math.round((x-NOME)/zoom()+inicioTL()));
const nomeProp=(o,p)=>p.startsWith('p:')?p.slice(2).replace('_e',' esq.').replace('_d',' dir.'):{x:'posição X',y:'posição Y',rot:'giro',esc:'escala',opac:'opacidade',esp:'espelho',olhos:'olhos',boca:'boca',sorriso:'sorriso',sobr:'sobrancelhas'}[p]||p;
function desenharTL(){const r=tl.getBoundingClientRect(),dpr=devicePixelRatio||1;if(tl.width!==Math.round(r.width*dpr)||tl.height!==Math.round(r.height*dpr)){tl.width=Math.round(r.width*dpr);tl.height=Math.round(r.height*dpr)}tc.setTransform(dpr,0,0,dpr,0,0);const W=r.width,H=190,cn=cena(),z=zoom();
 const fim=Math.max(cn.duracao,...cn.objetos.map(N.ultimoQuadro))+fps();$('tlRolo').max=Math.max(0,fim-Math.floor((W-NOME)/z));
 linhas=[];for(const o of[...cn.objetos].reverse()){linhas.push({o,prop:null});if(o.id===sel)for(const p of Object.keys(o.trilhas).sort())linhas.push({o,prop:p})}
 tc.fillStyle='#141824';tc.fillRect(0,0,W,H);tc.fillStyle='#1c2233';tc.fillRect(NOME,REGUA,Math.max(0,xDe(cn.duracao)-NOME),H);
 tc.font='11px system-ui';tc.textBaseline='middle';for(let q=Math.ceil(inicioTL()/fps())*fps();xDe(q)<W;q+=fps()){tc.fillStyle='#2b3248';tc.fillRect(xDe(q),REGUA,1,H);tc.fillStyle='#9aa4bf';tc.fillText((q/fps())+'s',xDe(q)+3,10)}
 if(z>=6)for(let q=inicioTL();xDe(q)<W;q++){tc.fillStyle='#3a4360';tc.fillRect(xDe(q),REGUA-4,1,4)}
 linhas.forEach((l,i)=>{const y=REGUA+i*LIN;if(y>H)return;if(l.o.id===sel&&!l.prop){tc.fillStyle='#2a2f45';tc.fillRect(0,y,W,LIN)}tc.fillStyle=l.prop?'#9aa4bf':'#e9ecf5';tc.fillText((l.prop?'   '+nomeProp(l.o,l.prop):l.o.nome).slice(0,24),6,y+LIN/2);
  const qs=l.prop?l.o.trilhas[l.prop].map(k=>k.f):[...new Set(Object.values(l.o.trilhas).flatMap(t=>t.map(k=>k.f)))];
  for(const q of qs){const x=xDe(q);if(x<NOME-4||x>W)continue;const s=chSel&&chSel.o===l.o.id&&chSel.f===q&&(chSel.prop===l.prop);tc.fillStyle=s?'#ffb84d':l.prop?'#5fd3c6':'#c9d1e6';tc.beginPath();tc.moveTo(x,y+3);tc.lineTo(x+5,y+LIN/2);tc.lineTo(x,y+LIN-3);tc.lineTo(x-5,y+LIN/2);tc.fill()}});
 tc.fillStyle='#ff8080';tc.fillRect(xDe(f),0,2,H);tc.fillStyle='#141824';tc.fillRect(0,0,NOME,REGUA);tc.fillStyle='#9aa4bf';tc.fillText('quadro '+f,6,10);
 const o=obj();$('tlInfo').textContent=o?o.nome+': '+Object.keys(o.trilhas).length+' trilhas':''}
let arrTL=null;
tl.addEventListener('pointerdown',ev=>{const r=tl.getBoundingClientRect(),x=ev.clientX-r.left,y=ev.clientY-r.top,q=qDe(x);tl.setPointerCapture(ev.pointerId);
 const l=y>REGUA?linhas[Math.floor((y-REGUA)/LIN)]:null;if(l&&x<NOME){sel=l.o.id;painel();desenhar();return}
 if(l){const qs=l.prop?l.o.trilhas[l.prop].map(k=>k.f):Object.values(l.o.trilhas).flatMap(t=>t.map(k=>k.f)),perto=qs.find(k=>Math.abs(xDe(k)-x)<=6);
  if(perto!=null){sel=l.o.id;chSel={o:l.o.id,prop:l.prop,f:perto};guardar();arrTL={l,de:perto};f=perto;painel();desenhar();return}}
 chSel=null;arrTL={cabeca:true};f=q;painel();desenhar()});
tl.addEventListener('pointermove',ev=>{if(!arrTL)return;const r=tl.getBoundingClientRect(),q=qDe(ev.clientX-r.left);if(arrTL.cabeca){if(q!==f){f=q;desenhar()}return}
 if(q!==arrTL.de){const{l}=arrTL;if(l.prop)N.moverChave(l.o,l.prop,arrTL.de,q);else for(const p in l.o.trilhas)N.moverChave(l.o,p,arrTL.de,q);arrTL.de=q;chSel.f=q;f=q;desenhar()}});
tl.addEventListener('pointerup',()=>{if(arrTL&&!arrTL.cabeca)painel();arrTL=null});
tl.addEventListener('wheel',ev=>{ev.preventDefault();if(ev.ctrlKey||ev.metaKey){$('tlZoom').value=+$('tlZoom').value+(ev.deltaY<0?1:-1)}else $('tlRolo').value=+$('tlRolo').value+Math.sign(ev.deltaY+ev.deltaX)*Math.max(1,Math.round(40/zoom()));desenharTL()},{passive:false});
$('tlZoom').oninput=$('tlRolo').oninput=desenharTL;

/* ---------- tocar ---------- */
let audioEl=null,t0=0,f0=0;
function tocar(){if(tocando)return parar();tocando=true;$('bPlay').textContent='⏸';if(f>=cena().duracao-1)f=0;t0=performance.now();f0=f;const a=cena().audio&&P.recursos[cena().audio];if(a){audioEl=new Audio(a);audioEl.currentTime=f/fps();audioEl.play().catch(()=>{})}window.__aoTocar&&window.__aoTocar(f/fps());requestAnimationFrame(passo)}
function passo(t){if(!tocando)return;let q=f0+Math.floor((t-t0)/1000*fps());if(q>=cena().duracao){if($('laco').checked){f0=0;t0=t;q=0;if(audioEl){audioEl.currentTime=0;audioEl.play().catch(()=>{})}}else{f=cena().duracao-1;parar();return}}if(q!==f){f=q;desenhar()}requestAnimationFrame(passo)}
function parar(){tocando=false;window.__aoParar&&window.__aoParar();$('bPlay').textContent='▶';if(audioEl){audioEl.pause();audioEl=null}desenhar()}
const irPara=q=>{if(tocando)parar();f=Math.max(0,q);painel();desenhar()};

/* ---------- painel ---------- */
const PROPS_UI=['x','y','rot','esc','opac'];
function painel(){const o=obj(),cn=cena();$('pNome').value=P.nome;$('pTam').value=P.largura+'x'+P.altura;$('pFps').value=P.fps;$('cDur').value=+(cn.duracao/fps()).toFixed(2);$('cFundo').value=cn.fundo;
 $('cenaSel').replaceChildren(...P.cenas.map((c,i)=>el('option',c.nome,{value:i,selected:i===ci})));
 $('objVazio').hidden=!!o;$('objCampos').hidden=!o;$('secBoneco').hidden=!o||o.tipo!=='boneco';
 if(o){const e=N.estado(o,f);$('oNome').value=o.nome;for(const k of PROPS_UI){const i=$('o_'+k);if(document.activeElement!==i)i.value=Math.round(e[k]*100)/100;i.style.borderColor=o.trilhas[k]?(o.trilhas[k].some(c=>c.f===f)?'#ffb84d':'#5fd3c6'):''}$('o_esp').checked=e.esp<0;
  const x=$('oExtra');x.replaceChildren();const campo=(rot,inp)=>{x.append(el('span',rot),inp)};
  if(o.tipo==='forma'){campo('Largura',num(o.forma.w,v=>o.forma.w=v));campo('Altura',num(o.forma.h,v=>o.forma.h=v));campo('Cor',cor(o.forma.cor,v=>o.forma.cor=v));campo('Borda',num(o.forma.borda||0,v=>o.forma.borda=v))}
  if(o.tipo==='texto'){const t=el('textarea');t.value=o.texto.t;t.rows=2;t.onchange=()=>{guardar();o.texto.t=t.value;desenhar()};campo('Texto',t);campo('Tamanho',num(o.texto.tam,v=>o.texto.tam=v));campo('Cor',cor(o.texto.cor,v=>o.texto.cor=v))}
  if(o.tipo==='imagem'){campo('Largura',num(o.img.w,v=>o.img.w=v));campo('Altura',num(o.img.h,v=>o.img.h=v))}
  if(o.tipo==='traco'){campo('Cor',cor(o.traco.cor,v=>o.traco.cor=v));campo('Espessura',num(o.traco.esp,v=>o.traco.esp=v))}
  if(o.tipo==='boneco'){if(!N.parte(o,parteSel))parteSel=o.partes[0]?.id;$('bParte').replaceChildren(...o.partes.map(p=>el('option',p.id,{value:p.id,selected:p.id===parteSel})));const p=N.parte(o,parteSel);
   if(p){if(document.activeElement!==$('bRot'))$('bRot').value=e.partes[p.id];$('bCor').value=p.desenho.cor||'#000000';$('bLarg').value=p.desenho.w}for(const k of['olhos','boca','sorriso','sobr'])$('o_'+k).value=Math.round((e[k]??0)*100)/100;
   $('poseLista').replaceChildren(...P.poses.map((ps,i)=>{const d=el('div');d.append(el('span',ps.nome),botao('Aplicar',()=>{guardar();aviso(N.aplicarPose(o,f,ps.pose)+' partes posadas');painel();desenhar()}),botao('Espelhada',()=>{guardar();N.aplicarPose(o,f,N.poseEspelhada(ps.pose));painel();desenhar()}),botao('×',()=>{guardar();P.poses.splice(i,1);painel()}));return d}))}}
 if(chSel){const co=cn.objetos.find(x=>x.id===chSel.o),k=co&&chSel.prop&&co.trilhas[chSel.prop]?.find(k=>k.f===chSel.f);$('chInfo').textContent=co?co.nome+(chSel.prop?' · '+nomeProp(co,chSel.prop)+' = '+(k?k.v:''):' · todas as trilhas')+' no quadro '+chSel.f:'';if(k)$('chEase').value=k.e||'suave'}else $('chInfo').textContent='Nenhuma. Clique num losango na linha do tempo.';
 $('bDesf').disabled=!pilha.length;$('bRef').disabled=!refazer.length}
const num=(v,fn)=>{const i=el('input',null,{type:'number',value:v});i.onchange=()=>{const n=+i.value;if(!Number.isFinite(n))return;guardar();fn(n);desenhar()};return i};
const cor=(v,fn)=>{const i=el('input',null,{type:'color',value:v});i.oninput=()=>{fn(i.value);desenhar()};i.onchange=()=>{mudou=true};i.onfocus=()=>guardar();return i};
const botao=(t,fn)=>{const b=el('button',t);b.onclick=fn;return b};
for(const k of PROPS_UI)$('o_'+k).onchange=()=>{const o=obj(),v=+$('o_'+k).value;if(!o||!Number.isFinite(v))return;guardar();N.definir(o,k,f,v,$('autoCh').checked);painel();desenhar()};
for(const k of['olhos','boca','sorriso','sobr'])$('o_'+k).onchange=()=>{const o=obj(),v=+$('o_'+k).value;if(!o||!Number.isFinite(v))return;guardar();N.definir(o,k,f,Math.max(k==='sorriso'||k==='sobr'?-1:0,Math.min(1,v)),$('autoCh').checked);painel();desenhar()};
$('o_esp').onchange=()=>{const o=obj();if(!o)return;guardar();const v=$('o_esp').checked?-1:1;if(o.trilhas.esp||$('autoCh').checked)N.chave(o,'esp',f,v,'degrau');else o.base.esp=v;painel();desenhar()};
$('oNome').onchange=()=>{const o=obj();if(!o)return;guardar();o.nome=$('oNome').value.trim().slice(0,40)||o.nome;painel();desenhar()};
$('bParte').onchange=()=>{parteSel=$('bParte').value;painel();desenhar()};
$('bRot').onchange=()=>{const o=obj(),v=+$('bRot').value;if(!o||!parteSel||!Number.isFinite(v))return;guardar();N.definir(o,'p:'+parteSel,f,v,$('autoCh').checked);painel();desenhar()};
$('bCor').onfocus=()=>guardar();$('bCor').oninput=()=>{const p=obj()&&N.parte(obj(),parteSel);if(p){p.desenho.cor=$('bCor').value;desenhar()}};
$('bLarg').onchange=()=>{const p=obj()&&N.parte(obj(),parteSel),v=+$('bLarg').value;if(p&&v>0){guardar();p.desenho.w=v;desenhar()}};
$('bParteOsso').onclick=()=>{const p=obj()&&N.parte(obj(),parteSel);if(!p)return;guardar();p.desenho.tipo=p.id==='cabeca'?'cabeca':p.id.startsWith('mao')?'circulo':'osso';desenhar()};
$('bParteImg').onclick=()=>{if(obj()&&parteSel)$('arqParte').click()};
$('arqParte').onchange=async()=>{const a=$('arqParte').files[0];$('arqParte').value='';const p=obj()&&N.parte(obj(),parteSel);if(!a||!p)return;const id=await recurso(a);if(!id)return;guardar();const i=await carregarImg(id),k=p.comp/i.naturalWidth;Object.assign(p.desenho,{tipo:'imagem',rec:id,ix:0,iw:p.comp,ih:i.naturalHeight*k,iy:-i.naturalHeight*k/2});desenhar();aviso('Imagem presa à parte '+p.id+'. Ela gira com o osso.')};
$('bPose').onclick=()=>{const o=obj();if(!o||o.tipo!=='boneco')return;guardar();P.poses.push({nome:$('poseNome').value.trim().slice(0,30)||'Pose '+(P.poses.length+1),pose:N.pose(o,f)});$('poseNome').value='';painel()};
$('bChave').onclick=()=>{const o=obj();if(!o)return;guardar();const e=N.estado(o,f);for(const k of PROPS_UI)N.chave(o,k,f,e[k]);if(o.tipo==='boneco'){for(const p of o.partes)N.chave(o,'p:'+p.id,f,e.partes[p.id]);N.chave(o,'olhos',f,e.olhos);N.chave(o,'boca',f,e.boca)}painel();desenhar()};
$('chEase').onchange=()=>{if(!chSel)return;const o=cena().objetos.find(x=>x.id===chSel.o);if(!o)return;guardar();for(const p of chSel.prop?[chSel.prop]:Object.keys(o.trilhas)){const k=o.trilhas[p]?.find(k=>k.f===chSel.f);if(k)k.e=$('chEase').value}desenhar()};
$('bChDel').onclick=()=>apagarChave();
function apagarChave(){if(!chSel)return;const o=cena().objetos.find(x=>x.id===chSel.o);if(!o)return;guardar();for(const p of chSel.prop?[chSel.prop]:Object.keys(o.trilhas))N.tirar(o,p,chSel.f);chSel=null;painel();desenhar()}
const mexer=d=>{const l=cena().objetos,i=l.findIndex(o=>o.id===sel),j=i+d;if(i<0||j<0||j>=l.length)return;guardar();[l[i],l[j]]=[l[j],l[i]];desenhar()};
$('bSobe').onclick=()=>mexer(1);$('bDesce').onclick=()=>mexer(-1);
$('bDup').onclick=()=>{const o=obj();if(!o)return;guardar();const c=JSON.parse(JSON.stringify(o));c.id=N.uid();c.nome=o.nome+' 2';c.base.x+=40;for(const k of c.trilhas.x||[])k.v+=40;cena().objetos.push(c);sel=c.id;painel();desenhar()};
$('bDel').onclick=()=>{const o=obj();if(!o)return;guardar();cena().objetos=cena().objetos.filter(x=>x!==o);sel=null;painel();desenhar()};

/* ---------- adicionar ---------- */
const novo=o=>{guardar();o.base.x=P.largura/2;o.base.y=P.altura/2;cena().objetos.push(o);sel=o.id;ferramenta('sel');painel();desenhar()};
$('aBoneco').onclick=()=>{const n=cena().objetos.filter(o=>o.tipo==='boneco').length,nomes=['Ana','Beto','Caio','Duda','Eva','Fábio'],o=N.pessoa(nomes[n%6]+(n>=6?' '+(n+1):''),n%2?{roupa:'#c0504d',fundo:'#93403e'}:{});novo(o);o.base.y=P.altura-N.alturaPerna-40;desenhar()};
$('aRet').onclick=()=>novo(N.objeto('forma','Retângulo',{forma:{tipo:'ret',w:220,h:140,cor:'#7fb069'}}));
$('aElip').onclick=()=>novo(N.objeto('forma','Elipse',{forma:{tipo:'elipse',w:180,h:180,cor:'#f2c14e'}}));
$('aTexto').onclick=()=>novo(N.objeto('texto','Texto',{texto:{t:'Texto',tam:64,cor:'#222222'}}));
$('aImg').onclick=()=>$('arqImg').click();$('aAudio').onclick=()=>$('arqAudio').click();
const lerURL=a=>new Promise((ok,erro)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>erro(r.error);r.readAsDataURL(a)});
async function recurso(a,limite=15){if(a.size>limite*2**20){aviso('Arquivo maior que '+limite+' MB.');return null}const u=await lerURL(a);if(!/^data:(image\/(png|jpeg|gif|webp)|audio\/[\w.+-]+);base64,/.test(u)){aviso('Formato não aceito.');return null}const id='r'+N.uid();P.recursos[id]=u;return id}
const carregarImg=id=>new Promise(ok=>{const i=new Image();i.onload=()=>ok(i);i.src=P.recursos[id]});
$('arqImg').onchange=async()=>{const a=$('arqImg').files[0];$('arqImg').value='';if(!a)return;const id=await recurso(a);if(!id)return;const i=await carregarImg(id),k=Math.min(1,P.largura*.6/i.naturalWidth,P.altura*.6/i.naturalHeight);novo(N.objeto('imagem',a.name.replace(/\.\w+$/,'').slice(0,30),{img:{rec:id,w:Math.round(i.naturalWidth*k),h:Math.round(i.naturalHeight*k)}}))};
$('arqAudio').onchange=async()=>{const a=$('arqAudio').files[0];$('arqAudio').value='';if(!a)return;const id=await recurso(a,40);if(!id)return;guardar();cena().audio=id;try{const v=await analisarAudio(id);const s=Math.ceil(v.length);if(s>cena().duracao)cena().duracao=s;aviso('Áudio carregado ('+(s/fps()).toFixed(1)+' s). Para a boca acompanhar: selecione o boneco e peça "falar".')}catch(e){aviso('Não consegui ler o áudio: '+e.message)}painel();desenhar()};
async function analisarAudio(id){if(volumes.has(id+'@'+fps()))return volumes.get(id+'@'+fps());const b=await(await fetch(P.recursos[id])).arrayBuffer(),ac=new(window.AudioContext||window.webkitAudioContext)(),buf=await ac.decodeAudioData(b);ac.close();const v=N.volumes(buf.getChannelData(0),buf.sampleRate,fps());volumes.set(id+'@'+fps(),v);return v}

/* ---------- ferramentas e cenas ---------- */
function ferramenta(t){ferr=t;$('tSel').classList.toggle('on',t==='sel');$('tPincel').classList.toggle('on',t==='pincel');palco.style.cursor=t==='pincel'?'crosshair':'default';if(t==='pincel'&&!$('pincelCor')){const box=el('div',null,{className:'lin'});box.append(el('input',null,{type:'color',id:'pincelCor',value:'#222222',title:'Cor do pincel'}),el('input',null,{type:'number',id:'pincelEsp',value:6,min:1,title:'Espessura'}));$('ferr').append(box)}}
$('tSel').onclick=()=>ferramenta('sel');$('tPincel').onclick=()=>ferramenta('pincel');
$('cenaSel').onchange=()=>{ci=+$('cenaSel').value;sel=null;chSel=null;f=0;painel();desenhar()};
$('bCenaMais').onclick=()=>{guardar();P.cenas.push(N.cena('Cena '+(P.cenas.length+1)));ci=P.cenas.length-1;sel=null;f=0;painel();desenhar()};
$('bCenaDup').onclick=()=>{guardar();const c=JSON.parse(JSON.stringify(cena()));c.id=N.uid();c.nome+=' (cópia)';for(const o of c.objetos)o.id=N.uid();P.cenas.splice(ci+1,0,c);ci++;sel=null;painel();desenhar()};
$('bCenaRen').onclick=()=>{const n=prompt('Nome da cena',cena().nome);if(n&&n.trim()){guardar();cena().nome=n.trim().slice(0,40);painel()}};
$('bCenaDel').onclick=()=>{if(P.cenas.length<2)return aviso('O projeto precisa de pelo menos uma cena.');if(!confirm('Apagar a cena "'+cena().nome+'"? Dá para desfazer.'))return;guardar();P.cenas.splice(ci,1);ci=Math.max(0,ci-1);sel=null;painel();desenhar()};
$('pNome').onchange=()=>{guardar();P.nome=$('pNome').value.trim().slice(0,60)||'Animação'};
$('pTam').onchange=()=>{guardar();const[w,h]=$('pTam').value.split('x').map(Number);P.largura=w;P.altura=h;ajustarPalco()};
$('pFps').onchange=()=>{guardar();const n=+$('pFps').value,k=n/P.fps;for(const c of P.cenas){c.duracao=Math.round(c.duracao*k);for(const o of c.objetos)for(const p in o.trilhas){const m=new Map();for(const ch of o.trilhas[p]){ch.f=Math.round(ch.f*k);m.set(ch.f,ch)}o.trilhas[p]=[...m.values()]}}P.fps=n;f=Math.round(f*k);painel();desenhar();aviso('Chaves reposicionadas para '+n+' quadros/s.')};
$('cDur').onchange=()=>{const v=+$('cDur').value;if(v>0){guardar();cena().duracao=Math.round(v*fps());desenhar()}};
$('cFundo').onfocus=()=>guardar();$('cFundo').oninput=()=>{cena().fundo=$('cFundo').value;desenhar()};
$('bAbrirEsp').onclick=()=>{const n=+prompt('Quantos quadros inserir a partir do quadro '+f+'?','12');if(!(n>0))return;guardar();for(const o of cena().objetos)N.deslocar(o,f,Math.round(n));cena().duracao+=Math.round(n);desenhar()};
$('bFecharEsp').onclick=()=>{const n=+prompt('Quantos quadros remover a partir do quadro '+f+'? Chaves dentro do trecho são apagadas.','12');if(!(n>0))return;guardar();const m=Math.round(n);for(const o of cena().objetos){for(const p in o.trilhas)o.trilhas[p]=o.trilhas[p].filter(k=>k.f<f||k.f>=f+m);for(const p in o.trilhas)if(!o.trilhas[p].length)delete o.trilhas[p];N.deslocar(o,f+m,-m)}cena().duracao=Math.max(fps(),cena().duracao-m);desenhar()};

/* ---------- assistente ---------- */
function mostrarComandos(r){pendentes=r.comandos;const l=$('cmdPrev');l.replaceChildren(...r.comandos.map(c=>el('div',`${c.nome}: ${c.acao==='expressao'?'fica '+c.expressao:c.acao} do quadro ${c.inicio} por ${c.duracao} (${(c.duracao/fps()).toFixed(1)} s)`+(c.acao==='andar'?`, ${c.dist} px`+(c.esquerda?' para a esquerda':c.esquerda===false?' para a direita':''):''))),...r.erros.map(e=>el('div','⚠ '+e)));$('bCmdOk').hidden=!pendentes.length}
$('bCmd').onclick=()=>{const t=$('cmd').value.trim();if(!t)return;mostrarComandos(N.lerComandos(t,cena(),{fps:fps(),selecionado:obj()?.tipo==='boneco'?obj():null,inicio:f}))};
$('bCmdOk').onclick=async()=>{if(!pendentes.length)return;guardar();const ok=[];try{const v=cena().audio&&pendentes.some(c=>c.acao==='falar')?await analisarAudio(cena().audio):undefined;for(const c of pendentes)ok.push(N.executar(c,cena(),{fps:fps(),volumes:v,largura:P.largura,altura:P.altura}))}catch(e){desfazer();aviso('Nada aplicado: '+e.message,5000);return}pendentes=[];$('bCmdOk').hidden=true;$('cmdPrev').replaceChildren(el('div','Feito: '+ok.join('; ')+'. Ctrl+Z desfaz.'));painel();desenhar()};
$('bIA').onclick=async()=>{const t=$('cmd').value.trim();if(!t)return;const b=$('bIA');b.disabled=true;b.textContent='Pensando…';
 try{const base='http://127.0.0.1:11434',tags=await fetch(base+'/api/tags').then(r=>r.json()).catch(()=>{throw Error('o Ollama não está aberto neste aparelho; use "Entender (sem IA)"')}),m=(tags.models||[]).map(x=>x.name);if(!m.length)throw Error('nenhum modelo instalado no Ollama');
  const nome=m.find(x=>/qwen2\.5-coder:7b/.test(x))||m.find(x=>/qwen|gemma|llama/.test(x))||m[0],bon=cena().objetos.filter(o=>o.tipo==='boneco').map(o=>o.nome);
  const pr=`Você converte pedidos de animação em comandos JSON. Responda só com um array JSON.\nAções: andar(dist px, esquerda true/false), acenar, pular(altura px), piscar, mover(dx,dy px), virar, falar, expressao(expressao: feliz, triste, brava, surpresa ou neutra), correr(dist px), voar(dist px, altura px), pousar, magia(objeto: nome do objeto que levita, opcional; só para quem tem chifre), camera(zoom número, ou tremor true; nome Câmera).\nCada item: {"acao":..,"nome":boneco,"inicio":quadro,"duracao":quadros,...}. ${fps()} quadros por segundo. Quadro atual: ${f}. Bonecos: ${bon.join(', ')||'nenhum'}.\nAções em sequência começam quando a anterior termina.\nPedido: ${t}`;
  const r=await fetch(base+'/api/generate',{method:'POST',body:JSON.stringify({model:nome,prompt:pr,stream:false,format:'json',options:{temperature:0}})}).then(r=>r.json()),txt=r.response||'';let j=JSON.parse(txt);if(!Array.isArray(j))j=j.comandos||j.commands||Object.values(j).find(Array.isArray)||[j];
  mostrarComandos({comandos:N.validarComandos(j,cena(),fps()),erros:['Sugerido por '+nome+'. Confira antes de aplicar.']})}catch(e){mostrarComandos({comandos:[],erros:[e.message]})}finally{b.disabled=false;b.textContent='Pedir à IA local'}};

/* ---------- arquivo e salvamento automático ---------- */
const baixar=(blob,nome)=>{const a=el('a',null,{href:URL.createObjectURL(blob),download:nome});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000)};
const nomeArq=()=>(P.nome||'animacao').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\w\- ]+/g,'').trim().replace(/\s+/g,'-')||'animacao';
$('bSalvar').onclick=()=>{baixar(new Blob([N.salvar(P)],{type:'application/json'}),nomeArq()+'.estudio2d.json');$('salvoEm').textContent='Arquivo baixado às '+new Date().toLocaleTimeString().slice(0,5)};
$('bAbrir').onclick=()=>$('arqProj').click();
$('arqProj').onchange=async()=>{const a=$('arqProj').files[0];$('arqProj').value='';if(!a)return;try{const p=N.abrir(await a.text());guardar();P=p;ci=0;f=0;sel=null;imgs.clear();tudo();aviso('Aberto: '+P.nome)}catch(e){aviso('Não abri: '+e.message,5000)}};
$('bNovo').onclick=()=>{if(!confirm('Começar um projeto novo? O atual continua no salvamento automático até o próximo salvamento, e Ctrl+Z volta.'))return;guardar();const r=P.recursos;P=N.projeto();P.recursos=r;ci=0;f=0;sel=null;tudo()};
const BD=()=>new Promise((ok,erro)=>{const r=indexedDB.open('estudio2d',1);r.onupgradeneeded=()=>r.result.createObjectStore('p');r.onsuccess=()=>ok(r.result);r.onerror=()=>erro(r.error)});
const bdPor=async(k,v)=>{const d=await BD();await new Promise((ok,erro)=>{const t=d.transaction('p','readwrite');t.objectStore('p').put(v,k);t.oncomplete=ok;t.onerror=()=>erro(t.error)});d.close()};
const bdLer=async k=>{const d=await BD(),v=await new Promise((ok,erro)=>{const r=d.transaction('p').objectStore('p').get(k);r.onsuccess=()=>ok(r.result);r.onerror=()=>erro(r.error)});d.close();return v};
const autoSalvar=async()=>{if(!mudou||arrasto)return;mudou=false;try{await bdPor('auto',{quando:Date.now(),texto:N.salvar(P)});$('salvoEm').textContent='Salvo automaticamente às '+new Date().toLocaleTimeString().slice(0,5)}catch(e){$('salvoEm').textContent='Salvamento automático indisponível neste navegador: use Salvar'}};setInterval(autoSalvar,3000);addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')autoSalvar()});addEventListener('pagehide',autoSalvar);

/* ---------- exportar vídeo (tempo real: um minuto de animação leva um minuto) ---------- */
$('bExport').onclick=async()=>{if(!window.MediaRecorder)return aviso('Este navegador não grava vídeo.');const tipos=['video/mp4;codecs=avc1.640028,mp4a.40.2','video/mp4;codecs=avc1,mp4a.40.2','video/mp4;codecs=avc1','video/mp4','video/webm;codecs=vp9','video/webm'],tipo=tipos.find(t=>MediaRecorder.isTypeSupported(t));if(!tipo)return aviso('Nenhum formato de vídeo disponível.');
 const todas=P.cenas.length>1&&confirm('Exportar todas as '+P.cenas.length+' cenas em sequência? (Cancelar = só a cena atual)'),lista=todas?P.cenas:[cena()],total=lista.reduce((s,c)=>s+c.duracao,0);
 if(tocando)parar();const tela=el('canvas',null,{width:P.largura,height:P.altura}),c2=tela.getContext('2d'),st=tela.captureStream(fps()),ac=new(window.AudioContext||window.webkitAudioContext)(),dest=ac.createMediaStreamDestination();
 const faixas=[...st.getVideoTracks()];const temAudio=lista.some(c=>(c.audio&&P.recursos[c.audio])||(c.faixas||[]).some(x=>P.recursos[x.rec]&&!x.mudo));if(temAudio)faixas.push(...dest.stream.getAudioTracks());
 const rec=new MediaRecorder(new MediaStream(faixas),{mimeType:tipo,videoBitsPerSecond:P.largura*P.altura>1.5e6?12e6:6e6,audioBitsPerSecond:192000}),partes=[];rec.ondataavailable=e=>e.data.size&&partes.push(e.data);
 let cancelar=false;const prog=el('p','Preparando…'),bc=botao('Cancelar',()=>{cancelar=true});caixa([el('h3','Exportando vídeo'),prog,el('p','Mantenha esta aba visível: o navegador grava em tempo real.',{className:'s'}),bc]);
 const bufs={};for(const c of lista)if(c.audio&&P.recursos[c.audio]&&!bufs[c.audio]){try{bufs[c.audio]=await ac.decodeAudioData(await(await fetch(P.recursos[c.audio])).arrayBuffer())}catch(e){}}
 for(const c of lista)for(const x of c.faixas||[])if(P.recursos[x.rec]&&!bufs[x.rec]){try{bufs[x.rec]=await ac.decodeAudioData(await(await fetch(P.recursos[x.rec])).arrayBuffer())}catch(e){}}
 rec.start(1000);let feito=0;const t0=performance.now(),dt=1000/fps();
 for(const c of lista){if(cancelar)break;let fonte=null;if(bufs[c.audio]){fonte=ac.createBufferSource();fonte.buffer=bufs[c.audio];fonte.connect(dest);fonte.start()}
  const extras=[];for(const x of c.faixas||[])if(!x.mudo&&x.vol>0&&bufs[x.rec]){const s2=ac.createBufferSource(),gn=ac.createGain();gn.gain.value=x.vol;s2.buffer=bufs[x.rec];s2.connect(gn).connect(dest);s2.start(ac.currentTime+Math.max(0,x.ini));extras.push(s2)}
  for(let q=0;q<c.duracao&&!cancelar;q++){desenharCena(c2,c,q);feito++;if(feito%fps()===0)prog.textContent=`${Math.round(feito/total*100)}% (${(feito/fps()).toFixed(0)} de ${(total/fps()).toFixed(0)} s)`;const alvo=t0+feito*dt,espera=alvo-performance.now();if(espera>0)await new Promise(r=>setTimeout(r,espera))}
  if(fonte)try{fonte.stop()}catch(e){}for(const s2 of extras)try{s2.stop()}catch(e){}}
 await new Promise(r=>{rec.onstop=r;rec.stop()});ac.close();const atraso=performance.now()-t0-total*dt;
 if(cancelar){$('dlg').close();return aviso('Exportação cancelada.')}baixar(new Blob(partes,{type:tipo.split(';')[0]}),nomeArq()+(tipo.includes('mp4')?'.mp4':'.webm'));
 prog.textContent='Pronto: '+(total/fps()).toFixed(1)+' s de vídeo'+(atraso>500?'. Aviso: o computador atrasou '+(atraso/1000).toFixed(1)+' s; alguns quadros podem ter repetido.':'.');bc.textContent='Fechar';bc.onclick=()=>$('dlg').close()};

/* ---------- teste de desempenho (não mexe no projeto) ---------- */
$('bDesemp').onclick=async()=>{const tela=el('canvas',null,{width:P.largura,height:P.altura}),c2=tela.getContext('2d'),r=[],prog=el('p','Medindo…');caixa([el('h3','Teste de desempenho'),prog]);
 for(const n of[5,20,50,100,200]){const c=N.cena('teste');c.duracao=fps()*4;for(let i=0;i<n;i++){const o=N.pessoa('b'+i);o.base.x=40+(i*97)%(P.largura-80);o.base.y=200+(i*53)%(P.altura-200);o.base.esc=.5;N.gerar.andar(o,0,c.duracao,{dist:200,fps:fps()});N.gerar.piscar(o,0,c.duracao,{fps:fps()});c.objetos.push(o)}
  const t=performance.now();let q=0;while(performance.now()-t<1500){desenharCena(c2,c,q++%c.duracao)}const ms=(performance.now()-t)/q;r.push(`${n} bonecos animados: ${ms.toFixed(1)} ms por quadro (${Math.floor(1000/ms)} quadros/s possíveis)`);prog.textContent=r.join('\n');prog.style.whiteSpace='pre-line';await new Promise(x=>setTimeout(x,50));if(ms>1000/fps()*2)break}
 r.push(`\nPara ${fps()} quadros/s, cada quadro precisa de menos de ${(1000/fps()).toFixed(1)} ms. Medido neste aparelho, agora: ${navigator.hardwareConcurrency||'?'} núcleos lógicos informados pelo navegador.`);prog.textContent=r.join('\n')};

/* ---------- teclado e ajuda ---------- */
addEventListener('keydown',ev=>{const tag=document.activeElement.tagName;if(/INPUT|TEXTAREA|SELECT/.test(tag)&&!(ev.ctrlKey||ev.metaKey))return;const ctl=ev.ctrlKey||ev.metaKey,k=ev.key.toLowerCase();
 if(ctl&&k==='z'){ev.preventDefault();ev.shiftKey?refaz():desfazer()}else if(ctl&&k==='y'){ev.preventDefault();refaz()}else if(ctl&&k==='s'){ev.preventDefault();$('bSalvar').click()}
 else if(ctl&&k==='c'){const o=obj();if(o?.tipo==='boneco'){copia=N.pose(o,f);aviso('Pose copiada')}}else if(ctl&&k==='v'){const o=obj();if(o?.tipo==='boneco'&&copia){guardar();N.aplicarPose(o,f,copia);painel();desenhar()}}
 else if(ctl)return;else if(k===' '){ev.preventDefault();tocar()}else if(k==='arrowright')irPara(f+(ev.shiftKey?fps():1));else if(k==='arrowleft')irPara(f-(ev.shiftKey?fps():1));else if(k==='home')irPara(0);else if(k==='k')$('bChave').click();else if(k==='delete'||k==='backspace'){chSel?apagarChave():$('bDel').click()}else if(k==='v')ferramenta('sel');else if(k==='b')ferramenta('pincel')});
let copia=null;
$('bPlay').onclick=tocar;$('bIni').onclick=()=>irPara(0);$('bAnt').onclick=()=>irPara(f-1);$('bProx').onclick=()=>irPara(f+1);$('qAtual').onchange=()=>irPara(+$('qAtual').value||0);
$('bDesf').onclick=desfazer;$('bRef').onclick=refaz;$('dlgOk').onclick=()=>$('dlg').close();
$('bAjuda').onclick=()=>caixa([el('h3','Como usar'),...['☺ adiciona um boneco articulado. Arraste mãos e pés (círculo vermelho) para posar; arraste braços, pernas, tronco e cabeça para girar; Shift + arrastar move.','Com "Chave automática", toda mudança vira um quadro-chave no quadro atual; o meio-termo entre chaves é calculado. Sem ela, a mudança vale para a cena inteira enquanto a propriedade não tiver chaves.','Linha do tempo: clique para ir a um quadro; arraste losangos para mudar o tempo; a linha do objeto move todas as chaves daquele quadro. Ctrl + roda dá zoom.','Poses: guarde e reaplique (também espelhada). Ctrl+C / Ctrl+V copia a pose de um quadro para outro.','Partes podem receber uma imagem sua (PNG com fundo transparente), que gira junto com o osso: assim o boneco ganha o seu desenho.','Assistente: escreva o que deve acontecer; ele cria as chaves com os mesmos geradores do controle manual, e tudo continua editável.','Atalhos: espaço toca, ← → quadro a quadro (Shift = 1 s), K chave, Delete apaga, Ctrl+Z desfaz, Ctrl+S salva.','O projeto é um arquivo .json; imagens e áudio vão dentro dele. Também há salvamento automático no navegador a cada 15 s.'].map(t=>el('p',t))]);

function tudo(){painel();ajustarPalco()}
(async()=>{try{const a=await bdLer('auto');if(a&&a.texto){P=N.abrir(a.texto);setTimeout(()=>aviso('Seu trabalho foi recuperado (salvo às '+new Date(a.quando).toLocaleTimeString().slice(0,5)+'). Para começar outro, use Novo.',5000),300)}}catch(e){$('salvoEm').textContent='Salvamento automático indisponível neste navegador: use Salvar'}
 if(!P.cenas[0].objetos.length&&!P.poses.length){const o=N.pessoa('Ana');o.base.x=P.largura*.35;o.base.y=P.altura-N.alturaPerna-40;P.cenas[0].objetos.push(o);sel=o.id}tudo()})();
window.__estudio={get P(){return P},get f(){return f},get sel(){return sel},get tocando(){return tocando},get duracao(){return cena().duracao},set sel(v){sel=v;parteSel=null;painel();desenhar()},irPara,desenhar,desenharCena,cena,obj,novo,guardar,painel,aviso,caixa,el,botao,recurso,carregarImg,fps,analisarAudio};
})();
