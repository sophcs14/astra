/* Estúdio 2D: núcleo sem interface (dados, quadros-chave, bonecos, geradores de movimento, comandos).
   Nada aqui acessa rede, arquivos ou dispositivos. Ângulos guardados em graus. */
(function(g){'use strict';
const N={},D=Math.PI/180,cl=(v,a,b)=>Math.min(b,Math.max(a,v));
N.uid=()=>Math.random().toString(36).slice(2,9);
N.PROPS={x:0,y:0,rot:0,esc:1,opac:1,esp:1,olhos:1,boca:0,sorriso:0,sobr:0};
/** Expressões prontas: sorriso -1 (triste) a 1 (feliz); sobr -1 (brava) a 1 (surpresa). */
N.EXPRESSOES={neutra:{sorriso:0,sobr:0},feliz:{sorriso:1,sobr:.3},triste:{sorriso:-.9,sobr:.5},brava:{sorriso:-.5,sobr:-1},surpresa:{sorriso:0,sobr:1,boca:.7}};

/* ---------- curvas e quadros-chave ---------- */
N.ease={linear:t=>t,suave:t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2,entrada:t=>t*t*t,saida:t=>1-Math.pow(1-t,3),degrau:()=>0};
/** Valor de uma trilha no quadro f; a curva usada é a da chave de saída. */
N.valor=(t,f,padrao)=>{if(!t||!t.length)return padrao;if(f<=t[0].f)return t[0].v;const u=t[t.length-1];if(f>=u.f)return u.v;
 let lo=0,hi=t.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(t[m].f<=f)lo=m;else hi=m}const a=t[lo],b=t[hi];return a.v+(b.v-a.v)*(N.ease[a.e]||N.ease.suave)((f-a.f)/(b.f-a.f))};
N.chave=(o,prop,f,v,e)=>{f=Math.round(f);const t=o.trilhas[prop]||(o.trilhas[prop]=[]),k=t.find(k=>k.f===f);if(k){k.v=v;if(e)k.e=e}else{t.push({f,v,e:e||'suave'});t.sort((a,b)=>a.f-b.f)}};
N.tirar=(o,prop,f)=>{const t=o.trilhas[prop];if(!t)return;o.trilhas[prop]=t.filter(k=>k.f!==f);if(!o.trilhas[prop].length)delete o.trilhas[prop]};
N.moverChave=(o,prop,de,para)=>{const t=o.trilhas[prop],k=t&&t.find(k=>k.f===de);if(!k||de===para)return;N.tirar(o,prop,para);k.f=Math.max(0,Math.round(para));t.sort((a,b)=>a.f-b.f)};
N.temChave=(o,f)=>Object.values(o.trilhas).some(t=>t.some(k=>k.f===f));
/** Muda um valor como no Flash: com trilha (ou chave automática) grava chave; sem trilha muda o valor base. */
/* trilhas por parte: 'p:id' = rotação (graus), 'px:id'/'py:id' = posição local, 'ps:id' = escala, 'pa:id' = transparência (0..1) */
N.PARTE_PROP={px:['x',0],py:['y',0],ps:['esc',1],pa:['opac',1]};
N.defParte=prop=>{const m=/^(px|py|ps|pa):(.+)$/.exec(prop);return m?{k:m[1],id:m[2],campo:N.PARTE_PROP[m[1]][0],pad:N.PARTE_PROP[m[1]][1]}:null};
N.definir=(o,prop,f,v,auto)=>{if(o.trilhas[prop]||auto)N.chave(o,prop,f,v);else if(prop.startsWith('p:'))N.parte(o,prop.slice(2)).rot=v;else{const d=N.defParte(prop);if(d){const p=N.parte(o,d.id);if(p)p[d.campo]=v}else o.base[prop]=v}};
N.padrao=(o,prop)=>{if(prop.startsWith('p:'))return(N.parte(o,prop.slice(2))||{rot:0}).rot;const d=N.defParte(prop);if(d){const p=N.parte(o,d.id);return p&&p[d.campo]!=null?p[d.campo]:d.pad}return o.base[prop]??N.PROPS[prop]??0};
N.v=(o,prop,f)=>N.valor(o.trilhas[prop],f,N.padrao(o,prop));
N.estado=(o,f)=>{const e={};for(const k in N.PROPS)e[k]=N.v(o,k,f);e.partes={};for(const p of o.partes||[])e.partes[p.id]=N.v(o,'p:'+p.id,f);
 for(const k in o.trilhas){const d=N.defParte(k);if(d){const t=e[d.k]||(e[d.k]={});t[d.id]=N.v(o,k,f)}}return e};
/** Desloca no tempo as chaves a partir de f (abrir espaço ou fechar). */
N.deslocar=(o,de,n)=>{for(const p in o.trilhas){const t=o.trilhas[p];for(const k of t)if(k.f>=de)k.f=Math.max(n<0?de+n:de,k.f+n);const vis=new Map();for(const k of t)vis.set(k.f,k);o.trilhas[p]=[...vis.values()].sort((a,b)=>a.f-b.f)}};
N.ultimoQuadro=o=>Math.max(0,...Object.values(o.trilhas).map(t=>t[t.length-1].f));

/* ---------- objetos ---------- */
N.objeto=(tipo,nome,extra)=>Object.assign({id:N.uid(),tipo,nome,base:{...N.PROPS},trilhas:{},partes:[]},extra||{});
N.cena=nome=>({id:N.uid(),nome,duracao:240,fundo:'#f4f1ea',objetos:[]});
N.projeto=()=>({formato:'estudio2d',versao:1,nome:'Animação',largura:1280,altura:720,fps:24,cenas:[N.cena('Cena 1')],recursos:{},poses:[]});
N.parte=(o,id)=>(o.partes||[]).find(p=>p.id===id);
N.filhos=(o,id)=>(o.partes||[]).filter(p=>p.pai===id);
/** Pais antes dos filhos; ignora ciclos. */
N.ordem=o=>{const r=[],vis=new Set(),ir=p=>{if(vis.has(p.id))return;vis.add(p.id);r.push(p);for(const c of N.filhos(o,p.id))ir(c)};for(const p of o.partes)if(!p.pai||!N.parte(o,p.pai))ir(p);return r};

/** Boneco pronto: tronco na raiz (quadril), olhando para a direita. Medidas em pixels. */
N.pessoa=(nome,cores={})=>{const c={pele:'#f1c7a0',roupa:'#3d6fb6',calca:'#33415c',fundo:'#2b5a99',fundoCalca:'#28324a',...cores};
 const P=(id,pai,x,y,rot,comp,w,cor,z,tipo='osso')=>({id,pai,x,y,rot,comp,desenho:{tipo,w,cor},z});
 return N.objeto('boneco',nome,{partes:[
  P('tronco',null,0,0,-90,118,58,c.roupa,5),P('cabeca','tronco',122,0,0,72,66,c.pele,7,'cabeca'),
  P('braco_e','tronco',104,0,172,66,20,c.fundo,2),P('antebraco_e','braco_e',66,0,-12,62,17,c.pele,2),P('mao_e','antebraco_e',62,0,0,16,22,c.pele,2,'circulo'),
  P('braco_d','tronco',104,0,186,66,20,c.roupa,8),P('antebraco_d','braco_d',66,0,-12,62,17,c.pele,8),P('mao_d','antebraco_d',62,0,0,16,22,c.pele,8,'circulo'),
  P('coxa_e','tronco',0,-6,176,84,27,c.fundoCalca,1),P('canela_e','coxa_e',84,0,6,80,21,c.fundoCalca,1),P('pe_e','canela_e',80,0,-92,30,15,'#222',1),
  P('coxa_d','tronco',0,6,184,84,27,c.calca,4),P('canela_d','coxa_d',84,0,6,80,21,c.calca,4),P('pe_d','canela_d',80,0,-92,30,15,'#222',4)]})};
/** Altura do quadril ao chão no boneco padrão (para colocar o pé no chão). */
N.alturaPerna=168;

/* ---------- esqueleto: posições no espaço do objeto ---------- */
N.locais=(o,est)=>{const M={},PX=est.px,PY=est.py,PS=est.ps,PA=est.pa;for(const p of N.ordem(o)){const pai=p.pai&&M[p.pai]||{x:0,y:0,a:0,s:1,al:1},c=Math.cos(pai.a),s=Math.sin(pai.a),k=pai.s,lx=(PX&&PX[p.id]!=null?PX[p.id]:p.x)*k,ly=(PY&&PY[p.id]!=null?PY[p.id]:p.y)*k;const a=pai.a+(est.partes[p.id]??p.rot)*D,x=pai.x+lx*c-ly*s,y=pai.y+lx*s+ly*c,sc=k*(PS&&PS[p.id]!=null?PS[p.id]:(p.esc??1)),al=pai.al*(PA&&PA[p.id]!=null?PA[p.id]:(p.opac??1));M[p.id]={x,y,a,s:sc,al,fx:x+Math.cos(a)*p.comp*sc,fy:y+Math.sin(a)*p.comp*sc,p}}return M};
/** Ponto da tela para o espaço do objeto (inverso de mover, girar, escalar e espelhar). */
N.paraLocal=(est,pt)=>{const dx=pt.x-est.x,dy=pt.y-est.y,c=Math.cos(-est.rot*D),s=Math.sin(-est.rot*D),sx=est.esc*(est.esp<0?-1:1)||1e-6,sy=est.esc||1e-6;return{x:(dx*c-dy*s)/sx,y:(dx*s+dy*c)/sy}};
N.paraTela=(est,pt)=>{const sx=est.esc*(est.esp<0?-1:1),x=pt.x*sx,y=pt.y*est.esc,c=Math.cos(est.rot*D),s=Math.sin(est.rot*D);return{x:est.x+x*c-y*s,y:est.y+x*s+y*c}};
const distSeg=(px,py,ax,ay,bx,by)=>{const vx=bx-ax,vy=by-ay,l=vx*vx+vy*vy,t=l?cl(((px-ax)*vx+(py-ay)*vy)/l,0,1):0;return Math.hypot(px-ax-t*vx,py-ay-t*vy)};
/** Parte sob o ponto local (a mais à frente). */
N.parteEm=(o,est,lp)=>{const M=N.locais(o,est);let r=null;for(const p of o.partes){const m=M[p.id],w=(p.desenho.w||10)/2+3;if(distSeg(lp.x,lp.y,m.x,m.y,m.fx,m.fy)<=w&&(!r||p.z>=r.z))r=p}return r};
/** Cinemática inversa de dois ossos: põe a ponta de B no alvo (espaço do objeto) mantendo o lado da dobra. Devolve as rotações novas. */
N.ik=(o,est,idB,alvo)=>{const B=N.parte(o,idB),A=B&&N.parte(o,B.pai);if(!A)return null;const M=N.locais(o,est),m=M[A.id],pa=A.pai&&M[A.pai]?M[A.pai].a:0;
 const L1=Math.hypot(B.x,B.y),L2=B.comp||1,dx=alvo.x-m.x,dy=alvo.y-m.y,d=cl(Math.hypot(dx,dy),Math.abs(L1-L2)+1e-3,L1+L2-1e-3),s=(est.partes[B.id]??B.rot)>=0?1:-1;
 const al=Math.acos(cl((L1*L1+d*d-L2*L2)/(2*L1*d),-1,1)),ga=Math.acos(cl((L1*L1+L2*L2-d*d)/(2*L1*L2),-1,1)),linha=Math.atan2(dy,dx)-s*al,aA=linha-Math.atan2(B.y,B.x),aB=linha+s*(Math.PI-ga);
 const n=x=>{x=x/D;while(x>180)x-=360;while(x<-180)x+=360;return Math.round(x*100)/100};return{[A.id]:n(aA-pa),[B.id]:n(aB-aA)}};
/** Para mãos e pés: a cadeia de IK é a parte de cima (antebraço+braço, canela+coxa). */
N.cadeiaIK=(o,id)=>{const p=N.parte(o,id);if(!p||!p.pai)return null;const pai=N.parte(o,p.pai);if(!N.filhos(o,id).length&&pai&&pai.pai)return{ponta:id,b:pai.id};return pai?{ponta:null,b:id}:null};

/* ---------- poses ---------- */
N.pose=(o,f)=>{const e=N.estado(o,f),r={};for(const p of o.partes)r[p.id]=e.partes[p.id];return r};
N.aplicarPose=(o,f,pose)=>{let n=0;for(const id in pose)if(N.parte(o,id)){N.chave(o,'p:'+id,f,pose[id]);n++}return n};
/** Espelha uma pose (troca esquerda e direita). */
N.poseEspelhada=pose=>{const r={};for(const k in pose){const o=k.endsWith('_e')?k.slice(0,-2)+'_d':k.endsWith('_d')?k.slice(0,-2)+'_e':k;r[o]=pose[k]}return r};

/* ---------- geradores (o mesmo código serve ao controle manual, aos comandos e à IA) ---------- */
const exige=(o,ids)=>{const f=ids.filter(i=>!N.parte(o,i));if(f.length)throw Error(o.nome+' não tem as partes '+f.join(', ')+'; use um boneco do modelo pessoa');};
const amostrar=(o,f0,n,passo,fn)=>{if(n<1)return;for(let i=0;i<=n;i+=passo){const v=fn(Math.min(i,n)/n,Math.min(i,n));for(const k in v)N.chave(o,k,f0+Math.min(i,n),Math.round(v[k]*100)/100,'linear');if(i<n&&i+passo>n)i=n-passo}};
N.gerar={
 andar(o,f0,n,{dist=300,fps=24,passo=0.5}={}){exige(o,['coxa_e','coxa_d','canela_e','canela_d','braco_e','braco_d']);const e=N.estado(o,f0),b=k=>e.partes[k],ciclos=Math.max(1,Math.round(n/fps/passo)/2),x0=e.x,y0=e.y,dir=e.esp<0?-1:1;
  amostrar(o,f0,n,2,t=>{const fi=t*ciclos*2*Math.PI,s=Math.sin(fi),j=Math.max(0,Math.sin(fi+Math.PI/2)),k=Math.max(0,Math.sin(fi-Math.PI/2));return{x:x0+dir*dist*t,y:y0-Math.abs(Math.cos(fi))*6+3,'p:coxa_d':b('coxa_d')+24*s,'p:coxa_e':b('coxa_e')-24*s,'p:canela_d':b('canela_d')+34*k,'p:canela_e':b('canela_e')+34*j,'p:braco_d':b('braco_d')-20*s,'p:braco_e':b('braco_e')+20*s}});
  for(const k of['p:coxa_d','p:coxa_e','p:canela_d','p:canela_e','p:braco_d','p:braco_e'])N.chave(o,k,f0+n,b(k.slice(2)),'suave');return 'anda '+dist+' px'},
 acenar(o,f0,n,{fps=24}={}){exige(o,['braco_d','antebraco_d']);const e=N.estado(o,f0),b=e.partes,sobe=Math.min(8,n/4|0),vezes=Math.max(1,Math.round(n/fps*2));
  N.chave(o,'p:braco_d',f0,b.braco_d);N.chave(o,'p:antebraco_d',f0,b.antebraco_d);if(n<6)throw Error('o aceno precisa de pelo menos 6 quadros');N.chave(o,'p:braco_d',f0+sobe,40);amostrar(o,f0+sobe,n-2*sobe,2,t=>({'p:antebraco_d':-70+28*Math.sin(t*vezes*2*Math.PI)}));N.chave(o,'p:braco_d',f0+n-sobe,40);N.chave(o,'p:braco_d',f0+n,b.braco_d);N.chave(o,'p:antebraco_d',f0+n,b.antebraco_d);return 'acena'},
 pular(o,f0,n,{altura=120}={}){exige(o,['coxa_e','coxa_d','canela_e','canela_d']);if(n<6)throw Error('o pulo precisa de pelo menos 6 quadros');const e=N.estado(o,f0),b=e.partes,a=Math.round(n*.2),z=Math.round(n*.8),meio=Math.round((a+z)/2);
  for(const[f,dob]of[[f0,0],[f0+a,1],[f0+meio,0],[f0+z,1],[f0+n,0]])for(const l of['e','d']){N.chave(o,'p:coxa_'+l,f,b['coxa_'+l]-28*dob);N.chave(o,'p:canela_'+l,f,b['canela_'+l]+50*dob)}
  N.chave(o,'y',f0,e.y);amostrar(o,f0+a,z-a,2,t=>({y:e.y+22-(22+altura)*4*t*(1-t)}));N.chave(o,'y',f0+n,e.y);return 'pula '+altura+' px'},
 piscar(o,f0,n,{fps=24}={}){let f=f0+Math.round(fps*.8),i=0,c=0;N.chave(o,'olhos',f0,1,'linear');while(f+4<=f0+n){N.chave(o,'olhos',f,1,'linear');N.chave(o,'olhos',f+2,0,'linear');N.chave(o,'olhos',f+4,1,'linear');c++;f+=Math.round(fps*(2.4+((i++*7)%5)*.35))}return 'pisca '+c+' vezes'},
 mover(o,f0,n,{dx=0,dy=0}={}){const e=N.estado(o,f0);N.chave(o,'x',f0,e.x);N.chave(o,'y',f0,e.y);N.chave(o,'x',f0+n,e.x+dx);N.chave(o,'y',f0+n,e.y+dy);return 'move'},
 virar(o,f0){const e=N.estado(o,f0);N.chave(o,'esp',Math.max(0,f0-1),e.esp,'degrau');N.chave(o,'esp',f0,-e.esp,'degrau');return 'vira'},
 /** Boca a partir do volume do áudio: um valor por quadro, 0 a 1. */
 /** Muda a expressão do rosto em n quadros (0 = de uma vez). */
 expressao(o,f0,n,{expressao='feliz'}={}){const x=N.EXPRESSOES[expressao];if(!x)throw Error('expressão desconhecida: '+expressao);const e=N.estado(o,f0);for(const k of Object.keys(x)){if(n>0)N.chave(o,k,f0,e[k]??N.PROPS[k]);N.chave(o,k,f0+Math.max(0,n),x[k])}return 'fica '+expressao},
 falar(o,f0,n,{volumes=[]}={}){if(!volumes.length)throw Error('carregue um áudio na cena para gerar a fala');if(f0>=volumes.length)throw Error('o áudio termina no quadro '+volumes.length+'; a fala precisa começar antes');let ult=-1;for(let i=0;i<Math.min(n+1,volumes.length-f0);i++){const v=Math.round((volumes[f0+i]??0)*20)/20;if(Math.abs(v-ult)>=.1||i===0||i===n){N.chave(o,'boca',f0+i,v,'degrau');ult=v}}return 'fala'}};
/** Volume por quadro (RMS normalizado e suavizado) de amostras de áudio. */
N.volumes=(amostras,taxa,fps)=>{const por=Math.max(1,Math.round(taxa/fps)),r=[];for(let i=0;i<amostras.length;i+=por){let s=0;const f=Math.min(amostras.length,i+por);for(let j=i;j<f;j++)s+=amostras[j]*amostras[j];r.push(Math.sqrt(s/(f-i)))}
 const ord=[...r].sort((a,b)=>a-b),teto=ord[Math.floor(ord.length*.95)]||1,piso=ord[Math.floor(ord.length*.2)]||0;return r.map((v,i)=>{const m=(v+(r[i-1]??v))/2;return cl((m-piso)/((teto-piso)||1),0,1)})};

/* ---------- comandos em português (sem IA) ---------- */
const NUM='(\\d+(?:[.,]\\d+)?)';
N.ACOES=['andar','acenar','pular','piscar','mover','virar','falar','expressao'];
const qualExpressao=l=>/sorri|feliz|alegre|content/.test(l)?'feliz':/trist|chor/.test(l)?'triste':/brav|zang|irrit/.test(l)?'brava':/surpre|espant|assust/.test(l)?'surpresa':/neutr|séri|seri[ao]/.test(l)?'neutra':null;
/** "Ana anda 300 px para a esquerda em 3 s; depois acena por 2 s". Devolve comandos ou erros, sem aplicar. */
N.lerComandos=(texto,cena,{fps=24,selecionado,inicio=0}={})=>{const bonecos=cena.objetos.filter(o=>o.tipo==='boneco'),r=[],erros=[];let cursor=inicio,ultimo=selecionado,antes=inicio;
 for(const frase of texto.split(/[;\n]|\bdepois\b|\be então\b/i).map(s=>s.trim()).filter(Boolean)){const l=frase.toLowerCase();const alvo=bonecos.find(o=>l.includes(o.nome.toLowerCase()))||ultimo;
  const ac=qualExpressao(l)&&!/\banda|\bpul|acen/.test(l)?'expressao':/\banda|\bandar|caminh/.test(l)?'andar':/acen|tchau/.test(l)?'acenar':/pul/.test(l)?'pular':/pisc/.test(l)?'piscar':/\bvir[ae]|\bvirar/.test(l)?'virar':/fal[ae]|\bfalar|boca/.test(l)?'falar':/mov|desliz|vai para/.test(l)?'mover':null;
  if(!ac){erros.push('não entendi: "'+frase+'"');continue}if(!alvo){erros.push('qual boneco? "'+frase+'"');continue}ultimo=alvo;
  const seg=l.match(new RegExp(NUM+'\\s*(s\\b|seg|segundo)')),qd=l.match(new RegExp(NUM+'\\s*quadros?')),px=l.match(new RegExp(NUM+'\\s*(px|pixels?)')),n=v=>parseFloat(v.replace(',','.'));
  let dur=qd?Math.round(n(qd[1])):seg?Math.round(n(seg[1])*fps):{expressao:.3,andar:3,acenar:2,pular:1,piscar:Math.max(1,(cena.duracao-cursor)/fps),virar:0,falar:Math.max(1,cena.duracao/fps),mover:2}[ac]*fps|0;
  const esq=/esquerda/.test(l),cima=/cima|sobe/.test(l),baixo=/baixo|desce/.test(l),d=px?n(px[1]):300;
  const junto=/ao mesmo tempo|enquanto|junto/.test(l),c={acao:ac,alvo:alvo.id,nome:alvo.nome,inicio:ac==='falar'?0:(junto?antes:cursor),duracao:Math.max(ac==='virar'?0:ac==='expressao'?1:2,dur)};if(ac==='andar')c.dist=d,c.esquerda=esq?true:/direita/.test(l)?false:undefined;if(ac==='mover')Object.assign(c,{dx:cima||baixo?0:(esq?-d:d),dy:cima?-d:baixo?d:0});if(ac==='pular'&&px)c.altura=d;if(ac==='expressao')c.expressao=qualExpressao(l);
  r.push(c);if(!junto){antes=cursor;if(ac!=='piscar')cursor+=c.duracao}}return{comandos:r,erros}};
/** Confere comandos vindos da IA: só ações conhecidas, bonecos que existem e números dentro de limites. */
N.validarComandos=(lista,cena,fps)=>{if(!Array.isArray(lista))throw Error('a IA não devolveu uma lista');return lista.slice(0,40).map(c=>{const o=cena.objetos.find(x=>x.tipo==='boneco'&&(x.id===c.alvo||x.nome.toLowerCase()===String(c.nome||c.alvo||'').toLowerCase()));if(!o||!N.ACOES.includes(c.acao))throw Error('comando inválido: '+JSON.stringify(c).slice(0,120));
 const num=(v,a,b,p)=>Number.isFinite(+v)?cl(+v,a,b):p;return{acao:c.acao,alvo:o.id,nome:o.nome,inicio:num(c.inicio,0,cena.duracao*4,0)|0,duracao:num(c.duracao,0,fps*120,fps*2)|0,dist:num(c.dist,0,5000,300),esquerda:c.esquerda==null?undefined:!!c.esquerda,dx:num(c.dx,-5000,5000,0),dy:num(c.dy,-5000,5000,0),altura:num(c.altura,0,2000,120),expressao:N.EXPRESSOES[c.expressao]?c.expressao:'feliz'}})};
N.executar=(c,cena,{fps=24,volumes}={})=>{const o=cena.objetos.find(x=>x.id===c.alvo);if(c.acao==='andar'&&c.esquerda!=null){const e=N.estado(o,c.inicio);if((e.esp<0)!==!!c.esquerda)N.gerar.virar(o,c.inicio)}
 const r=N.gerar[c.acao](o,c.inicio,c.duracao,{fps,dist:c.dist,dx:c.dx,dy:c.dy,altura:c.altura,volumes,expressao:c.expressao});cena.duracao=Math.max(cena.duracao,c.inicio+c.duracao+1);return o.nome+' '+r};

/* ---------- arquivo ---------- */
N.salvar=p=>JSON.stringify(p);
N.abrir=t=>{const p=JSON.parse(t);if(p.formato!=='estudio2d'||!Array.isArray(p.cenas))throw Error('não é um projeto do Estúdio 2D');p.recursos=p.recursos||{};p.poses=p.poses||[];
 for(const c of p.cenas)for(const o of c.objetos){o.base={...N.PROPS,...o.base};o.trilhas=o.trilhas||{};o.partes=o.partes||[]}for(const k in p.recursos){const u=p.recursos[k],svg=typeof u==='string'&&u.startsWith('data:image/svg+xml;base64,');let ok=!svg&&/^data:(image\/(png|jpeg|gif|webp)|audio\/[\w.+-]+);base64,/.test(u);if(svg)try{ok=!!(N.svgSeguro&&N.svgSeguro(decodeURIComponent(escape(atob(u.slice(26))))))}catch(e){}if(!ok)delete p.recursos[k]}return p};
g.Estudio2D=N})(typeof window!=='undefined'?window:globalThis);
