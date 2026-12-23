/* Estúdio 2D: personagens quadrúpedes, voo, magia (aura, partículas, raios, levitação), câmera, biblioteca e importação.
   Personagem pronta: "Lumi", alicórnio ORIGINAL da Astra (nome, forma e cores próprias). Nada aqui acessa rede ou executa código de fora.
   Tudo é determinístico por quadro: o mesmo quadro sempre desenha igual (prévia e exportação batem). */
(function(g){'use strict';
const N=g.Estudio2D,D=Math.PI/180,cl=(v,a,b)=>Math.min(b,Math.max(a,v));

/* ---------- ruído determinístico ---------- */
const hash=n=>{n=Math.imul(n^61^(n>>>16),9);n^=n>>>4;n=Math.imul(n,0x27d4eb2d);return((n^(n>>>15))>>>0)/4294967296};
const semente=s=>{let h=7;for(const ch of String(s))h=Math.imul(h,31)+ch.charCodeAt(0)|0;return h};
/** Ruído suave 1D (0..1) para brilho irregular. */
N.ruido=(x,s=0)=>{const i=Math.floor(x),t=x-i,u=t*t*(3-2*t);return hash(i*374761+s)*(1-u)+hash((i+1)*374761+s)*u};

/* ---------- personagem quadrúpede ---------- */
N.alturaPata=136;
/** Alicórnio original (corpo na raiz, olhando para a direita). Partes *_e ficam atrás, *_d na frente. */
N.alicornio=(nome='Lumi',cores={})=>{const c={pelo:'#7fd8c4',sombra:'#5fb5a3',crina:'#ff7f66',crina2:'#ffd166',chifre:'#ffe9a8',asa:'#c9f2e8',asaFundo:'#a3dccd',casco:'#3b5f63',olho:'#3a2a6b',aura:'#ffb347',...cores};
 const P=(id,pai,x,y,rot,comp,w,cor,z,tipo='osso',extra)=>({id,pai,x,y,rot,comp,desenho:Object.assign({tipo,w,cor},extra||{}),z});
 const perna=(lado,fr,z,cor)=>{const k=fr?'f':'t',x=fr?128:24,g=fr?20:24;return[P('perna_'+k+'_'+lado,'corpo',x,20,90,52,g,cor,z),P('canela_'+k+'_'+lado,'perna_'+k+'_'+lado,52,0,0,50,g-5,cor,z),P('casco_'+k+'_'+lado,'canela_'+k+'_'+lado,50,0,0,12,g-2,c.casco,z,'casco')]};
 const o=N.objeto('boneco',nome,{especie:'quadrupede',auraCor:c.aura,partes:[
  P('asa_e','corpo',96,-30,-150,92,44,c.asaFundo,0,'asa'),...perna('e',true,1,c.sombra),...perna('e',false,1,c.sombra),
  P('cauda','corpo',2,-12,160,88,30,c.crina,2,'crina',{cor2:c.crina2}),P('corpo','',-75,0,0,150,72,c.pelo,5,'corpo'),
  P('pescoco','corpo',134,-16,-58,56,32,c.pelo,5),P('cabeca','pescoco',56,0,58,64,50,c.pelo,7,'cabeca4',{olho:c.olho}),
  P('orelha','cabeca',16,-21,-112,17,11,c.pelo,8,'chifre'),P('crina','cabeca',4,-23,172,74,30,c.crina,8,'crina',{cor2:c.crina2}),
  P('chifre','cabeca',26,-21,-72,36,10,c.chifre,9,'chifre',{espiral:1}),...perna('d',true,6,c.pelo),...perna('d',false,6,c.pelo),
  P('asa_d','corpo',92,-30,-140,96,46,c.asa,10,'asa')]});
 o.partes.find(p=>p.id==='corpo').pai=null;return o};
/** Pônei ORIGINAL em estilo desenho animado em Flash (cabeça grande, olhos enormes, focinho curto, patas finas, cores chapadas com contorno, símbolo próprio no flanco). Não copia nenhuma personagem existente. */
N.poneiDesenho=(nome='Estrela',cores={})=>{const c={pelo:'#d9c2ff',sombra:'#bba1ea',crina:'#2f9fd8',crina2:'#ffd35a',chifre:'#d9c2ff',asa:'#d9c2ff',asaFundo:'#bba1ea',casco:'#a38ad6',olho:'#2a9d74',aura:'#64d8ff',contorno:'#5a3f8f',marca:'#ffd35a',...cores},o=N.alicornio(nome,c);o.estilo='desenho';
 const aj={cabeca:{comp:84,desenho:{w:76,grande:1}},pescoco:{comp:46,desenho:{w:26}},chifre:{x:30,y:-33,comp:30,desenho:{w:9}},crina:{x:2,y:-34,comp:82,desenho:{w:36}},orelha:{x:20,y:-34},corpo:{desenho:{w:64}},cauda:{desenho:{w:34}}};
 for(const p of o.partes){p.desenho.contorno=c.contorno;if(/^(perna|canela)_/.test(p.id))p.desenho.w=p.id.startsWith('perna')?13:11;if(p.id.startsWith('casco'))p.desenho.w=13;const a=aj[p.id];if(a){const{desenho:dd,...resto}=a;Object.assign(p,resto);Object.assign(p.desenho,dd||{})}}
 o.partes.push({id:'marca',pai:'corpo',x:22,y:-6,rot:0,comp:28,z:6,desenho:{tipo:'marca',w:28,cor:c.marca,cor2:'#ffffff',contorno:c.contorno}});
 const cab=o.partes.find(p=>p.id==='cabeca');cab.desenho.olho=c.olho;return o};
N.ehQuadrupede=o=>!!(o&&N.parte(o,'perna_f_d')&&N.parte(o,'perna_t_d'));

/* ---------- propriedades novas (animáveis na linha do tempo) ---------- */
Object.assign(N.PROPS,{aura:0,levita:0,tremor:0,bater:0,olhar:0,olharY:0});
const estado0=N.estado;N.estado=(o,f)=>{const e=estado0(o,f);e.f=f;return e};

/* ---------- desenho das partes novas (chamado pelo estudio.js) ---------- */
N.desenharParte=(c,p,d,e)=>{const L=p.comp,w=d.w,ct=()=>{if(d.contorno){c.save();c.strokeStyle=d.contorno;c.lineWidth=2.4;c.lineJoin='round';c.stroke();c.restore()}};
 if(d.troca&&!N.trocaVisivel(d.troca,e))return true;if(d.olhar)c.translate(Math.max(-1,Math.min(1,e.olhar||0))*d.olhar,Math.max(-1,Math.min(1,e.olharY||0))*d.olhar);
 if(d.tipo==='nada')return true;
 if(d.tipo==='osso'&&d.contorno){c.lineCap='round';c.strokeStyle=d.contorno;c.lineWidth=w+4.5;c.beginPath();c.moveTo(0,0);c.lineTo(L,0);c.stroke();c.strokeStyle=d.cor;c.lineWidth=w;c.stroke();return true}
 if(d.tipo==='marca'){/* símbolo próprio no flanco: estrela de 5 pontas com 3 brilhos */c.save();c.translate(L/2,0);c.rotate(-p.rot*D);c.fillStyle=d.cor;c.beginPath();for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,r=i%2?w*.22:w*.5;c.lineTo(Math.cos(a)*r,Math.sin(a)*r)}c.closePath();c.fill();ct();c.fillStyle=d.cor2||'#ffffff';for(const[x,y,r]of[[w*.55,-w*.45,3],[w*.7,-w*.1,2],[-w*.6,-w*.4,2.4]]){c.beginPath();c.arc(x,y,r,0,7);c.fill()}c.restore();return true}
 if(d.tipo==='corpo'){c.fillStyle=d.cor;c.beginPath();c.ellipse(L/2,0,L/2+12,w/2,0,0,7);c.fill();ct();c.fillStyle='rgba(255,255,255,.12)';c.beginPath();c.ellipse(L/2,-w*.18,L*.38,w*.16,0,0,7);c.fill();return true}
 if(d.tipo==='casco'){c.fillStyle=d.cor;c.beginPath();c.moveTo(0,-w/2);c.lineTo(L,-w/2-2);c.lineTo(L,w/2+2);c.lineTo(0,w/2);c.closePath();c.fill();ct();return true}
 if(d.tipo==='chifre'){c.fillStyle=d.cor;c.beginPath();c.moveTo(0,-w/2);c.lineTo(L,0);c.lineTo(0,w/2);c.closePath();c.fill();ct();if(d.espiral){c.strokeStyle='rgba(150,110,30,.45)';c.lineWidth=1.3;for(let i=1;i<4;i++){const x=L*i/4,h=w/2*(1-i/4);c.beginPath();c.moveTo(x-3,-h);c.lineTo(x+2,h);c.stroke()}}return true}
 if(d.tipo==='asa'){c.fillStyle=d.cor;c.strokeStyle='rgba(40,80,80,.25)';c.lineWidth=1.2;for(let i=0;i<5;i++){const a=(-14+i*9)*D,r=L*(1-i*.11);c.save();c.rotate(a);c.beginPath();c.ellipse(r/2,0,r/2,w*(.22-i*.02),0,0,7);c.fill();if(d.contorno){c.strokeStyle=d.contorno;c.lineWidth=2}c.stroke();c.restore()}return true}
 if(d.tipo==='crina'){const f=e.f||0,onda=k=>Math.sin(f*.12+k)*3;for(const[cor,esc,dy]of[[d.cor,1,0],[d.cor2||d.cor,.62,-w*.12]]){c.fillStyle=cor;c.beginPath();c.moveTo(0,-w/2*esc+dy);c.bezierCurveTo(L*.35,-w*.8*esc+onda(1)+dy,L*.7,-w*.2*esc+onda(2)+dy,L,onda(3)+dy);c.bezierCurveTo(L*.75,w*.45*esc+onda(4)+dy,L*.35,w*.6*esc+onda(5)+dy,0,w/2*esc+dy);c.closePath();c.fill();ct()}return true}
 if(d.tipo==='cabeca4'){/* cabeça de perfil: crânio, focinho, olho, boca no focinho. d.grande = estilo desenho animado (olho enorme, focinho curto) */
  const G=d.grande?1:0,mx=G?L*.72:L*.8,my=G?w*.2:w*.14,rx=G?L*.2:L*.24,ry=G?w*.25:w*.3,cran=()=>{c.beginPath();c.ellipse(L*.38,0,L*.4,w/2,0,0,7)},foc=()=>{c.beginPath();c.ellipse(mx,my,rx,ry,.15,0,7)};
  if(d.contorno){c.strokeStyle=d.contorno;c.lineWidth=4.8;cran();c.stroke();foc();c.stroke()}c.fillStyle=d.cor;cran();c.fill();foc();c.fill();
  c.fillStyle='rgba(0,0,0,.25)';c.beginPath();c.ellipse(mx+rx*.6,my-ry*.3,2.2,1.6,0,0,7);c.fill();
  const g=G?1.85:1,ol=d.contorno||'#29404a',ox=G?L*.47:L*.5,oy=G?-w*.04:-w*.06,ab=Math.max(.06,e.olhos);c.fillStyle='#fff';c.beginPath();c.ellipse(ox,oy,8.5*g,11*g*ab,0,0,7);c.fill();
  if(ab>.2){c.fillStyle=d.olho||'#333';c.beginPath();c.ellipse(ox+2.5*g,oy+1*g,5.2*g,7.5*g*ab,0,0,7);c.fill();if(G){c.fillStyle='#111';c.beginPath();c.ellipse(ox+3*g,oy+1.5*g,2.6*g,4*g*ab,0,0,7);c.fill()}c.fillStyle='#fff';c.beginPath();c.arc(ox+4*g,oy-3*g*ab,1.8*g,0,7);c.fill();if(G){c.beginPath();c.arc(ox+1*g,oy+4*g*ab,1*g,0,7);c.fill()}}
  c.strokeStyle=ol;c.lineWidth=G?2.4:2;c.beginPath();c.ellipse(ox,oy,8.5*g,11*g*ab,0,Math.PI*1.05,Math.PI*1.95);c.stroke();if(G&&ab>.3){c.lineWidth=2;for(const k of[0,1,2]){const a=Math.PI*(1.2+k*.12);c.beginPath();c.moveTo(ox+Math.cos(a)*8.5*g,oy+Math.sin(a)*11*g*ab);c.lineTo(ox+Math.cos(a)*11.5*g,oy+Math.sin(a)*14*g*ab);c.stroke()}}
  const sb=e.sobr||0;if(Math.abs(sb)>.05){c.beginPath();c.moveTo(ox-8*g,oy-14*g-4*Math.max(0,sb)+3*Math.max(0,-sb));c.lineTo(ox+8*g,oy-15*g-4*Math.max(0,sb)-3*Math.max(0,-sb));c.stroke()}
  const so=e.sorriso||0,bx=G?mx+rx*.3:L*.86,by=G?my+ry*.55:w*.3;c.strokeStyle='#29404a';c.fillStyle='#7a2a3a';c.lineWidth=2;if(e.boca>.08){c.beginPath();c.ellipse(bx,by,5,1+7*e.boca,0,0,7);c.fill()}else{c.beginPath();c.moveTo(bx-7,by);c.quadraticCurveTo(bx-2,by+5*so,bx+4,by-1);c.stroke()}return true}
 return false};

/* ---------- aura mágica ---------- */
/** Aura no ponto (x,y) do objeto: brilho irregular que pulsa, chama ondulada, partículas que sobem, faíscas e raios curtos. */
N.desenharAura=(c,x,y,forca,cor,f,id='a',base)=>{if(forca<=.01)return;const s=semente(id),pulso=1+.16*Math.sin(f*.42)+.26*(N.ruido(f*.31,s)-.5),R=22*forca*pulso;
 c.save();
 /* 1. halo colorido (sem estourar para branco em fundo claro) */const g1=c.createRadialGradient(x,y,0,x,y,R*2.6);g1.addColorStop(0,hexA(cor,.55*forca));g1.addColorStop(.45,hexA(cor,.28*forca));g1.addColorStop(1,hexA(cor,0));c.fillStyle=g1;c.beginPath();c.arc(x,y,R*2.6,0,7);c.fill();
 /* 2. o chifre inteiro envolvido pela cor, com borda tremida */if(base){const ang=Math.atan2(y-base.y,x-base.x),L=Math.hypot(x-base.x,y-base.y);c.save();c.translate(base.x,base.y);c.rotate(ang);c.shadowColor=hexA(cor,.9*forca);c.shadowBlur=14*forca;c.fillStyle=hexA(cor,.55*forca);c.beginPath();
  for(let i=0;i<=16;i++){const t=i/16,w=(9*(1-t)+4)*(1+.35*(N.ruido(i*2.3+f*.6,s+5)-.5));c.lineTo(t*(L+6),-w)}for(let i=16;i>=0;i--){const t=i/16,w=(9*(1-t)+4)*(1+.35*(N.ruido(i*2.9+f*.6,s+8)-.5));c.lineTo(t*(L+6),w)}c.closePath();c.fill();c.restore()}
 /* 3. chama irregular na ponta */c.fillStyle=hexA(cor,.75*forca);c.shadowColor=hexA(cor,forca);c.shadowBlur=16;c.beginPath();for(let i=0;i<=28;i++){const a=i/28*Math.PI*2,r=R*(.55+.6*N.ruido(i*1.7+f*.55,s+3)+.3*Math.max(0,-Math.sin(a)));const px=x+Math.cos(a)*r,py=y+Math.sin(a)*r-(Math.sin(a)<0?R*.3:0);i?c.lineTo(px,py):c.moveTo(px,py)}c.closePath();c.fill();c.shadowBlur=0;
 /* 4. núcleo de luz pequeno */const g2=c.createRadialGradient(x,y,0,x,y,R*.6);g2.addColorStop(0,'rgba(255,255,255,'+.95*forca+')');g2.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g2;c.beginPath();c.arc(x,y,R*.6,0,7);c.fill();
 c.globalCompositeOperation='lighter';
 /* 5. partículas que sobem e somem */for(let i=0;i<18;i++){const vida=26+hash(i*13+s)*20,t=((f+hash(i*7+s)*vida)%vida)/vida,ang=hash(i*29+s)*Math.PI*2,dr=R*(.5+1.8*t);const px=x+Math.cos(ang)*dr*.8+Math.sin(f*.2+i)*3,py=y+Math.sin(ang)*dr*.5-t*R*2.6,tam=(1-t)*(1.6+2.6*hash(i*31+s))*forca;c.fillStyle=hexA(i%4?cor:'#ffffff',(1-t)*forca);c.beginPath();c.arc(px,py,tam,0,7);c.fill()}
 /* 6. estrelinhas de 4 pontas */for(let i=0;i<4;i++){const t=((f*.9+i*11)%40)/40,a=hash(i*91+s+Math.floor((f+i*11)/40))*7,r=R*(1.2+t),px=x+Math.cos(a)*r,py=y+Math.sin(a)*r,k=(1-Math.abs(t*2-1))*7*forca;c.fillStyle='rgba(255,255,255,'+.9*forca+')';c.beginPath();c.moveTo(px,py-k);c.lineTo(px+k*.25,py);c.lineTo(px,py+k);c.lineTo(px-k*.25,py);c.closePath();c.fill();c.beginPath();c.moveTo(px-k,py);c.lineTo(px,py+k*.25);c.lineTo(px+k,py);c.lineTo(px,py-k*.25);c.closePath();c.fill()}
 c.globalCompositeOperation='source-over';
 /* 7. raios curtos e irregulares em alguns quadros */const bloco=Math.floor(f/3);if(forca>.5&&hash(bloco*17+s)>.55){const n=1+(hash(bloco*5+s)>.75?1:0);for(let k=0;k<n;k++){const a=hash(bloco*41+k*7+s)*Math.PI*2,comp=R*(1.8+hash(bloco*3+k+s)*1.6);c.beginPath();c.moveTo(x,y);for(let j=1;j<=6;j++){const t=j/6,des=(hash(bloco*97+j*13+k+s)-.5)*R*.8;c.lineTo(x+Math.cos(a)*comp*t-Math.sin(a)*des,y+Math.sin(a)*comp*t+Math.cos(a)*des)}c.strokeStyle=hexA(cor,.9*forca);c.lineWidth=3.4;c.shadowColor=hexA(cor,forca);c.shadowBlur=8;c.stroke();c.shadowBlur=0;c.strokeStyle='rgba(255,255,255,'+forca+')';c.lineWidth=1.2;c.stroke()}}
 c.restore()};
function hexA(h,a){const m=/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(h||'');if(!m)return'rgba(255,200,80,'+a+')';return'rgba('+parseInt(m[1],16)+','+parseInt(m[2],16)+','+parseInt(m[3],16)+','+cl(a,0,1)+')'}
N.hexA=hexA;
/** Brilho de levitação em volta de um objeto (caixa no espaço dele): contorno de luz e partículas subindo. */
N.desenharLevitacao=(c,[x,y,w,h],forca,cor,f,id='l')=>{if(forca<=.01)return;const s=semente(id);c.save();c.globalCompositeOperation='lighter';const p=.85+.15*Math.sin(f*.4);
 c.strokeStyle=hexA(cor,.55*forca*p);c.lineWidth=6;c.shadowColor=hexA(cor,forca);c.shadowBlur=22;c.beginPath();c.ellipse(x+w/2,y+h/2,w/2+10,h/2+10,0,0,7);c.stroke();
 for(let i=0;i<14;i++){const t=((f+hash(i*5+s)*40)%40)/40,px=x+hash(i*17+s)*w,py=y+h-t*(h+40);c.fillStyle=hexA(i%3?cor:'#ffffff',(1-t)*forca);c.beginPath();c.arc(px,py,(1-t)*3+1,0,7);c.fill()}c.restore()};
/** Ponta do chifre no espaço do objeto (ou null). */
N.pontaChifre=(o,e)=>{const p=N.acharChifre(o);if(!p)return null;const m=N.locais(o,e)[p.id],d=p.desenho;if(d.tipo==='imagem'){const c=Math.cos(m.a),s=Math.sin(m.a),lx=(d.ix||0)+(d.iw||p.comp)/2,ly=d.iy??-(d.w/2),bx=lx,by=ly+(d.ih||d.w);return{x:m.x+lx*c-ly*s,y:m.y+lx*s+ly*c,base:{x:m.x+bx*c-by*s,y:m.y+bx*s+by*c}}}return{x:m.fx,y:m.fy,base:{x:m.x,y:m.y}}};

/* ---------- câmera da cena ---------- */
N.camera=cn=>{if(!cn.camera){cn.camera=N.objeto('camera','Câmera');cn.camera.base.esc=1}return cn.camera};
/** Aplica a câmera no contexto (antes de desenhar os objetos). */
N.aplicarCamera=(c,cn,q,W,H)=>{if(!cn.camera)return;const k=N.estado(cn.camera,q),tr=k.tremor||0,s=semente(cn.id);const tx=tr?(N.ruido(q*.9,s)-.5)*24*tr:0,ty=tr?(N.ruido(q*.9,s+9)-.5)*24*tr:0;
 c.translate(W/2,H/2);c.scale(k.esc||1,k.esc||1);c.rotate(-(k.rot||0)*D);c.translate(-W/2-k.x+tx,-H/2-k.y+ty)};

/* ---------- movimentos ---------- */
const gAntigo={andar:N.gerar.andar,pular:N.gerar.pular};
const amostra=(o,f0,n,passo,fn)=>{for(let i=0;i<=n;i+=passo){const q=Math.min(i,n),v=fn(n?q/n:1,q);for(const k in v)N.chave(o,k,f0+q,Math.round(v[k]*100)/100,'linear');if(i<n&&i+passo>n)i=n-passo}};
const PERNAS=['f_d','f_e','t_d','t_e'];
const voltar=(o,f,b,ks)=>{for(const k of ks)N.chave(o,'p:'+k,f,b[k],'suave')};
const ehQ=o=>N.ehQuadrupede(o),exigeQ=(o,acao)=>{if(!ehQ(o))throw Error(o.nome+' não tem 4 patas; '+acao+' é para quadrúpedes (ex.: Lumi)')};
/** Passo de quadrúpede: pares diagonais (frente direita com trás esquerda). corrida = galope, mais rápido e alto. */
function passos(o,f0,n,{dist=300,fps=24,passo=.5,amp=20,dobra=36,quique=4,cabeca=3}={}){const e=N.estado(o,f0),b=e.partes,ciclos=Math.max(1,Math.round(n/fps/passo)),x0=e.x,y0=e.y,dir=e.esp<0?-1:1,fase={f_d:0,t_e:0,f_e:Math.PI,t_d:Math.PI};
 amostra(o,f0,n,2,t=>{const fi=t*ciclos*2*Math.PI,r={x:x0+dir*dist*t,y:y0-Math.abs(Math.sin(fi))*quique,'p:pescoco':b.pescoco+Math.sin(fi*2)*cabeca,'p:cauda':b.cauda+Math.sin(fi)*8};
  for(const k of PERNAS){const s=Math.sin(fi+fase[k]),lev=Math.max(0,Math.cos(fi+fase[k]));r['p:perna_'+k]=b['perna_'+k]+amp*s*(k[0]==='t'?-1:1);r['p:canela_'+k]=b['canela_'+k]+dobra*lev*(k[0]==='f'?1:-1)}return r});
 voltar(o,f0+n,b,[...PERNAS.flatMap(k=>['perna_'+k,'canela_'+k]),'pescoco','cauda'])}
const casa=(o,re)=>o.partes.filter(p=>re.test(p.id)),ehImport=o=>!ehQ(o)&&!N.parte(o,'coxa_e');
/** Puppet importado: anda/voa mexendo as partes cujo nome indica perna/pata e asa. */
function generico(o,f0,n,{dist=300,voo=0,fps=24,passo=1}={}){const e=N.estado(o,f0),b=e.partes,todas=casa(o,/perna|leg|pata|hoof|casco|canela|coxa/i),ids=new Set(todas.map(p=>p.id)),pernas=todas.filter(p=>!ids.has(p.pai))/* só a raiz de cada perna gira; o resto acompanha */,asas=casa(o,/asa|wing/i),dir=e.esp<0?-1:1;if(!voo&&!pernas.length)throw Error(o.nome+' não tem as partes de perna (dê às camadas nomes como perna, leg ou pata)');if(!voo||!o.voando)o.chao=e.y;if(voo)o.voando=1;const quadrosAsa=asas.some(p=>p.desenho.troca&&p.desenho.troca.grupo==='asa');
 amostra(o,f0,n,2,(t,q)=>{const fi=q/fps*2*Math.PI*2*passo,r={x:e.x+dir*dist*t,y:voo?e.y-voo*Math.min(1,q/12)+Math.sin(q*.18)*5:e.y-Math.abs(Math.sin(fi))*5};pernas.forEach((p,i)=>{r['p:'+p.id]=b[p.id]+(voo?-15*Math.min(1,q/12):18*passo*Math.sin(fi+(i%2?Math.PI:0)))});if(quadrosAsa){if(voo)r.bater=q>0?1+q/2:0}else asas.forEach(p=>{r['p:'+p.id]=b[p.id]+(voo?30*Math.sin(q/fps*2*Math.PI*3.5):0)});return r});
 if(!voo)for(const p of[...pernas,...asas])N.chave(o,'p:'+p.id,f0+n,b[p.id]);return pernas.length+' pernas, '+asas.length+' asas'}
Object.assign(N.gerar,{
 andar(o,f0,n,op={}){if(ehImport(o)){generico(o,f0,n,{...op,dist:op.dist??300});return 'anda'}if(!ehQ(o))return gAntigo.andar(o,f0,n,op);passos(o,f0,n,{...op,dist:op.dist??300});return 'anda '+(op.dist??300)+' px'},
 correr(o,f0,n,op={}){const dist=op.dist&&op.dist!==300?op.dist:600;if(ehImport(o)){generico(o,f0,n,{...op,dist,passo:1.8});return 'corre '+dist+' px'}if(!ehQ(o)){gAntigo.andar(o,f0,n,{...op,dist,passo:.3});return 'corre '+dist+' px'}passos(o,f0,n,{...op,dist,passo:.32,amp:34,dobra:58,quique:12,cabeca:6});return 'corre '+dist+' px'},
 pular(o,f0,n,op={}){if(ehImport(o)){const e=N.estado(o,f0),al=op.altura??120;amostra(o,f0,n,2,t=>({y:e.y-al*4*t*(1-t)}));return 'pula '+al+' px'}if(!ehQ(o))return gAntigo.pular(o,f0,n,op);if(n<6)throw Error('o pulo precisa de pelo menos 6 quadros');const altura=op.altura??120,e=N.estado(o,f0),b=e.partes,a=Math.round(n*.2),z=Math.round(n*.8);
  for(const[f,d]of[[f0,0],[f0+a,1],[f0+Math.round(n*.5),-1],[f0+z,1],[f0+n,0]])for(const k of PERNAS){N.chave(o,'p:perna_'+k,f,b['perna_'+k]+(d>0?-14:d<0?(k[0]==='f'?-35:35):0)*(k[0]==='t'?-1:1));N.chave(o,'p:canela_'+k,f,b['canela_'+k]+(d!==0?(k[0]==='f'?60:-45):0))}
  N.chave(o,'y',f0,e.y);amostra(o,f0+a,z-a,2,t=>({y:e.y+12-(12+altura)*4*t*(1-t)}));N.chave(o,'y',f0+n,e.y);return 'pula '+altura+' px'},
 /** Voo: sobe, bate as asas e encolhe as patas; desloca dist na direção em que olha. */
 voar(o,f0,n,{dist=400,altura=180,fps=24}={}){if(ehImport(o)){/* sem asas: flutua (como por magia) */generico(o,f0,n,{dist,voo:altura,fps});return 'voa '+dist+' px'}exigeQ(o,'voar');if(!N.parte(o,'asa_d'))throw Error(o.nome+' não tem asas');const e=N.estado(o,f0),b=e.partes,dir=e.esp<0?-1:1,sobe=Math.min(n,Math.round(fps*.8)),bat=fps/7;
  if(!o.voando)o.chao=e.y;o.voando=1;amostra(o,f0,n,1,(t,q)=>{const s=Math.sin(q/bat*2*Math.PI),k=Math.min(1,q/sobe),r={x:e.x+dir*dist*t,y:e.y-altura*(1-Math.pow(1-k,2))+Math.sin(q*.18)*6*k,rot:-4*k,'p:asa_d':b.asa_d+38*s,'p:asa_e':b.asa_e+34*Math.sin(q/bat*2*Math.PI-.3),'p:cauda':b.cauda+10*Math.sin(q*.2)};
   for(const l of['d','e']){r['p:perna_f_'+l]=b['perna_f_'+l]-55*k;r['p:canela_f_'+l]=b['canela_f_'+l]+105*k;r['p:perna_t_'+l]=b['perna_t_'+l]+45*k;r['p:canela_t_'+l]=b['canela_t_'+l]+10*k}return r});return 'voa '+dist+' px'},
 /** Pouso: desce até o chão, patas se esticam, amortece ao tocar e fecha as asas. */
 pousar(o,f0,n,{chao,fps=24}={}){if(ehImport(o)){const e=N.estado(o,f0),al=chao??o.chao??e.y;N.chave(o,'y',f0,e.y);N.chave(o,'y',f0+n,al,'saida');for(const p of casa(o,/perna|leg|pata|hoof|casco|canela|coxa|asa|wing/i))N.chave(o,'p:'+p.id,f0+n,p.rot);N.chave(o,'bater',f0+n,0,'degrau');o.voando=0;return 'pousa'}exigeQ(o,'pousar');const e=N.estado(o,f0),b=e.partes,alvo=chao??o.chao??e.y+180,toca=Math.round(n*.75),bat=fps/5,rep=o.partes.reduce((m,p)=>(m[p.id]=p.rot,m),{});
  amostra(o,f0,toca,1,(t,q)=>{const s=Math.sin(q/bat*2*Math.PI)*(1-t*.6);const r={y:e.y+(alvo-e.y)*(1-Math.pow(1-t,2)),rot:e.rot*(1-t),'p:asa_d':b.asa_d+(rep.asa_d-b.asa_d)*t+30*s,'p:asa_e':b.asa_e+(rep.asa_e-b.asa_e)*t+26*s};for(const k of PERNAS){r['p:perna_'+k]=b['perna_'+k]+(rep['perna_'+k]-b['perna_'+k])*t;r['p:canela_'+k]=b['canela_'+k]+(rep['canela_'+k]-b['canela_'+k])*t}return r});
  const am=f0+toca+Math.max(1,Math.round((n-toca)/2));N.chave(o,'y',am,alvo+8);for(const k of PERNAS){N.chave(o,'p:canela_'+k,am,rep['canela_'+k]+(k[0]==='f'?14:-14))}N.chave(o,'y',f0+n,alvo);for(const k of PERNAS){N.chave(o,'p:perna_'+k,f0+n,rep['perna_'+k]);N.chave(o,'p:canela_'+k,f0+n,rep['canela_'+k])}N.chave(o,'p:asa_d',f0+n,rep.asa_d);N.chave(o,'p:asa_e',f0+n,rep.asa_e);o.chao=alvo;o.voando=0;return 'pousa'},
 /** Magia: a aura acende no chifre, pulsa e apaga; se houver alvo, ele levita (sobe, flutua e desce). */
 magia(o,f0,n,{alvoObj,altura=90,fps=24}={}){if(!N.acharChifre(o))throw Error(o.nome+' não tem chifre');const a=Math.min(8,n>>2);N.chave(o,'aura',f0,0,'saida');N.chave(o,'aura',f0+a,1,'linear');N.chave(o,'aura',f0+n-a,1,'entrada');N.chave(o,'aura',f0+n,0);
  const e=N.estado(o,f0);if(N.parte(o,'pescoco')){N.chave(o,'p:pescoco',f0,e.partes.pescoco);N.chave(o,'p:pescoco',f0+a,e.partes.pescoco+8);N.chave(o,'p:pescoco',f0+n-a,e.partes.pescoco+8);N.chave(o,'p:pescoco',f0+n,e.partes.pescoco)}
  if(alvoObj){alvoObj.levitaCor=o.auraCor||'#ffb347';const t=N.estado(alvoObj,f0);N.chave(alvoObj,'levita',f0,0);N.chave(alvoObj,'levita',f0+a,1);N.chave(alvoObj,'levita',f0+n-a,1);N.chave(alvoObj,'levita',f0+n,0);N.chave(alvoObj,'y',f0+a,t.y);N.chave(alvoObj,'y',f0+Math.round(n*.45),t.y-altura);N.chave(alvoObj,'y',f0+n-a,t.y-altura);N.chave(alvoObj,'y',f0+n,t.y);return 'usa magia em '+alvoObj.nome}
  return 'usa magia'},
 /** Câmera: zoom (esc), deslocamento (dx,dy), tremor ou seguir um objeto. */
 camera(cam,f0,n,{zoom,dx=0,dy=0,tremor=0,seguir,cena,fps=24}={}){const e=N.estado(cam,f0);if(tremor){N.chave(cam,'tremor',f0,0,'linear');N.chave(cam,'tremor',f0+1,tremor,'linear');N.chave(cam,'tremor',f0+n-1,tremor,'linear');N.chave(cam,'tremor',f0+n,0);return 'câmera treme'}
  if(seguir&&cena){const s=cena.objetos.find(x=>x.id===seguir);if(s){const W=cena.largura||1280,H=cena.altura||720;amostra(cam,f0,n,4,(t,q)=>{const k=N.estado(s,f0+q);return{x:k.x-W/2,y:Math.min(0,k.y-H*.6)}});return 'câmera segue '+s.nome}}
  N.chave(cam,'esc',f0,e.esc||1);N.chave(cam,'x',f0,e.x);N.chave(cam,'y',f0,e.y);N.chave(cam,'esc',f0+n,zoom||e.esc||1);N.chave(cam,'x',f0+n,e.x+dx);N.chave(cam,'y',f0+n,e.y+dy);return 'câmera '+(zoom?'zoom '+zoom:'move')}});
N.gerar.levitar=N.gerar.magia;

/* ---------- biblioteca reutilizável (prontos + o que a pessoa guarda) ---------- */
N.BIBLIOTECA={
 personagens:{'Pessoa':()=>N.pessoa('Ana'),'Lumi (alicórnio)':()=>N.alicornio('Lumi'),'Estrela (pônei estilo desenho)':()=>N.poneiDesenho('Estrela')},
 bocas:{'Fechada':{boca:0,sorriso:0},'A (aberta)':{boca:.9,sorriso:0},'E (média)':{boca:.5,sorriso:.4},'O (redonda)':{boca:.7,sorriso:-.2},'M/B/P':{boca:0,sorriso:-.1},'Sorriso':{boca:0,sorriso:1}},
 olhos:{'Abertos':{olhos:1},'Semicerrados':{olhos:.45},'Fechados':{olhos:0},'Arregalados':{olhos:1,sobr:1}},
 expressoes:N.EXPRESSOES,
 poses:{quadrupede:{'Em pé':{},'Empinada':{corpo:-28,pescoco:-70,perna_f_d:20,canela_f_d:95,perna_f_e:35,canela_f_e:85,perna_t_d:118,perna_t_e:112},'Sentada':{corpo:-24,pescoco:-40,perna_t_d:10,canela_t_d:150,perna_t_e:14,canela_t_e:146,perna_f_d:114,perna_f_e:110,cauda:175},'Asas abertas':{asa_d:-95,asa_e:-100}}},
 movimentos:['andar','correr','pular','voar','pousar','magia','levitar','acenar','piscar','falar','expressao','mover','virar','camera']};
/** Biblioteca da pessoa: guardada neste aparelho (vale para todos os projetos). */
const CH='astra-estudio2d-biblioteca';
N.minhaBiblioteca=()=>{try{const b=JSON.parse(localStorage.getItem(CH)||'{}');return{personagens:b.personagens||{},poses:b.poses||{},movimentos:b.movimentos||{}}}catch(e){return{personagens:{},poses:{},movimentos:{}}}};
N.guardarNaBiblioteca=(tipo,nome,valor)=>{const b=N.minhaBiblioteca();if(!b[tipo])throw Error('tipo desconhecido');b[tipo][String(nome).slice(0,40)]=valor;localStorage.setItem(CH,JSON.stringify(b));return b};
/** Copia um personagem com ids novos (para reusar em outra cena ou projeto). */
N.copiarPersonagem=o=>{const x=JSON.parse(JSON.stringify(o));x.id=N.uid();x.trilhas={};return x};

/* ---------- importação segura de puppets ---------- */
/** Limpa um SVG: tira scripts, eventos on*, foreignObject, links externos e estilos que buscam fora. Devolve o texto limpo ou lança erro. */
N.limparSVG=txt=>{if(txt.length>8e6)throw Error('SVG grande demais');if(/<!ENTITY/i.test(txt))throw Error('SVG com entidades não é aceito');
 /* primeira barreira, antes de analisar: sem eventos on*, sem <script> (o navegador tenta disparar onload ao analisar) */
 let ant;do{ant=txt;txt=txt.replace(/<script\b[\s\S]*?(<\/script\s*>|$)/gi,'').replace(/(<[^>]*?)\s(on[a-z-]+)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi,'$1')}while(txt!==ant);
 const d=new DOMParser().parseFromString(txt,'image/svg+xml'),r=d.documentElement;if(!r||r.nodeName!=='svg'||d.getElementsByTagName('parsererror').length)throw Error('SVG inválido');
 for(const n of[...r.querySelectorAll('script,foreignObject,iframe,embed,object,audio,video,animate[attributeName^="on"],set')])n.remove();
 for(const n of[r,...r.querySelectorAll('*')])for(const a of[...n.attributes]){const nm=a.name.toLowerCase(),v=a.value.trim().toLowerCase();if(nm.startsWith('on')||((nm==='href'||nm==='xlink:href'||nm==='src')&&!v.startsWith('#')&&!v.startsWith('data:image/'))||/url\(\s*['"]?(?!#)/.test(v)&&nm==='style'||/javascript:/.test(v))n.removeAttribute(a.name)}
 for(const s of[...r.querySelectorAll('style')])if(/@import|url\(\s*['"]?(?!#|data:)/i.test(s.textContent))s.remove();return new XMLSerializer().serializeToString(r)};
/** Separa um SVG em camadas editáveis: cada grupo de primeiro nível (<g>) vira uma imagem própria, na mesma moldura. */
N.camadasSVG=txt=>{const limpo=N.limparSVG(txt),d=new DOMParser().parseFromString(limpo,'image/svg+xml'),r=d.documentElement,gs=[...r.children].filter(n=>n.nodeName==='g');
 const vb=(r.getAttribute('viewBox')||'').split(/[\s,]+/).map(Number),w=vb.length===4?vb[2]:parseFloat(r.getAttribute('width'))||512,h=vb.length===4?vb[3]:parseFloat(r.getAttribute('height'))||512;
 const comum=[...r.children].filter(n=>n.nodeName==='defs'||n.nodeName==='style').map(n=>new XMLSerializer().serializeToString(n)).join('');
 const tudo=[{nome:'Inteiro',svg:limpo}];if(gs.length<2)return{w,h,camadas:tudo};
 return{w,h,camadas:gs.map((gq,i)=>{const c=r.cloneNode(false);c.innerHTML=comum+new XMLSerializer().serializeToString(gq);return{nome:gq.getAttribute('inkscape:label')||gq.id||('Camada '+(i+1)),svg:new XMLSerializer().serializeToString(c)}})}};
/* ---------- puppet existente: estrutura preservada ---------- */
const TROCA=n=>/^(boca|mouth)/i.test(n)?'boca':/^(olho|olhos|eye)/i.test(n)?'olho':/^(expr|express|rosto|face)/i.test(n)?'expr':null;
const EXPR=n=>/feliz|happy|smile|alegr/i.test(n)?'feliz':/trist|sad/i.test(n)?'triste':/brav|angry|raiv/i.test(n)?'brava':/surpr/i.test(n)?'surpresa':/neutr|normal|padr/i.test(n)?'neutra':null;
const RANK={boca:n=>/fech|clos|\bm\b|_m$|neutr|rest/i.test(n)?0:/\b[ei]\b|_[ei]$|med|small|peq/i.test(n)?1:/\b[ou]\b|_[ou]$|round|redond/i.test(n)?2:/\ba\b|_a$|open|abert|grand|big|wide/i.test(n)?3:1.5,olho:n=>/fech|clos|shut|blink/i.test(n)?0:/semi|half|meio/i.test(n)?1:2,expr:()=>0};
/** Separa um SVG em peças com hierarquia: cada <g> vira uma parte; <g> dentro de <g> vira articulação filha.
    Um elemento com id/rótulo "pivo", "pivot" ou "joint" dentro do grupo marca o ponto de giro. Grupos boca_*, olho_*, expr_* viram variantes trocáveis. */
N.estruturaSVG=txt=>{const limpo=N.limparSVG(txt),d=new DOMParser().parseFromString(limpo,'image/svg+xml'),r=d.documentElement,vb=(r.getAttribute('viewBox')||'').split(/[\s,]+/).map(Number),w=vb.length===4?vb[2]:parseFloat(r.getAttribute('width'))||512,h=vb.length===4?vb[3]:parseFloat(r.getAttribute('height'))||512;
 const nomeDe=g=>g.getAttribute('inkscape:label')||g.getAttribute('data-name')||g.id||'',ehPivo=n=>/piv|joint|artic/i.test((n.getAttribute('id')||'')+' '+(n.getAttribute('inkscape:label')||'')),lista=[];
 const visita=(g,pai)=>{const i=lista.length;lista.push({no:g,nome:nomeDe(g)||('camada_'+(i+1)),pai});for(const c of[...g.children])if(c.nodeName==='g'&&!ehPivo(c))visita(c,i)};
 for(const g of[...r.children])if(g.nodeName==='g')visita(g,null);if(!lista.length)return{w,h,pecas:[{nome:'inteiro',svg:limpo,pai:null}]};
 lista.forEach((x,i)=>x.no.setAttribute('data-astra',i));const ser=new XMLSerializer();
 const so=(i,pivo)=>{const c=r.cloneNode(true),alvo=c.querySelector('[data-astra="'+i+'"]');for(const k of[...alvo.children]){if(k.nodeName==='g'&&!ehPivo(k))k.remove();else if(ehPivo(k)!==pivo)k.remove()}
  let n=alvo;while(n!==c){for(const s of[...n.parentNode.children])if(s!==n&&s.nodeName!=='defs'&&s.nodeName!=='style')s.remove();n=n.parentNode}for(const x of c.querySelectorAll('[data-astra]'))x.removeAttribute('data-astra');return ser.serializeToString(c)};
 const pecas=lista.map((x,i)=>({nome:x.nome,pai:x.pai,svg:so(i,false),pivo:[...x.no.children].some(k=>ehPivo(k))?so(i,true):null}));N.marcarTrocas(pecas);return{w,h,pecas}};
/** Marca variantes de boca/olho/expressão entre irmãs (mesmo pai), em ordem de abertura. */
N.marcarTrocas=pecas=>{const gr={};pecas.forEach((p,i)=>{const t=TROCA(p.nome);if(t)(gr[t+'|'+p.pai]=gr[t+'|'+p.pai]||[]).push(i)});
 for(const k in gr){const g=k.split('|')[0],ord=gr[k].slice().sort((a,b)=>RANK[g](pecas[a].nome)-RANK[g](pecas[b].nome)),chaves=ord.map(i=>EXPR(pecas[i].nome));if(ord.length<2&&g!=='expr')continue;ord.forEach((id,j)=>pecas[id].troca={grupo:g,i:j,n:ord.length,chave:chaves[j],chaves})}return pecas};
/** Variante visível no estado atual: boca pela abertura, olho pela abertura, expressão pelo sorriso/sobrancelha. */
N.trocaVisivel=(t,e)=>{if(!t)return true;if(t.grupo==='asa'){/* asas do autor: 0 = repouso; voando percorre os quadros de bater */const b=e.bater||0;return t.i===(b>=1&&t.n>1?1+(Math.floor(b)-1)%(t.n-1):0)}if(t.grupo==='boca')return t.i===Math.round(cl(e.boca||0,0,1)*(t.n-1));if(t.grupo==='olho'){const ab=cl(e.olhos??1,0,1);return t.i===Math.round((t.inv?1-ab:ab)*(t.n-1))}
 const so=e.sorriso||0,sb=e.sobr||0,x=sb<-.4?'brava':so>.4?'feliz':so<-.4?'triste':sb>.5?'surpresa':'neutra';return t.chaves.includes(x)?t.chave===x:(t.chave==='neutra'||(!t.chaves.includes('neutra')&&t.i===0))};
/** Ponta do chifre de qualquer personagem: parte "chifre"/"horn"; em imagem, o topo do desenho. */
N.acharChifre=o=>(o.partes||[]).find(p=>/(^|_)(chifre|horn)(_|\d|$)/i.test(p.id)&&!/magic|magia|spfx|fx/i.test(p.id))||(o.importado||o.partes?.some(p=>p.desenho?.tipo==='imagem')?(o.partes||[]).find(p=>/^(cabeca|head)$/i.test(p.id)&&p.desenho?.tipo==='imagem'):null)/* puppet de imagem sem chifre: magia sai do alto da cabeça */;
const svgOk=u=>{if(typeof u!=='string'||!u.startsWith('data:image/svg+xml;base64,'))return false;try{return N.svgSeguro(decodeURIComponent(escape(atob(u.slice(26)))))}catch(e){return false}};
/** Personagem salvo pela biblioteca (.json): confere a estrutura e descarta o resto. */
N.lerPersonagem=txt=>{const o=JSON.parse(txt),p=o.formato==='astra-personagem'?o.personagem:o;if(!p||p.tipo!=='boneco'||!Array.isArray(p.partes)||p.partes.length>200)throw Error('não é um personagem do Estúdio 2D');
 const ims=o.imagens||{},img=r=>r&&/^r?\w{1,20}$/.test(r)&&(/^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+\/=]+$/.test(ims[r]||'')||svgOk(ims[r])),num=v=>Number.isFinite(+v)?+v:0,TIPOS=['osso','cabeca','circulo','imagem','corpo','cabeca4','chifre','asa','crina','casco','nada','marca'];
 return N.objeto('boneco',String(p.nome||'Personagem').slice(0,40),{especie:p.especie==='quadrupede'?'quadrupede':undefined,auraCor:/^#[0-9a-f]{6}$/i.test(p.auraCor)?p.auraCor:undefined,
  partes:p.partes.map(q=>({id:String(q.id).replace(/[^\w]/g,'').slice(0,30),pai:q.pai?String(q.pai).replace(/[^\w]/g,'').slice(0,30):null,x:num(q.x),y:num(q.y),rot:num(q.rot),comp:num(q.comp),z:num(q.z),
   desenho:{tipo:TIPOS.includes(q.desenho?.tipo)&&(q.desenho.tipo!=='imagem'||img(q.desenho.rec))?q.desenho.tipo:'osso',rec:img(q.desenho?.rec)?String(q.desenho.rec):undefined,vetor:img(q.desenho?.vetor)&&svgOk(ims[q.desenho.vetor])?String(q.desenho.vetor):undefined,ix:q.desenho?.ix!=null?num(q.desenho.ix):undefined,iy:q.desenho?.iy!=null?num(q.desenho.iy):undefined,iw:q.desenho?.iw!=null?num(q.desenho.iw):undefined,ih:q.desenho?.ih!=null?num(q.desenho.ih):undefined,w:num(q.desenho?.w)||10,cor:/^#[0-9a-f]{3,8}$/i.test(q.desenho?.cor)?q.desenho.cor:'#888888',cor2:/^#[0-9a-f]{3,8}$/i.test(q.desenho?.cor2)?q.desenho.cor2:undefined,olho:/^#[0-9a-f]{3,8}$/i.test(q.desenho?.olho)?q.desenho.olho:undefined,olhar:Number.isFinite(+q.desenho?.olhar)&&+q.desenho.olhar>0?Math.min(200,+q.desenho.olhar):undefined,troca:q.desenho?.troca&&['boca','olho','expr','asa'].includes(q.desenho.troca.grupo)?{grupo:q.desenho.troca.grupo,inv:q.desenho.troca.inv?1:undefined,i:num(q.desenho.troca.i),n:num(q.desenho.troca.n)||1,chave:q.desenho.troca.chave?String(q.desenho.troca.chave).slice(0,12):null,chaves:Array.isArray(q.desenho.troca.chaves)?q.desenho.troca.chaves.slice(0,20).map(x=>x?String(x).slice(0,12):null):[]}:undefined,espiral:q.desenho?.espiral?1:undefined}}))})};
/* ---------- comandos em português para as ações novas ---------- */
const NOVAS=['correr','voar','pousar','magia','camera'];N.ACOES.push(...NOVAS);
const qualNova=l=>/\bcorr[ea]|\bcorrer|galop/.test(l)?'correr':/\bpous|aterriss/.test(l)?'pousar':/\bvo[ae]|\bvoar|\bvoo/.test(l)?'voar':/magia|feiti|levit|chifre|aura/.test(l)?'magia':/c[aâ]mera|zoom|aproxim|afast|trem/.test(l)?'camera':null;
const lerAntigo=N.lerComandos,validarAntigo=N.validarComandos,executarAntigo=N.executar;
N.lerComandos=(texto,cena,op={})=>{const fps=op.fps||24,bon=cena.objetos.filter(o=>o.tipo==='boneco'),r=[],erros=[];let cursor=op.inicio||0,antes=cursor,ultimo=op.selecionado;
 const num=(l,re)=>{const m=l.match(re);return m?parseFloat(m[1].replace(',','.')):null};
 for(const frase of texto.split(/[;\n]|\bdepois\b|\be então\b/i).map(s=>s.trim()).filter(Boolean)){const l=frase.toLowerCase(),ac=qualNova(l);
  if(!ac){const x=lerAntigo(frase,cena,{...op,selecionado:ultimo,inicio:cursor});for(const c of x.comandos){r.push(c);ultimo=cena.objetos.find(o=>o.id===c.alvo)||ultimo;if(/ao mesmo tempo|enquanto|junto/.test(l))c.inicio=antes;else{antes=cursor;if(c.acao!=='piscar')cursor+=c.duracao}}erros.push(...x.erros);continue}
  const seg=num(l,/(\d+(?:[.,]\d+)?)\s*(s\b|seg)/),qd=num(l,/(\d+)\s*quadros?/),px=num(l,/(\d+(?:[.,]\d+)?)\s*(px|pixels?)/),junto=/ao mesmo tempo|enquanto|junto/.test(l);
  let dur=qd?Math.round(qd):seg?Math.round(seg*fps):Math.round({correr:2,voar:3,pousar:1.2,magia:2.5,camera:2}[ac]*fps);dur=Math.max(4,dur);
  const c={acao:ac,inicio:junto?antes:cursor,duracao:dur};
  if(ac==='camera'){c.alvo='__camera';c.nome='Câmera';const z=num(l,/zoom\s*(?:de\s*)?(\d+(?:[.,]\d+)?)/)||(/aproxim/.test(l)?1.5:/afast/.test(l)?.8:null);if(/trem/.test(l))c.tremor=1;else if(/segu/.test(l)){const s=bon.find(o=>l.includes(o.nome.toLowerCase()))||ultimo;if(!s){erros.push('quem a câmera segue? "'+frase+'"');continue}c.seguir=s.id}else c.zoom=z||1.5}
  else{const alvo=bon.find(o=>l.includes(o.nome.toLowerCase()))||ultimo;if(!alvo){erros.push('qual personagem? "'+frase+'"');continue}ultimo=alvo;c.alvo=alvo.id;c.nome=alvo.nome;
   if(ac==='correr'||ac==='voar'){if(px)c.dist=px;c.esquerda=/esquerda/.test(l)?true:/direita/.test(l)?false:undefined}if(ac==='voar'){const h=num(l,/(\d+)\s*(?:px\s*)?de altura/);if(h)c.altura=h}
   if(ac==='magia'){const ob=cena.objetos.find(o=>o!==alvo&&o.nome&&l.includes(o.nome.toLowerCase())&&!l.startsWith(o.nome.toLowerCase()));if(ob)c.alvo2=ob.id}}
  r.push(c);if(!junto){antes=cursor;cursor+=c.duracao}}return{comandos:r,erros}};
N.validarComandos=(lista,cena,fps)=>{if(!Array.isArray(lista))throw Error('a IA não devolveu uma lista');const num=(v,a,b,p)=>Number.isFinite(+v)?cl(+v,a,b):p;
 return lista.slice(0,40).map(c=>{if(c&&c.acao==='camera')return{acao:'camera',alvo:'__camera',nome:'Câmera',inicio:num(c.inicio,0,cena.duracao*4,0)|0,duracao:num(c.duracao,1,fps*60,fps*2)|0,zoom:c.zoom!=null?num(c.zoom,.2,5,1):undefined,tremor:c.tremor?1:0};
  const v=validarAntigo([c],cena,fps)[0],x=cena.objetos.find(o=>o.nome&&String(c.objeto||c.alvo2||'').toLowerCase()===o.nome.toLowerCase());if(x&&x.id!==v.alvo)v.alvo2=x.id;return v})};
N.executar=(c,cena,op={})=>{if(!NOVAS.includes(c.acao))return executarAntigo(c,cena,op);const fps=op.fps||24;
 if(c.acao==='camera'){const r=N.gerar.camera(N.camera(cena),c.inicio,c.duracao,{zoom:c.zoom,tremor:c.tremor,seguir:c.seguir,cena:{...cena,largura:op.largura,altura:op.altura},fps});cena.duracao=Math.max(cena.duracao,c.inicio+c.duracao+1);return r}
 const o=cena.objetos.find(x=>x.id===c.alvo);if(!o)throw Error('personagem não encontrado');if((c.acao==='correr'||c.acao==='voar')&&c.esquerda!=null){const e=N.estado(o,c.inicio);if((e.esp<0)!==!!c.esquerda)N.gerar.virar(o,c.inicio)}
 const r=N.gerar[c.acao](o,c.inicio,c.duracao,{fps,dist:c.dist,altura:c.altura,alvoObj:c.alvo2&&cena.objetos.find(x=>x.id===c.alvo2)});cena.duracao=Math.max(cena.duracao,c.inicio+c.duracao+1);return o.nome+' '+r};
N.salvarPersonagem=(o,recursos={})=>{const imagens={};for(const p of o.partes)for(const k of [p.desenho.rec,p.desenho.vetor])if(k&&recursos[k])imagens[k]=recursos[k];return JSON.stringify({formato:'astra-personagem',versao:1,imagens,creditos:o.creditos,personagem:{nome:o.nome,tipo:'boneco',especie:o.especie,auraCor:o.auraCor,partes:o.partes}})};
/** Imagens válidas que vieram junto com o personagem (para pôr em P.recursos). */
N.imagensPersonagem=txt=>{const o=JSON.parse(txt),r={};for(const k in o.imagens||{})if(/^r?\w{1,20}$/.test(k)&&(/^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+\/=]+$/.test(o.imagens[k])||svgOk(o.imagens[k])))r[k]=o.imagens[k];return r};
})(typeof window!=='undefined'?window:globalThis);
