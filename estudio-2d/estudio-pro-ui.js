/* Estúdio 2D — painel "🚀 Estúdio Pro": tudo do estúdio profissional num só lugar (busca, seções, atalhos para as ferramentas antigas).
   Curvas Bézier, IK, malha, caneta/lápis/pincéis, máscaras e brilho, cebola, faixas de áudio com sincronia labial, clipes,
   episódios, versões, sequência PNG e comandos de pose por texto. Editar no palco usa uma camada transparente por cima (Esc sai). */
(()=>{'use strict';
const N=window.Estudio2D,E=window.__estudio,$=i=>document.getElementById(i);if(!E||!N.novoIK)return;
const {el,aviso}=E,D=Math.PI/180,O=()=>E.sel?E.obj(E.sel):null,fps=()=>E.P.fps||24,cn=()=>E.cena();
const css=document.createElement('style');css.textContent=`
#proBtn{background:linear-gradient(135deg,#7a3cff,#00c8ff);color:#fff;font-weight:700;border:0;border-radius:8px;padding:4px 12px;box-shadow:0 0 12px #00c8ff88}
#proHub{position:fixed;top:44px;right:0;bottom:0;width:min(380px,96vw);z-index:40;background:#0d1020f2;color:#e6ecff;border-left:1px solid #00c8ff66;box-shadow:-6px 0 24px #0008;display:none;flex-direction:column;font-size:13px;backdrop-filter:blur(6px)}
#proHub.on{display:flex}#proHub header{display:flex;gap:6px;align-items:center;padding:8px;background:#161b34;border-bottom:1px solid #00c8ff44}
#proHub h2{margin:0;font-size:15px;flex:1;background:linear-gradient(90deg,#9f7bff,#00e0ff);-webkit-background-clip:text;color:transparent}
#proHub input,#proHub select,#proHub textarea{background:#0a0d1a;color:#e6ecff;border:1px solid #3a4580;border-radius:6px;padding:3px 6px;max-width:100%}
#proHub button{background:#1d2547;color:#e6ecff;border:1px solid #3a4580;border-radius:6px;padding:3px 8px;cursor:pointer;margin:2px}#proHub button:hover{background:#2a3566;border-color:#00c8ff}
#proHub button.p{background:linear-gradient(135deg,#6b3cff,#00a8ff);border:0}
#proCorpo{overflow:auto;padding:6px;flex:1}#proHub details{border:1px solid #2b3360;border-radius:8px;margin:5px 0;background:#121734}
#proHub summary{cursor:pointer;padding:6px 8px;font-weight:600;color:#bfe9ff}#proHub .sec{padding:4px 8px 8px}#proHub label{display:block;margin:3px 0}
#proHub .s{color:#8fa0d8;font-size:11px}#proHub .ok{color:#59e39a}#proHub .li{color:#ffb454}
#proHub canvas{background:#0a0d1a;border:1px solid #3a4580;border-radius:6px}#proOv{position:fixed;z-index:25;pointer-events:none}
@media (pointer:coarse),(max-width:1400px){#proHub button,#proHub input,#proHub select{min-height:36px;font-size:14px}#proHub summary{padding:10px 8px}#proBtn{min-height:36px}}
@media (max-width:900px){#proHub{width:100vw;top:40px}}
body.tech{--c2:#00c8ff}body.tech #palcoBox{background:radial-gradient(circle at 50% 30%,#1b2250,#0a0d1a)}body.tech header,body.tech #ferr{background:#10142b!important;border-color:#00c8ff55!important}
body.tech button:not(#proBtn){border-color:#00c8ff55}body.tech aside{background:#0f1330!important;color:#dfe8ff}`;
document.head.append(css);

/* ---------- camada de edição no palco ---------- */
const pal=$('palco'),ov=el('canvas',null,{id:'proOv'});document.body.append(ov);const oc=ov.getContext('2d');
const M={modo:null,pts:[],cam:null,arr:null,parte:null,cfg:{pincel:'liso',cor:'#7a5cd6',borda:'#222',esp:4,fechar:false,tol:3}};
const aj=()=>{const r=pal.getBoundingClientRect();Object.assign(ov.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});if(ov.width!==E.P.largura||ov.height!==E.P.altura){ov.width=E.P.largura;ov.height=E.P.altura}};
const ptr=ev=>{const r=ov.getBoundingClientRect();return{x:(ev.clientX-r.left)*E.P.largura/r.width,y:(ev.clientY-r.top)*E.P.altura/r.height}};
const sair=(msg)=>{M.modo=null;M.pts=[];M.cam=null;M.arr=null;ov.style.pointerEvents='none';oc.clearRect(0,0,ov.width,ov.height);msg&&aviso(msg,2500);rotuloModo()};
const entrar=(m,dica)=>{M.modo=m;M.pts=[];M.cam=null;M.arr=null;aj();ov.style.pointerEvents='auto';aviso(dica+' (Esc sai)',6000);rotuloModo();laco()};
let rot=null;const rotuloModo=()=>{if(rot)rot.textContent=M.modo?'Modo ativo: '+M.modo+' — Esc para sair':''};
const partePt=(o,e,p,x,y)=>{const m=N.locais(o,e)[p.id],c=Math.cos(m.a),s=Math.sin(m.a),X=m.x+(x*c-y*s)*m.s,Y=m.y+(x*s+y*c)*m.s;return N.paraTela(e,{x:X,y:Y})};
const telaParte=(o,e,p,pt)=>{const l=N.paraLocal(e,pt),m=N.locais(o,e)[p.id],dx=l.x-m.x,dy=l.y-m.y,c=Math.cos(-m.a),s=Math.sin(-m.a);return{x:(dx*c-dy*s)/m.s,y:(dx*s+dy*c)/m.s}};
const ponto=(x,y,cor,r=6)=>{oc.beginPath();oc.arc(x,y,r,0,7);oc.fillStyle=cor;oc.fill();oc.lineWidth=2;oc.strokeStyle='#fff';oc.stroke()};
function laco(){if(!M.modo)return;aj();oc.clearRect(0,0,ov.width,ov.height);const o=O();
 try{if(M.modo==='ik'&&o&&o.iks){const e=N.estado(o,E.f);for(const ik of o.iks){const t=N.paraTela(e,{x:e['ikx:'+ik.nome],y:e['iky:'+ik.nome]});ponto(t.x,t.y,'#ff3c78',9);oc.fillStyle='#fff';oc.font='14px sans-serif';oc.fillText(ik.nome,t.x+12,t.y-8)}}
 else if(M.modo==='caneta'||M.modo==='lapis'){const pts=M.modo==='lapis'?M.pts:null;if(M.modo==='caneta'&&M.cm&&M.cm.nos.length){const c=N.novoCaminho(M.cm.nos,{cor:'none',borda:'#00e0ff',esp:2});oc.save();N.desenharCaminho(oc,{caminho:c},{});oc.restore();M.cm.nos.forEach(n=>{ponto(n.x,n.y,'#00e0ff',5);if(n.bx||n.by){oc.strokeStyle='#ffd24d';oc.beginPath();oc.moveTo(n.x+n.ax,n.y+n.ay);oc.lineTo(n.x+n.bx,n.y+n.by);oc.stroke()}})}
  if(pts&&pts.length>1){oc.strokeStyle='#00e0ff';oc.lineWidth=2;oc.beginPath();oc.moveTo(pts[0][0],pts[0][1]);pts.forEach(q=>oc.lineTo(q[0],q[1]));oc.stroke()}}
 else if(M.modo==='nos'&&o&&o.tipo==='caminho'){const e=N.estado(o,E.f),cm=o.caminho,T=p=>N.paraTela(e,p);oc.strokeStyle='#00e0ff66';cm.nos.forEach(n=>{const a=T({x:n.x,y:n.y}),A=T({x:n.x+(n.ax||0),y:n.y+(n.ay||0)}),B=T({x:n.x+(n.bx||0),y:n.y+(n.by||0)});oc.beginPath();oc.moveTo(A.x,A.y);oc.lineTo(B.x,B.y);oc.stroke();ponto(A.x,A.y,'#ffd24d',4);ponto(B.x,B.y,'#ffd24d',4);ponto(a.x,a.y,'#00e0ff',6)})}
 else if(M.modo==='peso'&&o&&M.parte){const p=N.parte(o,M.parte),d=p&&p.desenho,m=d&&d.malha;if(m&&m.pesos){const e=N.estado(o,E.f),ix=d.ix??0,iy=d.iy??-(d.w/2),iw=d.iw??p.comp,ih=d.ih??d.w,sk=N.pele(p,m,e,ix,iy),n=m.pesos.ossos.indexOf(M.osso);for(let j=0;j<=m.ny;j++)for(let i=0;i<=m.nx;i++){let v=N.vertice(m,i,j,iw,ih,e.pm&&e.pm[p.id]||0,e.pw&&e.pw[p.id]||0,e.t||0);if(sk)v=sk(v,j*(m.nx+1)+i);const t=partePt(o,e,p,ix+v[0],iy+v[1]),w=n>=0?(m.pesos.w[j*(m.nx+1)+i]||[])[n]||0:0;ponto(t.x,t.y,'rgb('+Math.round(255*w)+','+Math.round(80+60*(1-w))+','+Math.round(255*(1-w))+')',4+3*w)}}}
 else if(M.modo==='malha'&&o&&M.parte){const p=N.parte(o,M.parte),d=p&&p.desenho;if(d&&d.malha){const e=N.estado(o,E.f),m=d.malha,ix=d.ix??0,iy=d.iy??-(d.w/2),iw=d.iw??p.comp,ih=d.ih??d.w;for(let j=0;j<=m.ny;j++)for(let i=0;i<=m.nx;i++){const v=N.vertice(m,i,j,iw,ih,e.pm&&e.pm[p.id]||0,e.pw&&e.pw[p.id]||0,e.t||0),t=partePt(o,e,p,ix+v[0],iy+v[1]);ponto(t.x,t.y,'#9fff7a',3.5)}}}}catch(x){}
 requestAnimationFrame(laco)}
const acharAlvo=(pt)=>{const o=O(),e=o&&N.estado(o,E.f);if(!o)return null;
 if(M.modo==='ik'&&o.iks){for(const ik of o.iks){const t=N.paraTela(e,{x:e['ikx:'+ik.nome],y:e['iky:'+ik.nome]});if(Math.hypot(t.x-pt.x,t.y-pt.y)<18)return{tipo:'ik',ik}}}
 if(M.modo==='nos'&&o.tipo==='caminho'){const l=N.paraLocal(e,pt),r=14/Math.max(.05,e.esc),h=N.acharNo(o.caminho,l.x,l.y,r);if(h)return{tipo:'no',...h}}
 if(M.modo==='peso'&&M.parte){const p=N.parte(o,M.parte);return p&&p.desenho&&p.desenho.malha&&p.desenho.malha.pesos?{tipo:'peso',p}:null}
 if(M.modo==='malha'&&M.parte){const p=N.parte(o,M.parte),d=p&&p.desenho;if(d&&d.malha){const m=d.malha,ix=d.ix??0,iy=d.iy??-(d.w/2),iw=d.iw??p.comp,ih=d.ih??d.w;let b=null,bd=14;for(let j=0;j<=m.ny;j++)for(let i=0;i<=m.nx;i++){const v=N.vertice(m,i,j,iw,ih,0,0,0),t=partePt(o,e,p,ix+v[0],iy+v[1]),dd=Math.hypot(t.x-pt.x,t.y-pt.y);if(dd<bd){bd=dd;b={tipo:'vert',i,j,p}}}return b}}return null};
/** pincel de pesos: vértices sob o pincel (na posição já deformada) recebem o peso do osso escolhido; Shift apaga */
const pintaPeso=(o,e,p,pt,apagar)=>{const d=p.desenho,m=d.malha,P=m&&m.pesos;if(!P)return;const n=P.ossos.indexOf(M.osso);if(n<0)return;const ix=d.ix??0,iy=d.iy??-(d.w/2),iw=d.iw??p.comp,ih=d.ih??d.w,sk=N.pele(p,m,e,ix,iy),R=M.raioPeso||30,F=(M.forcaPeso||.35);
 for(let j=0;j<=m.ny;j++)for(let i=0;i<=m.nx;i++){let v=N.vertice(m,i,j,iw,ih,e.pm&&e.pm[p.id]||0,e.pw&&e.pw[p.id]||0,e.t||0);if(sk)v=sk(v,j*(m.nx+1)+i);const t=partePt(o,e,p,ix+v[0],iy+v[1]),dd=Math.hypot(t.x-pt.x,t.y-pt.y);if(dd<R)N.pintarPeso(m,n,i,j,apagar?0:1,F*(1-dd/R*.6))}E.desenhar()};
ov.addEventListener('pointerdown',ev=>{ev.preventDefault();const pt=ptr(ev),o=O();ov.setPointerCapture(ev.pointerId);
 if(M.modo==='caneta'){M.cm=M.cm||N.novoCaminho([],{cor:M.cfg.cor,borda:M.cfg.borda,esp:M.cfg.esp,pincel:M.cfg.pincel});const n={x:pt.x,y:pt.y,ax:0,ay:0,bx:0,by:0};M.cm.nos.push(n);M.arr={tipo:'handle',n};return}
 if(M.modo==='lapis'){M.pts=[[pt.x,pt.y]];M.arr={tipo:'lapis'};return}
 if(!o)return;const a=acharAlvo(pt);if(!a){if(M.modo==='nos'&&o.tipo==='caminho'&&ev.detail>=2){E.guardar();const l=N.paraLocal(N.estado(o,E.f),pt);N.inserirNo(o.caminho,l.x,l.y);E.desenhar()}return}
 E.guardar();M.arr=a;if(a.tipo==='peso'){pintaPeso(o,N.estado(o,E.f),a.p,pt,ev.shiftKey);return}if(a.tipo==='no'&&ev.altKey&&o.caminho.nos.length>2){o.caminho.nos.splice(a.i,1);M.arr=null;E.desenhar()}else if(a.tipo==='no'&&ev.shiftKey){const n=o.caminho.nos[a.i],V=o.caminho.nos;N.suavizarNo(n,.25,V[a.i-1]||n,V[a.i+1]||n);M.arr=null;E.desenhar()}});
ov.addEventListener('pointermove',ev=>{if(!M.arr)return;const pt=ptr(ev),o=O(),a=M.arr;
 if(a.tipo==='handle'){const n=a.n;n.bx=pt.x-n.x;n.by=pt.y-n.y;n.ax=-n.bx;n.ay=-n.by;return}
 if(a.tipo==='lapis'){const u=M.pts[M.pts.length-1];if(Math.hypot(pt.x-u[0],pt.y-u[1])>2)M.pts.push([pt.x,pt.y]);return}
 if(!o)return;const e=N.estado(o,E.f);
 if(a.tipo==='ik'){const l=N.paraLocal(e,pt);N.alvoIK(o,a.ik.nome,E.f,Math.round(l.x*10)/10,Math.round(l.y*10)/10,'linear');E.desenhar()}
 else if(a.tipo==='no'){const l=N.paraLocal(e,pt),n=o.caminho.nos[a.i];if(a.k==='no'){n.x=l.x;n.y=l.y}else if(a.k==='a'){n.ax=l.x-n.x;n.ay=l.y-n.y;if(!ev.altKey){n.bx=-n.ax;n.by=-n.ay}}else{n.bx=l.x-n.x;n.by=l.y-n.y;if(!ev.altKey){n.ax=-n.bx;n.ay=-n.by}}E.desenhar()}
 else if(a.tipo==='peso'){pintaPeso(o,e,a.p,pt,ev.shiftKey)}
 else if(a.tipo==='vert'){const d=a.p.desenho,m=d.malha,ix=d.ix??0,iy=d.iy??-(d.w/2),iw=d.iw??a.p.comp,ih=d.ih??d.w,q=telaParte(o,e,a.p,pt),b=N.vertice({...m,d:{}},a.i,a.j,iw,ih,0,0,0);m.d[a.i+','+a.j]=[Math.round((q.x-ix-b[0])*10)/10,Math.round((q.y-iy-b[1])*10)/10];E.desenhar()}});
const fim=()=>{const a=M.arr;M.arr=null;if(!a)return;if(a.tipo==='lapis'&&M.pts.length>2){E.guardar();criarCaminho(N.suavizarPontos(M.pts,M.cfg.tol,M.cfg.fechar));M.pts=[]}};
ov.addEventListener('pointerup',fim);ov.addEventListener('dblclick',()=>{if(M.modo==='caneta')fecharCaneta()});
function recentrar(cm){const b=N.caixaCaminho(cm),cx=b[0]+b[2]/2,cy=b[1]+b[3]/2;cm.nos.forEach(n=>{n.x-=cx;n.y-=cy});return{x:cx,y:cy}}
function criarCaminho(cm){cm.cor=M.cfg.cor;cm.borda=M.cfg.borda;cm.esp=M.cfg.esp;cm.pincel=M.cfg.pincel;if(M.modo==='lapis'&&!M.cfg.fechar)cm.cor='none';const c=recentrar(cm),o=N.objeto('caminho','Desenho '+(cn().objetos.length+1),{caminho:cm});o.base.x=c.x;o.base.y=c.y;E.novo(o);E.desenhar();return o}
function fecharCaneta(){if(M.cm&&M.cm.nos.length>1){E.guardar();M.cm.fechado=M.cfg.fechar;if(!M.cfg.fechar)M.cm.cor='none';const cm=M.cm;M.cm=null;criarCaminho(cm)}else M.cm=null;sair('Desenho criado. Edite os nós com ◇ Editar nós.')}
addEventListener('keydown',ev=>{if(!M.modo)return;if(ev.key==='Escape'){M.cm=null;sair()}else if(ev.key==='Enter'&&M.modo==='caneta'){ev.preventDefault();fecharCaneta()}},true);

/* ---------- painel ---------- */
const hub=el('div',null,{id:'proHub'});hub.innerHTML='<header><h2>🚀 Estúdio Pro</h2><input id="proBusca" placeholder="Buscar ferramenta…" style="width:120px"><button id="proTema" title="Tema tecnológico">◐</button><button id="proFecha" title="Fechar">✕</button></header><div id="proCorpo"></div>';document.body.append(hub);
const corpo=hub.querySelector('#proCorpo'),btn=el('button','🚀 Estúdio Pro',{id:'proBtn',title:'Todas as ferramentas profissionais (Ctrl+K)'});
const hd=document.querySelector('header'),esp=hd.querySelector('.esp');hd.insertBefore(btn,esp);
const abrir=()=>{hub.classList.toggle('on');if(hub.classList.contains('on'))hub.querySelector('#proBusca').focus()};btn.onclick=abrir;hub.querySelector('#proFecha').onclick=()=>hub.classList.remove('on');
addEventListener('keydown',ev=>{if((ev.ctrlKey||ev.metaKey)&&ev.key.toLowerCase()==='k'){ev.preventDefault();abrir()}});
hub.querySelector('#proTema').onclick=()=>{document.body.classList.toggle('tech');try{localStorage.setItem('estudioTech',document.body.classList.contains('tech')?'1':'')}catch(e){}};try{if(localStorage.getItem('estudioTech')==='1')document.body.classList.add('tech')}catch(e){}
rot=el('div',null,{id:'proModo',className:'s',style:'padding:2px 8px;color:#ffd24d'});corpo.before(rot);
hub.querySelector('#proBusca').oninput=ev=>{const q=ev.target.value.toLowerCase();corpo.querySelectorAll('details').forEach(d=>{const t=(d.querySelector('summary').textContent+' '+[...d.querySelectorAll('button,label')].map(x=>x.textContent).join(' ')).toLowerCase().includes(q);d.style.display=t?'':'none';if(q&&t)d.open=true})};
const sec=(tit,fn,aberto)=>{const d=el('details');if(aberto)d.open=true;d.append(el('summary',tit));const b=el('div',null,{className:'sec'});d.append(b);corpo.append(d);fn(b);return d};
const bt=(t,fn,cls,tit)=>{const b=el('button',t,{title:tit||''});if(cls)b.className=cls;b.onclick=async()=>{try{await fn()}catch(e){aviso(String(e.message||e),5000)}};return b};
const lab=(t,c)=>{const l=el('label',t+' ');l.append(c);return l};
const nu=(v,mn,mx,st)=>{const i=el('input');i.type='number';i.value=v;Object.assign(i,{min:mn,max:mx,step:st||1});i.style.width='64px';return i};
const preencher=(s,ops)=>{const v=s.value;s.replaceChildren(...ops.map(([a,b])=>Object.assign(el('option',b),{value:a})));if(ops.some(x=>x[0]===v))s.value=v};
const vivo=(s,fn)=>{s.addEventListener('mousedown',fn);s.addEventListener('focus',fn)};
const sl=(ops,v)=>{const s=el('select');for(const[a,b]of ops)s.append(Object.assign(el('option',b),{value:a}));if(v!=null)s.value=v;return s};
const cor=v=>{const i=el('input');i.type='color';i.value=v;return i};
const exigeBoneco=()=>{const o=O();if(!o||o.tipo!=='boneco')throw Error('Selecione um boneco no palco primeiro.');return o};
const exige=()=>{const o=O();if(!o)throw Error('Selecione um objeto no palco primeiro.');return o};
const feito=()=>{E.desenhar();E.painel&&E.painel()};
const clicaFerr=re=>{const b=[...document.querySelectorAll('#ferr button,header button')].find(x=>re.test((x.title||'')+' '+x.textContent));if(!b)throw Error('Ferramenta não encontrada neste layout.');b.click()};

sec('📍 Comece aqui — onde está cada coisa',b=>{b.innerHTML='<p class="s">Tudo do Estúdio Pro está nesta gaveta (botão 🚀 no topo ou Ctrl+K). Use a busca para achar qualquer ferramenta. Atalhos para o que já existia:</p>';
 for(const[t,re]of[['🧩 Importar FLA/XFL/SWF/SVG/PNG',/Importar puppet/],['📚 Biblioteca MLP',/Biblioteca:/],['🐴 Aba MLP',/MLP/],['✨ Magia',/Magia:/],['📜 Roteiro → cena',/Roteiro/],['🎬 Luz, sombras, profundidade',/Cena: luz/],['🎥 Câmera',/Câmera da cena/],['🌐 Buscar puppets livres',/Buscar puppets/]])b.append(bt(t,()=>clicaFerr(re)));
 b.append(bt('🎞 Exportar vídeo (MP4/WebM)',()=>$('bExport').click(),'p'),bt('💾 Salvar projeto',()=>$('bSalvar').click()),bt('↶ Desfazer',()=>$('bDesf').click()),bt('↷ Refazer',()=>$('bRef').click()));
 b.append(el('p','Atalhos: Espaço toca · K cria chave · Ctrl+Z/Y desfaz/refaz · Ctrl+S salva · Ctrl+K abre esta gaveta · Esc sai do modo de edição. O projeto é salvo sozinho a cada 3 s e há versões em ▸ Projeto.',{className:'s'}))},true);

sec('📈 Curvas de movimento (Bézier, mola, quique)',b=>{const cv=el('canvas');cv.width=cv.height=200;b.append(cv);const g=cv.getContext('2d'),p={x1:.25,y1:.1,x2:.25,y2:1};let arr=null;
 const desenha=()=>{g.clearRect(0,0,200,200);g.strokeStyle='#2b3360';g.strokeRect(20,20,160,160);const X=x=>20+x*160,Y=y=>180-y*160;g.strokeStyle='#ffd24d';g.beginPath();g.moveTo(X(0),Y(0));g.lineTo(X(p.x1),Y(p.y1));g.moveTo(X(1),Y(1));g.lineTo(X(p.x2),Y(p.y2));g.stroke();g.strokeStyle='#00e0ff';g.lineWidth=2;g.beginPath();const f=N.bezierCurva(p.x1,p.y1,p.x2,p.y2);for(let i=0;i<=60;i++){const t=i/60;i?g.lineTo(X(t),Y(f(t))):g.moveTo(X(t),Y(f(t)))}g.stroke();g.lineWidth=1;for(const[x,y]of[[p.x1,p.y1],[p.x2,p.y2]]){g.fillStyle='#ff3c78';g.beginPath();g.arc(X(x),Y(y),6,0,7);g.fill()}};desenha();
 cv.onpointerdown=ev=>{const r=cv.getBoundingClientRect(),x=(ev.clientX-r.left)*200/r.width,y=(ev.clientY-r.top)*200/r.height,d1=Math.hypot(x-(20+p.x1*160),y-(180-p.y1*160)),d2=Math.hypot(x-(20+p.x2*160),y-(180-p.y2*160));arr=d1<d2?1:2;cv.setPointerCapture(ev.pointerId)};
 cv.onpointermove=ev=>{if(!arr)return;const r=cv.getBoundingClientRect(),x=Math.min(1,Math.max(0,((ev.clientX-r.left)*200/r.width-20)/160)),y=Math.min(2,Math.max(-1,(180-(ev.clientY-r.top)*200/r.height)/160));p['x'+arr]=x;p['y'+arr]=y;desenha()};cv.onpointerup=()=>{arr=null};
 const alvo=sl([['sel','Chave selecionada'],['trilha','Trilha escolhida inteira'],['obj','Todas as trilhas do objeto']],'obj'),pre=sl(N.CURVAS.map(c=>[c,c]),'suave');
 const trilhaSel=sl([],''),atualiza=()=>{const o=O();preencher(trilhaSel,Object.keys(o?o.trilhas:{}).map(k=>[k,k]))};btn.addEventListener('click',atualiza);vivo(trilhaSel,atualiza);
 b.append(lab('Aplicar em',alvo),lab('Trilha',trilhaSel),lab('Predefinição',pre));
 const aplica=nome=>{const o=exige();E.guardar();atualiza();let n=0;const props=alvo.value==='obj'?Object.keys(o.trilhas):alvo.value==='trilha'?[trilhaSel.value]:[];
  if(alvo.value==='sel'){const ch=document.getElementById('chInfo');for(const k in o.trilhas)for(const c of o.trilhas[k])if(c.f===E.f){c.e=nome;n++}}else for(const k of props)n+=N.curvaNasChaves(o,k,nome);aviso(n?n+' chave(s) com a curva '+nome.slice(0,18):'Nenhuma chave aqui (para "Chave selecionada" vá ao quadro da chave).',3500);feito()};
 b.append(bt('Aplicar predefinição',()=>aplica(pre.value)),bt('Aplicar curva desenhada',()=>aplica(N.curvaBz(p.x1,p.y1,p.x2,p.y2)),'p'),el('p','Arraste os pontos rosa. A curva vale entre a chave escolhida e a próxima.',{className:'s'}))});

sec('🦴 Rigging: IK em cadeia e esqueleto',b=>{const rai=sl([],''),pon=sl([],''),nome=el('input');nome.value='mao';nome.style.width='80px';
 const atualiza=()=>{const o=O();const ops=o&&o.tipo==='boneco'?o.partes.map(p=>[p.id,p.id]):[];for(const s of[rai,pon])preencher(s,ops)};btn.addEventListener('click',atualiza);vivo(rai,atualiza);vivo(pon,atualiza);
 b.append(bt('↻ Listar partes',atualiza),lab('Raiz da cadeia (ombro/coxa)',rai),lab('Ponta (mão/pé)',pon),lab('Nome do alvo',nome));
 b.append(bt('Criar IK',()=>{const o=exigeBoneco(),ch=[];let p=N.parte(o,pon.value);while(p){ch.unshift(p.id);if(p.id===rai.value)break;p=N.parte(o,p.pai)}if(ch[0]!==rai.value)throw Error('A ponta precisa descender da raiz.');E.guardar();const e=N.estado(o,E.f),m=N.locais(o,e)[pon.value];const l={x:m.fx,y:m.fy};N.novoIK(o,nome.value||'alvo',ch,l);o.base['ikx:'+nome.value]=l.x;o.base['iky:'+nome.value]=l.y;feito();entrar('ik','Arraste o ponto rosa: o braço/perna segue. Cada arraste cria chave de alvo no quadro atual')},'p'),
  bt('Mover alvos no palco',()=>{exigeBoneco();entrar('ik','Arraste o alvo')}),bt('Ligar/desligar IK',()=>{const o=exigeBoneco();E.guardar();(o.iks||[]).forEach(k=>k.ativo=k.ativo===false);feito()}),bt('Apagar IKs',()=>{const o=exigeBoneco();E.guardar();for(const k of o.iks||[]){delete o.trilhas['ikx:'+k.nome];delete o.trilhas['iky:'+k.nome]}o.iks=[];feito()}));
 b.append(el('p','O IK resolve a cadeia a cada quadro (FABRIK): anime só o alvo. Estica até o limite sem quebrar. Para posar à mão, desligue o IK.',{className:'s'}))});

sec('🕸 Deformação por malha (imagens das partes)',b=>{const pt=sl([],''),nx=nu(6,1,24),flex=nu(0,-90,90),onda=nu(0,0,40);
 const atualiza=()=>{const o=O();preencher(pt,(o&&o.tipo==='boneco'?o.partes.filter(p=>p.desenho&&p.desenho.tipo==='imagem'):[]).map(p=>[p.id,p.id+(p.desenho.malha?' ▦':'')]))};btn.addEventListener('click',atualiza);vivo(pt,atualiza);
 b.append(bt('↻ Partes com imagem',atualiza),lab('Parte',pt),lab('Grade',nx));
 const P=()=>{const o=exigeBoneco(),p=N.parte(o,pt.value);if(!p)throw Error('Escolha uma parte com imagem.');return[o,p]};
 b.append(bt('Criar/trocar malha',()=>{const[o,p]=P();E.guardar();p.desenho.malha=N.novaMalha(+nx.value,+nx.value);feito()},'p'),bt('Remover malha',()=>{const[o,p]=P();E.guardar();delete p.desenho.malha;feito()}),bt('Arrastar vértices no palco',()=>{const[o,p]=P();if(!p.desenho.malha)throw Error('Crie a malha primeiro.');M.parte=p.id;entrar('malha','Arraste os pontos verdes para deformar')}),bt('Zerar vértices',()=>{const[o,p]=P();E.guardar();if(p.desenho.malha)p.desenho.malha.d={};feito()}));
 b.append(lab('Flexão (°)',flex),lab('Onda (px)',onda),bt('Gravar chave de flexão/onda neste quadro',()=>{const[o,p]=P();if(!p.desenho.malha)throw Error('Crie a malha primeiro.');E.guardar();N.chave(o,'pm:'+p.id,E.f,+flex.value,'suave');N.chave(o,'pw:'+p.id,E.f,+onda.value,'suave');feito()},'p'),
  el('p','Flexão curva a parte (rabo, crina, asa); onda ondula (cabelo, bandeira). Ambas viram chaves normais, com curvas.',{className:'s'}));
 /* pesos de esqueleto: a malha acompanha os ossos vizinhos (dobra suave nas articulações) */
 const osso=sl([],''),dur=nu(3,1,8),raio=nu(30,8,120),forca=nu(35,5,100);const ossosDe=()=>{const[o,p]=P();const m=p.desenho.malha;return m&&m.pesos?m.pesos.ossos:[]};
 const atOsso=()=>{try{const L=ossosDe();preencher(osso,L.map(x=>[x,x]))}catch(e){}};btn.addEventListener('click',atOsso);
 b.append(el('p','🦴 Pesos de esqueleto: a imagem acompanha os ossos perto da articulação (joelho, cotovelo, pescoço).',{className:'s'}),lab('Dureza da transição',dur),
  bt('Vincular ao esqueleto (pesos automáticos)',()=>{const[o,p]=P();if(!p.desenho.malha)p.desenho.malha=N.novaMalha(Math.max(6,+nx.value),Math.max(4,Math.round(+nx.value/2)));E.guardar();const r=N.pesosAuto(o,p,{dureza:+dur.value});atOsso();feito();aviso('Pesos criados para '+r.ossos.length+' osso(s): '+r.ossos.join(', ')+'. Gire um osso vizinho para ver a dobra.',6000)},'p'),
  bt('Remover pesos',()=>{const[o,p]=P();E.guardar();N.removerPesos(p.desenho.malha);atOsso();feito()}),
  lab('Osso a pintar',osso),lab('Raio do pincel',raio),lab('Força %',forca),
  bt('Pintar pesos no palco',()=>{const[o,p]=P();const m=p.desenho.malha;if(!m||!m.pesos)throw Error('Vincule ao esqueleto primeiro.');atOsso();M.parte=p.id;M.osso=osso.value||m.pesos.ossos[1]||m.pesos.ossos[0];osso.value=M.osso;M.raioPeso=+raio.value;M.forcaPeso=+forca.value/100;osso.onchange=()=>M.osso=osso.value;raio.oninput=()=>M.raioPeso=+raio.value;forca.oninput=()=>M.forcaPeso=+forca.value/100;entrar('peso','Arraste sobre a malha: azul→vermelho = peso do osso escolhido. Shift apaga')}));
 vivo(osso,atOsso)});

sec('✒ Desenho vetorial (caneta Bézier, lápis, pincéis)',b=>{const c=M.cfg,pin=sl([['liso','Liso'],['cone','Cone (afina nas pontas)'],['tinta','Tinta (varia)'],['spray','Spray']],c.pincel),fi=cor(c.cor),bo=cor(c.borda),es=nu(c.esp,.5,60,.5),tol=nu(c.tol,.5,15,.5),fe=el('input');fe.type='checkbox';
 pin.onchange=()=>c.pincel=pin.value;fi.oninput=()=>c.cor=fi.value;bo.oninput=()=>c.borda=bo.value;es.oninput=()=>c.esp=+es.value;tol.oninput=()=>c.tol=+tol.value;fe.onchange=()=>c.fechar=fe.checked;
 b.append(lab('Pincel',pin),lab('Preenchimento',fi),lab('Contorno',bo),lab('Espessura',es),lab('Suavização do lápis',tol),lab('Forma fechada (preenche)',fe));
 b.append(bt('✒ Caneta Bézier',()=>{M.cm=null;entrar('caneta','Clique = nó; clique e arraste = curva; Enter/duplo clique conclui')},'p'),bt('✎ Lápis (livre → curva suave)',()=>entrar('lapis','Desenhe à mão livre; ao soltar vira Bézier')),bt('◇ Editar nós',()=>{const o=exige();if(o.tipo!=='caminho')throw Error('Selecione um desenho vetorial.');entrar('nos','Arraste nós e alças; Alt+clique apaga; Shift+clique suaviza; duplo clique na curva insere nó')}),
  bt('Aplicar cores ao desenho selecionado',()=>{const o=exige();if(o.tipo!=='caminho')throw Error('Selecione um desenho vetorial.');E.guardar();Object.assign(o.caminho,{cor:c.cor,borda:c.borda,esp:c.esp,pincel:c.pincel});feito()}),
  bt('Degradê no preenchimento',()=>{const o=exige();if(o.tipo!=='caminho')throw Error('Selecione um desenho vetorial.');E.guardar();o.caminho.grad=o.caminho.grad?null:{cor2:c.borda,dx:1,dy:0};feito()}));
 b.append(el('p','Desenhos vetoriais são objetos como os outros: têm posição, rotação, escala, transparência, máscara, brilho e curvas.',{className:'s'}))});

sec('🎭 Máscaras, brilho e sombras',b=>{const ms=sl([],''),inv=el('input'),bc=cor('#99ffff'),bf=nu(.6,0,1,.05);inv.type='checkbox';
 const atualiza=()=>{const o=O();preencher(ms,[['','(sem máscara)'],...cn().objetos.filter(x=>o&&x.id!==o.id&&['forma','caminho','imagem'].includes(x.tipo)).map(x=>[x.id,x.nome])]);if(o&&o.mascaraV)ms.value=o.mascaraV};btn.addEventListener('click',atualiza);vivo(ms,atualiza);
 b.append(bt('↻ Atualizar',atualiza),lab('Recortar o objeto selecionado com',ms),lab('Inverter (furar)',inv),bt('Aplicar máscara',()=>{const o=exige();E.guardar();const antes=o.mascaraV;N.definirMascara(o,ms.value,inv.checked);const m=cn().objetos.find(x=>x.id===ms.value);if(m)m.ehMascara=true;if(antes&&antes!==ms.value){const a=cn().objetos.find(x=>x.id===antes);if(a&&!cn().objetos.some(x=>x.mascaraV===antes))a.ehMascara=false}feito()},'p'),
  el('p','A forma-máscara fica fantasma só durante a edição e some na reprodução/exportação. Ela pode se mover, girar e escalar: o recorte acompanha.',{className:'s'}));
 b.append(lab('Cor do brilho',bc),lab('Força',bf),bt('Brilho (chave neste quadro)',()=>{const o=exige();E.guardar();o.brilhoCor=bc.value;N.chave(o,'brilho',E.f,+bf.value,'suave');feito()}),bt('Tirar brilho',()=>{const o=exige();E.guardar();delete o.trilhas.brilho;o.base.brilho=0;feito()}),
  bt('Sombra projetada ligar/desligar',()=>{const o=exige();E.guardar();o.sombraProj=o.sombraProj?null:{dx:6,dy:8,desfoque:8,cor:'#0007'};feito()}),bt('Pulsar brilho (2 s)',()=>{const o=exige();E.guardar();o.brilhoCor=bc.value;const d=fps();for(let i=0;i<=4;i++)N.chave(o,'brilho',E.f+Math.round(i*d/2),i%2?0:+bf.value||.6,'suave');feito()}))});

sec('🧅 Cebola avançada (onion skin)',b=>{const C=N.cebola,a=nu(C.antes,0,8),d=nu(C.depois,0,8),p=nu(C.passo,1,12),al=nu(C.alfa,.05,.8,.05),t=el('input');t.type='checkbox';t.checked=C.tinta;
 const ap=()=>{C.antes=+a.value;C.depois=+d.value;C.passo=Math.max(1,+p.value);C.alfa=+al.value;C.tinta=t.checked;E.desenhar()};for(const x of[a,d,p,al,t])x.onchange=ap;
 b.append(lab('Antes',a),lab('Depois',d),lab('Passo (quadros)',p),lab('Opacidade',al),lab('Tingir (vermelho antes / azul depois)',t),bt(N.cebola.ativo?'Desligar':'Ligar cebola avançada',function(){C.ativo=!C.ativo;this.textContent=C.ativo?'Desligar':'Ligar cebola avançada';E.desenhar()},'p'),
  el('p','Modo leve no Ally: se o quadro passar de 24 ms a cebola reduz sozinha (1 antes/1 depois, sem tinta).',{className:'s'}))});

sec('🔊 Áudio multifaixa e sincronia labial',b=>{const lista=el('div'),alvo=sl([],'');
 const atualiza=()=>{const c=cn();lista.replaceChildren(...(c.faixas||[]).map(fx=>{const r=el('div',null,{style:'border-bottom:1px solid #2b3360;padding:3px 0'}),v=nu(fx.vol,0,2,.1),i=nu(fx.ini,0,3600,.1),m=el('input');m.type='checkbox';m.checked=fx.mudo;v.oninput=()=>fx.vol=+v.value;i.oninput=()=>fx.ini=+i.value;m.onchange=()=>fx.mudo=m.checked;
  r.append(el('b',fx.nome+' '),el('span','vol '),v,el('span',' início(s) '),i,el('span',' mudo '),m,bt('Boca nesta faixa',()=>sinc(fx)),bt('✕',()=>{E.guardar();c.faixas=c.faixas.filter(x=>x!==fx);atualiza()}));return r}));
  preencher(alvo,c.objetos.filter(o=>o.tipo==='boneco').map(o=>[o.id,o.nome]));const so=E.sel&&c.objetos.find(o=>o.id===E.sel&&o.tipo==='boneco');if(so)alvo.value=E.sel};btn.addEventListener('click',atualiza);
 const sinc=async fx=>{atualiza();const o=cn().objetos.find(x=>x.id===alvo.value);if(!o)throw Error('Escolha o personagem que fala.');aviso('Analisando o áudio…',4000);const vol=await E.analisarAudio(fx.rec);E.guardar();for(const k of(o.trilhas.boca||[]).slice())if(k.f>=Math.round(fx.ini*fps())&&k.f<=Math.round(fx.ini*fps())+vol.length)N.tirar(o,'boca',k.f);const n=N.chavesBoca(o,vol,Math.round(fx.ini*fps()));feito();aviso('Sincronia labial: '+n+' chave(s) de boca em '+o.nome+'. Edite à mão na linha do tempo.',6000)};
 const inp=el('input');inp.type='file';inp.accept='audio/*';inp.hidden=true;b.append(inp);inp.onchange=async()=>{const a=inp.files[0];inp.value='';if(!a)return;if(a.size>25*2**20)return aviso('Áudio maior que 25 MB.');const url=await new Promise(r=>{const fr=new FileReader();fr.onload=()=>r(fr.result);fr.readAsDataURL(a)}),id='aud_'+N.uid();E.P.recursos[id]=url;E.guardar();N.novaFaixa(cn(),a.name.replace(/\.[^.]+$/,'').slice(0,24),id,0);atualiza()};
 b.append(bt('＋ Adicionar faixa de áudio',()=>inp.click(),'p'),lab('Personagem que fala',alvo),lista,el('p','Várias faixas tocam juntas (voz, música, efeitos), cada uma com volume, início e mudo. A sincronia labial lê o volume da faixa e grava chaves de boca editáveis. Exportar vídeo usa o áudio da cena principal.',{className:'s'}));atualiza()});
let ac=null,fontes=[];const bufs=new Map();
window.__aoTocar=async t=>{try{const faixas=N.faixasAtivas(cn());if(!faixas.length)return;ac=ac||new(window.AudioContext||window.webkitAudioContext)();if(ac.state==='suspended')ac.resume();const T0=ac.currentTime;
 for(const fx of faixas){let bf=bufs.get(fx.rec);if(!bf){bf=await ac.decodeAudioData(await(await fetch(E.P.recursos[fx.rec])).arrayBuffer());bufs.set(fx.rec,bf)}if(!E.tocando)return;const s=ac.createBufferSource(),gn=ac.createGain();gn.gain.value=fx.vol;s.buffer=bf;s.connect(gn).connect(ac.destination);const falta=fx.ini-(E.f/fps()-t),off=Math.max(0,E.f/fps()-fx.ini);void falta;s.start(ac.currentTime+Math.max(0,fx.ini-t),off);fontes.push(s)}void T0}catch(e){}};
window.__aoParar=()=>{for(const s of fontes)try{s.stop()}catch(e){}fontes=[]};

sec('🤖 IA: pose, movimento e expressão por texto',b=>{const t=el('textarea');t.rows=3;t.style.width='96%';t.placeholder='Ex.: levantar os dois braços, depois agachar por 2 segundos, depois feliz';const pv=el('div',null,{className:'s'});let pl=[];
 b.append(t,bt('Entender',()=>{pl=N.entenderPoses(t.value);pv.textContent=pl.length?pl.map((p,i)=>(i+1)+'. '+(p.pose||'—')+(p.expressao?' + cara '+p.expressao:'')+' ('+p.dur+' s)').join('  →  '):'Não entendi. Tente: levantar os braços, agachar, pensar, chutar, socar, olhar para cima, empinar, abaixar a cabeça, feliz/triste/brava/surpresa, "por 2 segundos", "depois".'}),
  bt('Aplicar no selecionado (a partir do quadro atual)',()=>{const o=exigeBoneco();if(!pl.length)pl=N.entenderPoses(t.value);if(!pl.length)throw Error('Escreva um comando e clique Entender.');E.guardar();const r=N.aplicarPoses(o,pl,E.f,fps());feito();aviso(r.chaves+' chave(s) criadas até o quadro '+r.fim+'. Tudo editável; Ctrl+Z desfaz.',5000)},'p'),bt('🧠 IA local (Ollama): entender frase livre',async()=>{const txt=t.value.trim();if(!txt)throw Error('Escreva o que o personagem deve fazer.');const r=await N.pedirPosesIA(txt);if(r.erro)throw Error(r.erro+'; use "Entender" (regras offline).');aviso('Pedindo à IA local ('+r.modelo+')…',3000);const nome=r.modelo;pl=r.passos;if(!pl.length){pl=N.entenderPoses(txt);pv.textContent='A IA não devolveu passos válidos; usei as regras offline: '}else pv.textContent='Sugerido por '+nome+' em '+r.ms+' ms (confira antes de aplicar): ';pv.textContent+=pl.map((p,i)=>(i+1)+'. '+(p.pose||'—')+(p.expressao?' + '+p.expressao:'')+' ('+p.dur+' s)').join(' → ')}),bt('Roteiro (andar, voar, magia)',()=>clicaFerr(/Roteiro/),'','Abre o Roteiro'),pv,
  el('p','Sem internet: regras fixas (offline). Cada passo vira chaves normais nas partes; o controle manual continua total. Para andar, voar, pular e magia use também o Roteiro.',{className:'s'}))});

sec('🎞 Clipes reutilizáveis (movimentos)',b=>{const lista=el('div'),n0=nu(0,0,9999),n1=nu(48,1,9999);let clip=null;
 const at=()=>{const P=E.P,l=P.clipes||[];lista.replaceChildren(...l.map(c=>{const r=el('div',c.nome+' ('+c.duracao+' q) ');r.append(bt('Aplicar aqui',()=>{const o=exige();E.guardar();const x=N.aplicarClipe(o,c,E.f);feito();aviso(x.chaves+' chave(s) aplicadas'+(x.pulados?', '+x.pulados+' trilha(s) sem parte correspondente':''),4000)}),bt('Espelhar',()=>{E.guardar();l.push({...N.espelharClipe(c),id:N.uid(),nome:c.nome+' (espelhado)'});at()}),bt('✕',()=>{E.guardar();E.P.clipes=l.filter(x=>x!==c);at()}));return r}))};btn.addEventListener('click',at);
 b.append(lab('De quadro',n0),lab('Até',n1),bt('Guardar movimento do selecionado',()=>{const o=exige(),nm=prompt('Nome do clipe','Movimento '+((E.P.clipes||[]).length+1));if(!nm)return;E.guardar();(E.P.clipes=E.P.clipes||[]).push(N.criarClipe(o,nm,+n0.value,+n1.value));at()},'p'),lista,el('p','Clipes ficam no projeto (e vão no .json). Aplicar casa as trilhas pelas partes de mesmo nome: dá para reaproveitar um andar em outro personagem com as mesmas articulações.',{className:'s'}));at()});

sec('🎬 Projeto: episódios, cenas e versões',b=>{const ep=el('div'),ver=el('div');
 const atE=()=>{const P=E.P;ep.replaceChildren(...(P.episodios||[]).map(e=>{const r=el('div',null,{style:'border-bottom:1px solid #2b3360;padding:3px 0'});r.append(el('b',e.nome+' · '+N.duracaoEpisodio(P,e).toFixed(1)+' s · '+e.cenas.length+' cena(s) '),bt('＋ cena atual',()=>{if(!e.cenas.includes(cn().id)){E.guardar();e.cenas.push(cn().id);atE()}}),bt('Exportar episódio',()=>exportaEp(e)),bt('✕',()=>{E.guardar();P.episodios=P.episodios.filter(x=>x!==e);atE()}));const ul=el('div',null,{className:'s'});ul.textContent=N.cenasDoEpisodio(P,e).map(c=>c.nome).join(' → ')||'(vazio)';r.append(ul);return r}))};btn.addEventListener('click',atE);
 const exportaEp=e=>{const P=E.P,lista=N.cenasDoEpisodio(P,e);if(!lista.length)throw Error('Episódio vazio.');const sel=$('cenaSel');aviso('O vídeo usa "todas as cenas": a ordem do episódio é a ordem das cenas do projeto. Reordene as cenas e exporte.',7000);$('bExport').click()};
 b.append(bt('＋ Novo episódio',()=>{const nm=prompt('Nome do episódio','Episódio '+((E.P.episodios||[]).length+1));if(!nm)return;E.guardar();N.novoEpisodio(E.P,nm).cenas.push(cn().id);atE()},'p'),ep,el('hr'),el('b','Versões (instantâneos no aparelho)'),ver);
 const BD=()=>new Promise((ok,er)=>{const r=indexedDB.open('estudio2d',1);r.onupgradeneeded=()=>r.result.createObjectStore('p');r.onsuccess=()=>ok(r.result);r.onerror=()=>er(r.error)});
 const req=(modo,fn)=>BD().then(d=>new Promise((ok,er)=>{const t=d.transaction('p',modo),s=t.objectStore('p'),r=fn(s);t.oncomplete=()=>{d.close();ok(r.result)};t.onerror=()=>er(t.error)}));
 const lerVers=async()=>{const ks=await req('readonly',s=>s.getAllKeys());const v=(ks||[]).filter(k=>String(k).startsWith('v:')).sort().reverse();return v};
 const snap=async(nome)=>{const txt=N.salvar(E.P);await req('readwrite',s=>s.put({quando:Date.now(),nome,texto:txt},'v:'+Date.now()));const v=await lerVers();for(const k of v.slice(15))await req('readwrite',s=>s.delete(k));atV()};
 const atV=async()=>{try{const ks=await lerVers();const itens=[];for(const k of ks){const x=await req('readonly',s=>s.get(k));if(x)itens.push([k,x])}ver.replaceChildren(...itens.map(([k,x])=>{const r=el('div',new Date(x.quando).toLocaleString().slice(0,17)+' — '+(x.nome||'automática')+' ');r.append(bt('Restaurar',()=>{if(!confirm('Voltar para esta versão? A atual vira uma versão antes.'))return;snap('antes de restaurar').then(()=>{const dt=new DataTransfer();dt.items.add(new File([x.texto],'v.json'));$('arqProj').files=dt.files;$('arqProj').onchange()})}),bt('✕',async()=>{await req('readwrite',s=>s.delete(k));atV()}));return r}))}catch(e){ver.textContent='Versões indisponíveis neste navegador.'}};
 b.append(bt('📌 Salvar versão agora',()=>snap(prompt('Nome da versão (opcional)','')||'manual'),'p'),el('p','Além do salvamento automático a cada 3 s, uma versão automática é guardada a cada 5 min (15 mais recentes). Restaurar é desfazível.',{className:'s'}));btn.addEventListener('click',atV);
 let ult='';setInterval(()=>{try{const t=N.salvar(E.P);if(t!==ult){ult=t;snap('automática')}}catch(e){}},300000);atE();atV()});

sec('📦 Exportar e compatibilidade',b=>{const esc=sl([['1','100%'],['.5','50% (leve)']],'1');
 b.append(bt('🎞 Vídeo MP4/WebM (tempo real)',()=>$('bExport').click(),'p'),lab('Escala PNG',esc),bt('🖼 Sequência PNG (.zip) da cena',async()=>{const F=window.Fla2D;if(!F||!F.zipar)throw Error('Módulo zip não carregado.');const c=cn(),n=c.duracao,k=+esc.value,W=Math.round(E.P.largura*k),H=Math.round(E.P.altura*k);if(n>900&&!confirm(n+' quadros pode usar muita memória. Continuar?'))return;
   const cv=el('canvas',null,{width:W,height:H}),g=cv.getContext('2d'),itens=[],nome=(E.P.nome||'cena').replace(/[^\w-]+/g,'_');for(let q=0;q<n;q++){g.setTransform(k,0,0,k,0,0);E.desenharCena(g,c,q,{guias:false});const bl=await new Promise(r=>cv.toBlob(r,'image/png'));itens.push([nome+'/'+nome+'_'+String(q+1).padStart(4,'0')+'.png',new Uint8Array(await bl.arrayBuffer())]);if(q%10===0)aviso('PNG '+(q+1)+'/'+n,1500)}
   const z=F.zipar(itens),a=el('a',null,{href:URL.createObjectURL(new Blob([z],{type:'application/zip'})),download:nome+'_png.zip'});document.body.append(a);a.click();a.remove();aviso(n+' PNG(s) exportados.',4000)}),
  bt('💾 Projeto editável (.json)',()=>$('bSalvar').click()),bt('📤 Exportar puppet .fla/.xfl',()=>clicaFerr(/MLP/)),bt('🧩 Importar FLA/XFL/SWF/SVG/PNG',()=>clicaFerr(/Importar puppet/)));
 b.append(el('p','Importação: FLA CS5+ e XFL (com animações e tweens), SWF (vetores e todos os quadros), SVG em camadas, PNG. Exportar o puppet para FLA/XFL fica na aba MLP (📦).',{className:'s'}))});

sec('⚡ Desempenho (Ally)',b=>{const st=el('div',null,{className:'s'}),au=el('input');au.type='checkbox';au.checked=true;au.onchange=()=>N.desempenho.auto=au.checked;
 b.append(st,lab('Modo leve automático',au),bt('Forçar modo leve agora',()=>{N.desempenho.leve=true;N.cebola.antes=N.cebola.depois=1;N.cebola.tinta=false;E.desenhar()}),bt('Teste de desempenho',()=>$('bDesemp').click()));
 setInterval(()=>{const m=N.desempenho.ms;if(!m.length)return;st.textContent='Quadro: '+(m.reduce((a,c)=>a+c,0)/m.length).toFixed(1)+' ms · '+(N.desempenho.leve?'modo leve ativo':'modo completo')},1000)});

sec('✅ O que está validado (e limites)',b=>{b.innerHTML=`<p class="ok">Validado por testes automáticos (navegador + Node):</p><ul class="s"><li>Curvas Bézier/mola/quique nas chaves · IK em cadeia com alvo animado e limite de alcance</li><li>Caminhos Bézier: nós, inserção, lápis suavizado, pincéis · malha (flexão/onda/vértices) · máscaras · brilho</li><li>Comandos de pose por texto · clipes (aplicar/espelhar) · episódios · faixas de áudio e boca automática (lógica)</li><li>Importar/exportar FLA, XFL, SWF animado, SVG, PNG</li></ul><p class="li">Limites reais:</p><ul class="s"><li>Áudio multifaixa toca no estúdio; o vídeo exportado leva só o áudio principal da cena.</li><li>Sem puppets reais de MLP aqui (sem rede no ambiente de testes): teste importando os seus.</li><li>Malha: deformação por grade (não esqueleto-peso); sem preenchimento “balde” por região entre formas.</li><li>MP4 depende do navegador (usa WebM se não houver H.264); gravação em tempo real.</li></ul>`});
})();
