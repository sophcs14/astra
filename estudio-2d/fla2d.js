/* Estúdio 2D: leitor de puppets Flash/Animate (.fla no formato XFL, CS5 ou mais novo) sem o Adobe Animate.
   Só lê dados: abre o ZIP, lê os XML e desenha as formas vetoriais em SVG. Nenhum ActionScript é executado ou lido.
   .fla antigo (binário, até CS4) e .swf não são suportados ainda. */
(function(g){'use strict';
const N=g.Estudio2D,F={};

/* ---------- ZIP (diretório central + inflate do navegador) ---------- */
/** Explica por que um arquivo sem ZIP não abre (síncrono, para a interface e os testes). */
F.recusar=u8=>{if(u8[0]===0xD0&&u8[1]===0xCF)throw Error('este .fla é do formato antigo (Flash CS4 ou anterior); abra e salve como CS5+ ou exporte SVG');if((u8[0]===0x46||u8[0]===0x43||u8[0]===0x5A)&&u8[1]===0x57&&u8[2]===0x53)throw Error('.swf ainda não é suportado; use o .fla ou SVG');throw Error('arquivo não é um .fla válido')};
F.lerZip=async buf=>{const v=new DataView(buf),u8=new Uint8Array(buf);let e=-1;for(let i=buf.byteLength-22;i>=Math.max(0,buf.byteLength-66000);i--)if(v.getUint32(i,true)===0x06054b50){e=i;break}
 if(e<0)F.recusar(u8);
 const n=v.getUint16(e+10,true),r=new Map(),td=new TextDecoder();let p=v.getUint32(e+16,true);if(n>5000)throw Error('pacote grande demais');
 for(let k=0;k<n;k++){if(v.getUint32(p,true)!==0x02014b50)throw Error('ZIP danificado');const met=v.getUint16(p+10,true),cs=v.getUint32(p+20,true),us=v.getUint32(p+24,true),ln=v.getUint16(p+28,true),lx=v.getUint16(p+30,true),lc=v.getUint16(p+32,true),off=v.getUint32(p+42,true),nome=td.decode(u8.subarray(p+46,p+46+ln));p+=46+ln+lx+lc;
  if(us>40*2**20)throw Error('arquivo interno grande demais: '+nome);r.set(nome,{met,cs,us,off})}
 const ler=async nome=>{const x=r.get(nome);if(!x)return null;const lo=x.off,dados=u8.subarray(lo+30+v.getUint16(lo+26,true)+v.getUint16(lo+28,true));const c=dados.subarray(0,x.cs);
  if(x.met===0)return c;if(x.met!==8)throw Error('compressão não suportada');const s=new Blob([c]).stream().pipeThrough(new DecompressionStream('deflate-raw'));return new Uint8Array(await new Response(s).arrayBuffer())};
 return{nomes:[...r.keys()],ler,texto:async n=>{const b=await ler(n);return b&&td.decode(b)}}};

/* ---------- documento XFL ---------- */
F.abrir=async buf=>F.abrirLeitor(await F.lerZip(buf));
F.abrirLeitor=async z=>{if(!z.nomes.includes('DOMDocument.xml'))throw Error('não achei DOMDocument.xml: não é um .fla/XFL');const P=new DOMParser(),xml=t=>{const d=P.parseFromString(t,'application/xml');if(d.getElementsByTagName('parsererror').length)throw Error('XML inválido');return d.documentElement};
 const doc=xml(await z.texto('DOMDocument.xml')),sim=new Map();for(const n of z.nomes)if(/^LIBRARY\/.*\.xml$/.test(n)){try{const s=xml(await z.texto(n));if(s.localName==='DOMSymbolItem')sim.set(s.getAttribute('name'),s)}catch(e){}}
 const bmp=new Map(),mime=u=>u[0]===0x89&&u[1]===0x50?'image/png':u[0]===0xFF&&u[1]===0xD8?'image/jpeg':u[0]===0x47&&u[1]===0x49?'image/gif':null;
 for(const it of doc.getElementsByTagName('DOMBitmapItem')){const nm=it.getAttribute('name'),hr=it.getAttribute('href')||nm,cand=[hr,'LIBRARY/'+hr,nm,'LIBRARY/'+nm,'bin/'+(it.getAttribute('bitmapDataHRef')||'-')];let ok=false;
  for(const c of cand){const u=z.nomes.includes(c)?await z.ler(c):null;const m=u&&mime(u);if(m){let b='';for(let i=0;i<u.length;i+=8192)b+=String.fromCharCode.apply(null,u.subarray(i,i+8192));const url='data:'+m+';base64,'+btoa(b);
    const d=await new Promise(r=>{const im=new Image();im.onload=()=>r([im.naturalWidth,im.naturalHeight]);im.onerror=()=>r(null);im.src=url});if(d){bmp.set(nm,{url,w:d[0],h:d[1]});ok=true}break}}
  if(!ok)bmp.set(nm,null)}
 return{z,doc,sim,bmp,largura:+doc.getAttribute('width')||550,altura:+doc.getAttribute('height')||400}};
const filhos=(el,nome)=>el?[...el.children].filter(c=>!nome||c.localName===nome):[],filho=(el,nome)=>filhos(el,nome)[0]||null;
const camadas=tl=>filhos(filho(tl,'layers'),'DOMLayer');
const quadroEm=(cam,f)=>filhos(filho(cam,'frames'),'DOMFrame').find(q=>{const i=+q.getAttribute('index'),d=+(q.getAttribute('duration')||1);return f>=i&&f<i+d})||null;
const duracao=tl=>Math.max(1,...camadas(tl).map(c=>filhos(filho(c,'frames'),'DOMFrame').reduce((m,q)=>Math.max(m,+q.getAttribute('index')+ +(q.getAttribute('duration')||1)),1)));
const quadrosChave=tl=>[...new Set(camadas(tl).flatMap(c=>filhos(filho(c,'frames'),'DOMFrame').map(q=>+q.getAttribute('index'))))].sort((a,b)=>a-b);
const matriz=el=>{const m=filho(filho(el,'matrix'),'Matrix');const a=k=>m&&m.hasAttribute(k)?+m.getAttribute(k):null;return[a('a')??1,a('b')??0,a('c')??0,a('d')??1,a('tx')??0,a('ty')??0]};
const mult=(A,B)=>[A[0]*B[0]+A[2]*B[1],A[1]*B[0]+A[3]*B[1],A[0]*B[2]+A[2]*B[3],A[1]*B[2]+A[3]*B[3],A[0]*B[4]+A[2]*B[5]+A[4],A[1]*B[4]+A[3]*B[5]+A[5]];
const aplicar=(M,x,y)=>({x:M[0]*x+M[2]*y+M[4],y:M[1]*x+M[3]*y+M[5]});
const pontoGiro=el=>{const p=filho(filho(el,'transformationPoint'),'Point');return{x:p?+(p.getAttribute('x')||0):0,y:p?+(p.getAttribute('y')||0):0}};
const esc=s=>String(s).replace(/[<>&"]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'}[c]));
const cor=c=>/^#[0-9a-f]{6}$/i.test(c||'')?c:'#000000';
F.matriz=matriz;F.mult=mult;F.aplicar=aplicar;F.pontoGiro=pontoGiro;F.camadas=camadas;F.quadroEm=quadroEm;F.quadrosChave=quadrosChave;F.filho=filho;F.filhos=filhos;F.duracao=duracao;

/* ---------- formas: arestas do Flash -> caminhos SVG ---------- */
const num=t=>{if(t[0]==='#'){const [i,f]=t.slice(1).split('.');let v=parseInt(i,16);if(v&0x800000)v-=0x1000000;return(v+(f?parseInt(f,16)/Math.pow(16,f.length):0))/20}return parseFloat(t)/20};
/** Lê o atributo edges em segmentos {a,c?,b} (c = controle de curva quadrática). */
F.arestas=s=>{const tk=(s||'').match(/[!|\/\[\]S]|#?[0-9A-Fa-f.\-]+/g)||[],seg=[];let i=0,p=null;const pr=()=>{const x=num(tk[i++]),y=num(tk[i++]);return{x,y}};
 while(i<tk.length){const c=tk[i++];if(c==='S'){i++;continue}if(c==='!'){p=pr()}else if(c==='|'||c==='/'){const b=pr();if(p)seg.push({a:p,b});p=b}else if(c==='['||c===']'){const cc=pr(),b=pr();if(p)seg.push({a:p,c:cc,b});p=b}}return seg};
const k=p=>Math.round(p.x*10)+','+Math.round(p.y*10),inv=s=>({a:s.b,c:s.c,b:s.a});
const caminho=lista=>{/* junta segmentos em contornos fechados quando possível */const por=new Map();lista.forEach((s,i)=>{const q=k(s.a);(por.get(q)||por.set(q,[]).get(q)).push(i)});const usado=new Uint8Array(lista.length);let d='';
 const f=v=>Math.round(v*100)/100;for(let i=0;i<lista.length;i++){if(usado[i])continue;let s=lista[i];usado[i]=1;const ini=k(s.a);d+='M'+f(s.a.x)+' '+f(s.a.y);
  for(let g=0;g<100000;g++){d+=s.c?'Q'+f(s.c.x)+' '+f(s.c.y)+' '+f(s.b.x)+' '+f(s.b.y):'L'+f(s.b.x)+' '+f(s.b.y);const fim=k(s.b);if(fim===ini){d+='Z';break}const c=(por.get(fim)||[]).find(j=>!usado[j]);if(c==null)break;usado[c]=1;s=lista[c]}}return d};
let gid=0;
/* máscara do Flash ignora transparência: tudo que tem alfa vira opaco */const OPACO='<filter id="astraOpaco" x="-50%" y="-50%" width="200%" height="200%" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 255 0"/></filter>';
/** Transformação de cor do Animate (multiplicadores, deslocamentos, tinta, brilho) como filtro SVG. */
/* ---------- filtros de exibição do Flash → filtros SVG (blur, brilho, sombra, ajuste de cor) e blendMode → mix-blend-mode ---------- */
F.perdas=new Set();let nFiltro=0;
const corF=(c,a)=>{const m=/^#?([0-9a-f]{6})$/i.exec(c||'');return{c:m?'#'+m[1]:'#000000',a:Math.max(0,Math.min(1,a==null?1:+a))}};
F.filtros=(el,defs)=>{const fl=filho(el,'filters');if(!fl)return[];const r=[],reg='x="-100%" y="-100%" width="300%" height="300%" color-interpolation-filters="sRGB"';
 for(const f of filhos(fl)){const n=f.localName,g=(k,p)=>f.hasAttribute(k)?+f.getAttribute(k):p,id='astraF'+(++nFiltro);
  if(n==='BlurFilter'){defs.push(`<filter id="${id}" ${reg}><feGaussianBlur stdDeviation="${g('blurX',4)/2} ${g('blurY',4)/2}"/></filter>`);r.push(id)}
  else if(n==='GlowFilter'||n==='DropShadowFilter'){if(f.getAttribute('inner')==='true'){F.perdas.add(n+' interno não é suportado (ignorado)');continue}const {c,a}=corF(f.getAttribute('color'),f.hasAttribute('alpha')?g('alpha',1):1),st=Math.max(0,g('strength',100))/100,bx=g('blurX',5)/2,by=g('blurY',5)/2;let dx=0,dy=0;if(n==='DropShadowFilter'){const d=g('distance',5),an=g('angle',45)*Math.PI/180;dx=+(Math.cos(an)*d).toFixed(2);dy=+(Math.sin(an)*d).toFixed(2)}
   const ko=f.getAttribute('knockout')==='true',oc=n==='DropShadowFilter'&&f.getAttribute('hideObject')==='true';
   defs.push(`<filter id="${id}" ${reg}><feGaussianBlur in="SourceAlpha" stdDeviation="${bx} ${by}" result="b"/><feOffset in="b" dx="${dx}" dy="${dy}" result="o"/><feComponentTransfer in="o" result="s"><feFuncA type="linear" slope="${st}"/></feComponentTransfer><feFlood flood-color="${c}" flood-opacity="${a}" result="c"/><feComposite in="c" in2="s" operator="in" result="g"/>${ko||oc?(ko?'<feComposite in="g" in2="SourceAlpha" operator="out"/>':''):'<feMerge><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge>'}</filter>`);r.push(id)}
  else if(n==='AdjustColorFilter'){const br=g('brightness',0)/100,ct=1+g('contrast',0)/100,sa=1+g('saturation',0)/100,hu=g('hue',0);const ic=.5*(1-ct)+br;defs.push(`<filter id="${id}" ${reg}><feColorMatrix type="saturate" values="${Math.max(0,sa)}"/><feColorMatrix type="hueRotate" values="${hu}"/><feComponentTransfer><feFuncR type="linear" slope="${ct}" intercept="${ic}"/><feFuncG type="linear" slope="${ct}" intercept="${ic}"/><feFuncB type="linear" slope="${ct}" intercept="${ic}"/></feComponentTransfer></filter>`);r.push(id)}
  else F.perdas.add(n+' não é suportado (ignorado)')}
 return r};
const BLEND={multiply:'multiply',screen:'screen',overlay:'overlay',darken:'darken',lighten:'lighten',difference:'difference',hardlight:'hard-light',add:'plus-lighter'};
F.misturar=el=>{const b=el.getAttribute&&el.getAttribute('blendMode');if(!b||b==='normal'||b==='layer')return'';if(BLEND[b])return`mix-blend-mode:${BLEND[b]};`;F.perdas.add('blendMode "'+b+'" não é suportado (ignorado)');return''};
/** envolve o conteúdo já montado com filtros e modo de mistura do elemento (símbolo/bitmap) */
F.decorar=(el,dentro,defs)=>{let o=dentro;for(const id of F.filtros(el,defs))o=`<g filter="url(#${id})">${o}</g>`;const m=F.misturar(el);return m?`<g style="${m}">${o}</g>`:o};
F.filtroCor=(ct,defs)=>{if(!ct)return'';const n=(k,p)=>ct.hasAttribute(k)?+ct.getAttribute(k):p;let rm=n('redMultiplier',1),gm=n('greenMultiplier',1),bm=n('blueMultiplier',1),am=n('alphaMultiplier',1),ro=n('redOffset',0),go=n('greenOffset',0),bo=n('blueOffset',0),ao=n('alphaOffset',0);
 const tm=n('tintMultiplier',0),tc=ct.getAttribute('tintColor');if(tm&&/^#[0-9a-f]{6}$/i.test(tc||'')){rm=gm=bm=1-tm;ro=tm*parseInt(tc.slice(1,3),16);go=tm*parseInt(tc.slice(3,5),16);bo=tm*parseInt(tc.slice(5,7),16)}
 const br=n('brightness',0);if(br>0){rm=gm=bm=1-br;ro=go=bo=br*255}else if(br<0){rm=gm=bm=1+br}
 if(rm===1&&gm===1&&bm===1&&!ro&&!go&&!bo&&!ao)return am<1?` opacity="${am}"`:'';const id='cf'+(++gid);
 defs.push(`<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${rm} 0 0 0 ${ro/255} 0 ${gm} 0 0 ${go/255} 0 0 ${bm} 0 ${bo/255} 0 0 0 ${am} ${ao/255}"/></filter>`);return` filter="url(#${id})"`};
const pintura=(el,defs)=>{/* el = SolidColor | LinearGradient | RadialGradient | BitmapFill */
 if(!el)return'none';if(el.localName==='SolidColor'){const a=el.getAttribute('alpha');return{cor:cor(el.getAttribute('color')||'#000000'),a:a==null?1:+a}}
 if(/Gradient$/.test(el.localName)){const id='gr'+(++gid),m=matriz(el),st=filhos(el,'GradientEntry').map(e=>`<stop offset="${+e.getAttribute('ratio')||0}" stop-color="${cor(e.getAttribute('color')||'#000000')}" stop-opacity="${e.getAttribute('alpha')??1}"/>`).join('');
  defs.push(el.localName==='LinearGradient'?`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="-819.2" y1="0" x2="819.2" y2="0" gradientTransform="matrix(${m.join(' ')})">${st}</linearGradient>`:`<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="819.2" gradientTransform="matrix(${m.join(' ')})">${st}</radialGradient>`);return{cor:`url(#${id})`,a:1}}
 return{cor:'#888888',a:1}};
F.forma=(el,defs)=>{const fills=new Map(),strokes=new Map();for(const s of filhos(filho(el,'fills'),'FillStyle'))fills.set(s.getAttribute('index'),pintura(s.firstElementChild,defs));
 for(const s of filhos(filho(el,'strokes'),'StrokeStyle')){const st=s.firstElementChild;if(!st)continue;const p=pintura(filho(filho(st,'fill'))||st.querySelector('SolidColor'),defs);strokes.set(s.getAttribute('index'),{...p,w:+(st.getAttribute('weight')||1),cap:st.getAttribute('caps')==='none'?'butt':st.getAttribute('caps')==='square'?'square':'round',join:st.getAttribute('joints')==='miter'?'miter':st.getAttribute('joints')==='bevel'?'bevel':'round'})}
 const porFill=new Map(),porTraco=new Map();for(const e of filhos(filho(el,'edges'),'Edge')){const segs=F.arestas(e.getAttribute('edges'));if(!segs.length)continue;const f0=e.getAttribute('fillStyle0'),f1=e.getAttribute('fillStyle1'),s=e.getAttribute('strokeStyle');
  if(f1)(porFill.get(f1)||porFill.set(f1,[]).get(f1)).push(...segs);if(f0)(porFill.get(f0)||porFill.set(f0,[]).get(f0)).push(...segs.map(inv).reverse());if(s)(porTraco.get(s)||porTraco.set(s,[]).get(s)).push(...segs)}
 let o='';for(const[i,segs]of porFill){const p=fills.get(i);if(!p||p==='none')continue;o+=`<path d="${caminho(segs)}" fill="${p.cor}"${p.a<1?` fill-opacity="${p.a}"`:''}/>`}
 for(const[i,segs]of porTraco){const p=strokes.get(i);if(!p)continue;let d='';const f=v=>Math.round(v*100)/100;for(const s of segs)d+='M'+f(s.a.x)+' '+f(s.a.y)+(s.c?'Q'+f(s.c.x)+' '+f(s.c.y)+' ':'L')+f(s.b.x)+' '+f(s.b.y);o+=`<path d="${d}" fill="none" stroke="${p.cor}"${p.a<1?` stroke-opacity="${p.a}"`:''} stroke-width="${p.w}" stroke-linecap="${p.cap}" stroke-linejoin="${p.join}"/>`}return o};

/* ---------- desenho de símbolos e linhas do tempo ---------- */
/** Quadro interno de um símbolo gráfico mostrado no quadro f do pai. */
F.quadroInterno=(inst,f,inicio,tl)=>{if(inst.getAttribute('symbolType')==='movie clip'||inst.getAttribute('symbolType')==='button')return 0;const ff=+(inst.getAttribute('firstFrame')||0),lp=inst.getAttribute('loop')||'loop',n=duracao(tl);
 if(lp==='single frame')return Math.min(ff,n-1);const d=ff+Math.max(0,f-inicio);return lp==='play once'?Math.min(d,n-1):d%n};
/** SVG de um elemento. op.trocar: Map(elemento -> quadro forçado). */
F.elemento=(X,el,f,inicio,defs,op,prof)=>{if(prof>24)return'';const n=el.localName;
 if(n==='DOMShape')return`<g transform="matrix(${matriz(el).join(' ')})">${F.forma(el,defs)}</g>`;
 if(n==='DOMGroup')return`<g>${filhos(filho(el,'members')).map(m=>F.elemento(X,m,f,inicio,defs,op,prof+1)).join('')}</g>`;
 if(n==='DOMSymbolInstance'){const s=X.sim.get(el.getAttribute('libraryItemName'));if(!s)return'';const tl=filho(filho(s,'timeline'),'DOMTimeline');const q=op.trocar&&op.trocar.has(el)?op.trocar.get(el):F.quadroInterno(el,f,inicio,tl);
  const ct=filho(filho(el,'color'),'Color');if(el.getAttribute('isVisible')==='false')return'';const cf=op.mascara?'':F.filtroCor(ct,defs);
  return F.decorar(el,`<g transform="matrix(${matriz(el).join(' ')})"${cf}>${F.linha(X,tl,q,defs,op,prof+1)}</g>`,defs)}
 if(n==='DOMBitmapInstance'){const b=X.bmp&&X.bmp.get(el.getAttribute('libraryItemName'));if(!b)return'';return F.decorar(el,`<g transform="matrix(${matriz(el).join(' ')})"><image href="${b.url}" x="0" y="0" width="${b.w}" height="${b.h}"/></g>`,defs)}
 return''};
/** SVG de uma linha do tempo no quadro f (camadas de baixo para cima, com máscaras). op.so: Set de camadas permitidas nesta linha. */
F.linha=(X,tl,f,defs,op={},prof=0,so)=>{const cs=camadas(tl);let o='';const mascaras=new Map();
 for(let i=cs.length-1;i>=0;i--){const c=cs[i],t=c.getAttribute('layerType');if(t==='guide'||t==='folder'||t==='mask'||c.getAttribute('visible')==='false'&&false)continue;if(so&&!so.has(i))continue;
  const q=quadroEm(c,f);if(!q)continue;const ini=+q.getAttribute('index');let conteudo=filhos(filho(q,'elements')).map(e=>F.elemento(X,e,f,ini,defs,op,prof)).join('');if(!conteudo)continue;
  const pm=c.getAttribute('parentLayerIndex');if(pm!=null&&cs[+pm]&&cs[+pm].getAttribute('layerType')==='mask'){let id=mascaras.get(+pm);if(!id){id='mk'+(++gid);const mc=cs[+pm],mq=quadroEm(mc,f);const mconteudo=mq?filhos(filho(mq,'elements')).map(e=>F.elemento(X,e,f,+mq.getAttribute('index'),defs,{...op,mascara:1},prof)).join(''):'';if(!defs.includes(OPACO))defs.push(OPACO);defs.push(`<mask id="${id}" maskUnits="userSpaceOnUse" x="-100000" y="-100000" width="200000" height="200000" style="mask-type:alpha"><g filter="url(#astraOpaco)">${mconteudo}</g></mask>`);mascaras.set(+pm,id)}conteudo=`<g mask="url(#${id})">${conteudo}</g>`}
  o+=conteudo}return o};
F.svg=(conteudo,defs,vb)=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.join(' ')}"><defs>${defs.join('')}</defs>${conteudo}</svg>`;

/* ---------- montar o puppet: camadas viram partes, pontos de giro do Animate viram articulações ---------- */
/** Acha o símbolo do puppet: a instância do palco com mais camadas. */
F.puppetPrincipal=X=>{const cena=filhos(filho(X.doc,'timelines'),'DOMTimeline')[0];let melhor=null;
 for(const c of camadas(cena)){const q=quadroEm(c,0);if(!q)continue;for(const e of filhos(filho(q,'elements'),'DOMSymbolInstance')){const s=X.sim.get(e.getAttribute('libraryItemName'));if(!s)continue;const n=camadas(filho(filho(s,'timeline'),'DOMTimeline')).length;if(!melhor||n>melhor.n)melhor={inst:e,sim:s,n}}}
 if(!melhor)throw Error('não achei um símbolo de puppet no palco');return melhor};
/** Vistas do puppet = quadros-chave do símbolo principal. */
F.vistas=X=>{const p=F.puppetPrincipal(X),tl=filho(filho(p.sim,'timeline'),'DOMTimeline');return{lista:quadrosChave(tl),atual:F.quadroInterno(p.inst,0,0,tl),nome:p.sim.getAttribute('name')}};
const ehCabeca=n=>/head|cabe/i.test(n),TIPO=n=>/lip ?sync|mouth|boca/i.test(n)&&!/mask/i.test(n)?'boca':/blink|piscar|eyelid|p[aá]lpebra/i.test(n)?'olho':null;
/** Descreve as peças (sem desenhar): [{nome, svg, pai, pivo:{x,y} no palco, variantes:[svg...], grupo}] */
const decomp=m=>({a:Math.atan2(m[1],m[0])*180/Math.PI,sx:Math.hypot(m[0],m[1]),sy:Math.hypot(m[2],m[3]),tx:m[4],ty:m[5]});
const alfaDe=e=>{const c=filho(filho(e,'color'),'Color');return c&&c.hasAttribute('alphaMultiplier')?+c.getAttribute('alphaMultiplier'):1};
const elInst=q=>filhos(filho(q,'elements')).find(x=>/^DOM(SymbolInstance|BitmapInstance|Group|Shape)$/.test(x.localName));
/** instância de uma camada no quadro f, com interpolação de tween clássico (posição, rotação, escala, transparência, ponto de giro): {M,tp,al,tw} */
/** CustomEase do Flash: curva Bézier cúbica por partes com pontos (âncora,controle,controle,âncora,…) em 0..1; devolve y para o tempo x=t */
F.easeCustom=(pts,t)=>{if(!pts||pts.length<4||(pts.length-1)%3||pts.some(p=>!isFinite(p[0])||!isFinite(p[1])))return t;t=Math.max(0,Math.min(1,t));
 for(let i=0;i+3<pts.length;i+=3){const [p0,p1,p2,p3]=[pts[i],pts[i+1],pts[i+2],pts[i+3]];if(t<=p3[0]||i+4>=pts.length){const B=(u,k)=>{const v=1-u;return v*v*v*p0[k]+3*v*v*u*p1[k]+3*v*u*u*p2[k]+u*u*u*p3[k]};let lo=0,hi=1;for(let k=0;k<30;k++){const m=(lo+hi)/2;if(B(m,0)<t)lo=m;else hi=m}return B((lo+hi)/2,1)}}return t};
const instEm=(c,f)=>{const q=c&&quadroEm(c,f),e=q&&elInst(q);if(!e)return null;let M=matriz(e),al=alfaDe(e),tw=false;const tp=pontoGiro(e);
 if(q.getAttribute('tweenType')==='motion'){const fr=filhos(filho(c,'frames'),'DOMFrame'),nx=fr[fr.indexOf(q)+1],e2=nx&&elInst(nx);if(e2){const ini=+q.getAttribute('index'),d=+(q.getAttribute('duration')||1);let t=Math.max(0,Math.min(1,(f-ini)/d));tw=true;
   const ce=filho(filho(q,'tweens'),'CustomEase');if(ce){const pts=filhos(ce,'Point').map(p=>[+p.getAttribute('x'),+p.getAttribute('y')]);t=F.easeCustom(pts,t)}else{
   const ac=+(q.getAttribute('acceleration')||0)/100;if(ac>0)t=1-Math.pow(1-t,1+ac);else if(ac<0)t=Math.pow(t,1-ac)}
   const M2=matriz(e2),dir=q.getAttribute('motionTweenRotate'),n=+(q.getAttribute('motionTweenRotateTimes')||0),L=(x,y)=>x+(y-x)*t;
   if(dir==='clockwise'||dir==='counter-clockwise'){const A=decomp(M),B=decomp(M2);let da=B.a-A.a;while(da>180)da-=360;while(da<-180)da+=360;if(dir==='clockwise'){if(da<0)da+=360;da+=360*n}else{if(da>0)da-=360;da-=360*n}
    const an=(A.a+da*t)*Math.PI/180,sx=L(A.sx,B.sx),sy=L(A.sy,B.sy),k=Math.atan2(M[3],M[2])-Math.atan2(M[1],M[0]);/* cisalhamento mantido do quadro inicial */M=[Math.cos(an)*sx,Math.sin(an)*sx,Math.cos(an+k)*sy,Math.sin(an+k)*sy,L(A.tx,B.tx),L(A.ty,B.ty)]}
   else M=M.map((v,i)=>L(v,M2[i]));al=L(al,alfaDe(e2))}}
 return{M,tp,al,tw}};
/** informação absoluta de uma peça: ângulo, ponto de giro no palco, escala, transparência. */
const infoDe=(M0,I,Mpre,alPre)=>{if(!I)return null;const M=mult(M0,Mpre?mult(Mpre,I.M):I.M),p=aplicar(M,I.tp.x,I.tp.y);return{a:Math.atan2(M[1],M[0])*180/Math.PI,x:p.x,y:p.y,s:Math.hypot(M[0],M[1])||1,al:I.al*(alPre??1),tw:I.tw}};
F.pecas=(X,vista,maxVar=16)=>{const P=F.puppetPrincipal(X),tl=filho(filho(P.sim,'timeline'),'DOMTimeline'),M0=matriz(P.inst),r=[];
 const desenhar=(fn)=>{const defs=[];const c=fn(defs);return{c,defs}};
 /* cada instância de cada camada do puppet (no quadro da vista) vira uma peça; a cabeça é aberta em sub-peças */
 const cs=camadas(tl);
 for(let i=cs.length-1;i>=0;i--){const c=cs[i],t=c.getAttribute('layerType');if(t==='guide'||t==='folder'||t==='mask')continue;const q=quadroEm(c,vista);if(!q)continue;const ini=+q.getAttribute('index');
  const els=filhos(filho(q,'elements'));if(!els.length)continue;const nomeC=c.getAttribute('name')||('camada '+i);
  const inst=els.find(e=>e.localName==='DOMSymbolInstance'),s=inst&&X.sim.get(inst.getAttribute('libraryItemName')),nomeS=s?s.getAttribute('name').replace(/.*\//,''):'';
  const pivo=inst?(()=>{const M=mult(M0,matriz(inst)),p=pontoGiro(inst);return aplicar(M,p.x,p.y)})():null;
  const so=new Set([i]),base=desenhar(defs=>`<g transform="matrix(${M0.join(' ')})">${F.linha(X,tl,vista,defs,{},0,so)}</g>`);
  if(inst&&s&&(ehCabeca(nomeC)||ehCabeca(nomeS))){/* cabeça: um nível a mais */const ti=filho(filho(s,'timeline'),'DOMTimeline'),qi=F.quadroInterno(inst,vista,ini,ti),Mi=mult(M0,matriz(inst)),cs2=camadas(ti),idx=r.length;
   r.push({nome:nomeC,pai:null,pivo,svg:null,rast:v=>infoDe(M0,instEm(c,v))});
   for(let j=cs2.length-1;j>=0;j--){const c2=cs2[j],t2=c2.getAttribute('layerType');if(t2==='guide'||t2==='folder'||t2==='mask')continue;const q2=quadroEm(c2,qi);if(!q2)continue;const i2=filhos(filho(q2,'elements'),'DOMSymbolInstance')[0],nome2=c2.getAttribute('name')||('parte '+j);
    const s2=i2&&X.sim.get(i2.getAttribute('libraryItemName')),nomeS2=s2?s2.getAttribute('name'):'',grupo=TIPO(nome2)||TIPO(nomeS2.replace(/.*\//,''));const so2=new Set([j]);
    const um=(trocar)=>desenhar(defs=>`<g transform="matrix(${Mi.join(' ')})">${F.linha(X,ti,qi,defs,{trocar},1,so2)}</g>`);
    const p2=i2?(()=>{const M=mult(Mi,matriz(i2)),p=pontoGiro(i2);return aplicar(M,p.x,p.y)})():null;let variantes=null;
    if(grupo&&s2&&i2.getAttribute('symbolType')!=='movie clip'){const t3=filho(filho(s2,'timeline'),'DOMTimeline'),qa=F.quadroInterno(i2,qi,+q2.getAttribute('index'),t3),q0=Math.max(...quadrosChave(t3).filter(k=>k<=qa),0),ks0=F.mesmoConjunto(t3,q0).filter(k=>k!==q0),ks=[q0,...(ks0.length>maxVar-1?Array.from({length:maxVar-1},(_,k)=>ks0[Math.round(k*(ks0.length-1)/(maxVar-2))]):ks0)];/* 1º = pose do autor */if(ks.length>1)variantes=ks.map(kf=>um(new Map([[i2,kf]])))}
    r.push({nome:nome2,pai:idx,pivo:p2,grupo:variantes?grupo:null,variantes,svg:variantes?null:um(),rast:v=>{const h=instEm(c,v),a=instEm(c2,qi);if(!h||!a)return null;const r=infoDe(M0,a,h.M,h.al);if(r)r.tw=r.tw||h.tw;return r}})}
   continue}
  if(inst&&s&&/wing|asa/i.test(nomeC+' '+nomeS)&&inst.getAttribute('symbolType')!=='movie clip'){/* asa com quadros de bater: cada quadro vira variante, começando pelo quadro de repouso */const t3=filho(filho(s,'timeline'),'DOMTimeline'),ks=quadrosChave(t3),q0=F.quadroInterno(inst,vista,ini,t3);
   if(ks.length>1){const kq=Math.max(...ks.filter(k=>k<=q0),ks[0]),ord=[...ks.filter(k=>k>=kq),...ks.filter(k=>k<kq)].slice(0,maxVar);/* 1º = quadro-chave que contém a pose do autor */r.push({nome:nomeC,pai:null,pivo,grupo:'asa',variantes:ord.map(kf=>desenhar(defs=>`<g transform="matrix(${M0.join(' ')})">${F.linha(X,tl,vista,defs,{trocar:new Map([[inst,kf]])},0,so)}</g>`))});continue}}
  r.push({nome:nomeC,pai:null,pivo,svg:base,rast:v=>infoDe(M0,instEm(c,v))})}
 F.encadear(r);return r};
/** Rigs com camadas soltas ("Perna ► Coxa", "Perna ► Casco"): liga as partes pelo nome do autor.
    Se o prefixo for o nome de outra parte, ela é a mãe; senão as partes do mesmo grupo formam uma corrente de cima para baixo. */
F.encadear=r=>{const sep=/\s*(?:►|>|\/|::)\s*/,norm=s=>s.trim().split(sep).join(' ► '),topo=r.map((p,i)=>({p,i})).filter(x=>x.p.pai==null&&x.p.pivo&&sep.test(x.p.nome)),porNome=new Map(topo.map(x=>[norm(x.p.nome),x.i])),grupos=new Map();
 for(const x of topo){const partes=norm(x.p.nome).split(' ► ');if(partes.length<2)continue;const pre=partes.slice(0,-1).join(' ► '),mae=porNome.get(pre);if(mae!=null&&mae!==x.i){x.p.pai=mae;continue}(grupos.get(pre)||grupos.set(pre,[]).get(pre)).push(x)}
 for(const g of grupos.values()){if(g.length<2||!/leg|perna|pata|arm|bra[cç]o|wing|asa|tail|cauda/i.test(g[0].p.nome))continue;g.sort((a,b)=>a.p.pivo.y-b.p.pivo.y);for(let k=1;k<g.length;k++)if(g[k].p.pai==null)g[k].p.pai=g[k-1].i}};/** Quadros-chave das camadas "de boca/olho" que aparecem na pose atual (o autor costuma separar Feliz/Triste/Outros em camadas). */
F.mesmoConjunto=(tl,q0)=>{const cs=camadas(tl).filter(c=>!/nostril|nariz|layer \d+$/i.test(c.getAttribute('name')||'')),vis=cs.filter(c=>{const q=quadroEm(c,q0);return q&&filhos(filho(q,'elements')).length});if(!vis.length)return quadrosChave(tl);
 return[...new Set(vis.flatMap(c=>filhos(filho(c,'frames'),'DOMFrame').filter(q=>filhos(filho(q,'elements')).length).map(q=>+q.getAttribute('index'))))].sort((a,b)=>a-b)};

/** Pose do puppet em cada quadro do palco: [{f,v}] onde v = quadro interno do símbolo principal (só as mudanças). Movie clips também tocam. */
F.instEm=instEm;F.poses=(X,maxF=1200)=>{const P=F.puppetPrincipal(X),nome=P.inst.getAttribute('libraryItemName'),tl=filho(filho(P.sim,'timeline'),'DOMTimeline'),cena=filhos(filho(X.doc,'timelines'),'DOMTimeline')[0],n=duracao(tl),out=[];if(!cena||n<2)return null;
 for(const c of camadas(cena)){const ps=[];for(const q of filhos(filho(c,'frames'),'DOMFrame')){const i=filhos(filho(q,'elements'),'DOMSymbolInstance').find(e=>e.getAttribute('libraryItemName')===nome);if(!i)continue;const ini=+q.getAttribute('index'),d=Math.min(+(q.getAttribute('duration')||1),maxF);
   for(let k=0;k<d&&ini+k<maxF;k++){const f=ini+k,ty=i.getAttribute('symbolType'),ff=+(i.getAttribute('firstFrame')||0),lp=i.getAttribute('loop')||'loop';let v;
    if(ty==='graphic'||!ty){v=F.quadroInterno(i,f,ini,tl)}else v=(ff+k)%n;
    if(!ps.length||ps[ps.length-1].v!==v)ps.push({f,v})}}
  if(ps.length>out.length)out.splice(0,out.length,...ps)}
 return out.length>1?out:null};
g.Fla2D=F})(typeof window!=='undefined'?window:globalThis);
