/* Compatibilidade extra com Flash/Animate: pasta XFL, .zip de XFL, SWF (limitado), animação do palco e exportação XFL/.fla.
   Nada daqui executa ActionScript: scripts (DOMFrame/Script, DoAction, DoABC) são só lidos como dado e descartados. */
(()=>{const F=window.Fla2D;if(!F)return;const N=window.Estudio2D,td=new TextDecoder();
const esc=s=>String(s).replace(/[<>&"]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'}[c]));
/* ---------- entrada: pasta XFL e zip com pasta ---------- */
const limpaNome=n=>n.replace(/\\/g,'/').replace(/^\.\//,'');
F.leitorZip=async buf=>{const z=await F.lerZip(buf);let pre='';if(!z.nomes.includes('DOMDocument.xml')){const d=z.nomes.find(n=>/(^|\/)DOMDocument\.xml$/.test(n));if(d)pre=d.slice(0,-'DOMDocument.xml'.length)}
 if(!pre)return z;return{nomes:z.nomes.filter(n=>n.startsWith(pre)).map(n=>n.slice(pre.length)),ler:n=>z.ler(pre+n),texto:n=>z.texto(pre+n)}};
/** arquivos de uma pasta XFL (input webkitdirectory) → leitor {nomes,ler,texto}; raiz = pasta que tem DOMDocument.xml */
F.leitorArquivos=files=>{const L=[...files].map(f=>({f,n:limpaNome(f.webkitRelativePath||f.name)}));const d=L.find(x=>/(^|\/)DOMDocument\.xml$/.test(x.n));if(!d)throw Error('a pasta não tem DOMDocument.xml (escolha a pasta do .xfl)');
 const pre=d.n.slice(0,-'DOMDocument.xml'.length),M=new Map(L.filter(x=>x.n.startsWith(pre)).map(x=>[x.n.slice(pre.length),x.f]));if(M.size>5000)throw Error('pasta grande demais');
 const ler=async n=>{const f=M.get(n);if(!f)return null;if(f.size>40*2**20)throw Error('arquivo interno grande demais: '+n);return new Uint8Array(await f.arrayBuffer())};
 return{nomes:[...M.keys()],ler,texto:async n=>{const b=await ler(n);return b&&td.decode(b)}}};
/* ---------- animação do palco (quadros-chave do símbolo principal) ---------- */
const fs=(e,n)=>[...(e?e.children:[])].filter(c=>!n||c.localName===n);
/** lê os quadros-chave do puppet na linha do tempo principal: [{f,x,y,rot,esc,e}] (valores do palco, em px) */
F.animacao=X=>{const P=F.puppetPrincipal(X),nome=P.inst.getAttribute('libraryItemName'),cena=fs(fs(X.doc,'timelines')[0],'DOMTimeline')[0];if(!cena)return null;
 let melhor=null;for(const c of fs(fs(cena,'layers')[0],'DOMLayer')){const ks=[];for(const q of fs(fs(c,'frames')[0],'DOMFrame')){const i=fs(fs(q,'elements')[0],'DOMSymbolInstance').find(e=>e.getAttribute('libraryItemName')===nome);if(!i)continue;
   const m=fs(fs(i,'matrix')[0],'Matrix')[0],g=k=>m&&m.hasAttribute(k)?+m.getAttribute(k):null,a=g('a')??1,b=g('b')??0,tp=fs(fs(i,'transformationPoint')[0],'Point')[0],px=tp?+(tp.getAttribute('x')||0):0,py=tp?+(tp.getAttribute('y')||0):0,
   c2=g('c')??0,d=g('d')??1,tx=g('tx')??0,ty=g('ty')??0,tw=q.getAttribute('tweenType'),ac=+(q.getAttribute('acceleration')||0);
   ks.push({f:+q.getAttribute('index'),x:a*px+c2*py+tx,y:b*px+d*py+ty,rot:Math.atan2(b,a)*180/Math.PI,esc:Math.hypot(a,b)||1,e:tw==='motion'?(ac<0?'entrada':ac>0?'saida':'linear'):'degrau'})}
  if(ks.length>(melhor?melhor.length:0))melhor=ks}
 return melhor&&melhor.length>1?melhor:null};
/** aplica a animação ao boneco recém-criado (k = escala usada ao montar, fps do projeto, frameRate do .fla) */
F.aplicarAnimacao=(o,ks,k,fps,frameRate)=>{const a=ks[0],r=fps/(frameRate||fps);let n=0;
 for(const q of ks){const f=Math.round(q.f*r),e=q.e,prev=ks[ks.indexOf(q)-1];void prev;
  N.chave(o,'x',f,Math.round((o.base.x+(q.x-a.x)*k)*10)/10,e);N.chave(o,'y',f,Math.round((o.base.y+(q.y-a.y)*k)*10)/10,e);
  if(ks.some(z=>Math.abs(z.rot-a.rot)>.5))N.chave(o,'rot',f,Math.round(((o.base.rot||0)+q.rot-a.rot)*10)/10,e);
  if(ks.some(z=>Math.abs(z.esc/a.esc-1)>.01))N.chave(o,'esc',f,Math.round(k*q.esc/a.esc*1000)/1000,e);n++}
 return n};
/** pts [{f,v,tw}] → chaves independentes da propriedade (descarta repetidas e colineares dentro de tween) */
F.serieChaves=(o,prop,id,pts,pad,eps,k)=>{const rd=(v,k)=>Math.round(v*k)/k;/* pts [{f,v,tw}] → chaves independentes */const u=[];for(const p of pts)if(p&&p.v!=null){if(u.length&&u[u.length-1].f===p.f)u[u.length-1]=p;else u.push(p)}
  if(!u.length||!u.some(p=>Math.abs(p.v-pad)>eps))return 0;let n=0,ult=null;
  for(let i=0;i<u.length;i++){const p=u[i],a=u[i-1],b=u[i+1];if(a&&b&&p.tw&&a.tw!==false&&Math.abs((p.v-a.v)/(p.f-a.f)-(b.v-p.v)/(b.f-p.f))<eps/10&&b.tw)continue;/* ponto colinear dentro de um tween */
   if(ult&&Math.abs(ult.v-p.v)<eps&&(!b||Math.abs(b.v-p.v)<eps||!p.tw)&&i>0&&(!b||Math.abs(b.v-p.v)<eps))continue;
   N.chave(o,prop+':'+id,p.f,rd(p.v,k),(b&&p.tw)?'linear':'degrau');ult=p;n++}return n};
/** poses do puppet ao longo do tempo → trilhas por parte: 'p:' rotação, 'px:'/'py:' posição, 'ps:' escala, 'pa:' transparência; chaves independentes por propriedade, interpolação linear nos tweens */
F.aplicarPoses=(o,X,R,fps,frameRate)=>{const po=F.poses(X);if(!po)return 0;const r=fps/(frameRate||fps),{lista,mapa,vista}=R,cnt=R.cnt||new Map(),s=R.s||1,x0=R.x0||0,y0=R.y0||0,W=R.W||0,H=R.H||0,rd=(v,k)=>Math.round(v*k)/k;
 const ok=i=>{const q=lista[i];return q&&q.rast&&mapa.has(i)};const pai=i=>{const p=lista[i].pai;return p!=null&&ok(p)?p:null};
 const I0=lista.map((q,i)=>ok(i)?q.rast(vista):null);
 /* amostras por peça: absoluto (ângulo contínuo, escala, alfa, ponto de giro) */
 const S=lista.map(()=>[]);const fr=po.map(p=>Math.round(p.f*r));
 for(let i=0;i<lista.length;i++){if(!ok(i)||!I0[i])continue;let ant=null;
  po.forEach((p,k)=>{const I=lista[i].rast(p.v);if(!I){S[i].push(null);return}let a=I.a-I0[i].a;if(ant!=null)while(a-ant>180)a-=360,0;if(ant!=null)while(ant-a>180)a+=360;ant=a;S[i].push({f:fr[k],a,s:I.s/I0[i].s,al:I0[i].al?I.al/I0[i].al:I.al,px:(I.x-(R.cx||0))*s-x0,py:(I.y-(R.cy||0))*s-y0,tw:I.tw})})}
 let n=0;
 for(let i=0;i<lista.length;i++){if(!ok(i)||!I0[i])continue;const q=lista[i],pi=pai(i),c=cnt.get(i)||1,ini=mapa.get(i);
  const A=S[i],AP=pi!=null?S[pi]:null,ang=[],esc=[],alf=[],xs=[],ys=[];
  A.forEach((a,k)=>{if(!a)return;const ap=AP?AP[k]:null;if(AP&&!ap)return;
   let da=a.a-(ap?ap.a:0);ang.push({f:a.f,v:da,tw:a.tw});esc.push({f:a.f,v:a.s/(ap?ap.s:1),tw:a.tw});alf.push({f:a.f,v:a.al/(ap?ap.al:1),tw:a.tw});
   if(q.pivo){if(!ap){xs.push({f:a.f,v:a.px-W/2,tw:a.tw});ys.push({f:a.f,v:a.py-H/2,tw:a.tw})}else{const th=ap.a*Math.PI/180,dx=(a.px-ap.px)/ap.s,dy=(a.py-ap.py)/ap.s,cs=Math.cos(-th),sn=Math.sin(-th);xs.push({f:a.f,v:dx*cs-dy*sn,tw:a.tw});ys.push({f:a.f,v:dx*sn+dy*cs,tw:a.tw})}}});
  /* a rotação relativa deve ser contínua */for(let k=1;k<ang.length;k++){while(ang[k].v-ang[k-1].v>180)ang[k].v-=360;while(ang[k-1].v-ang[k].v>180)ang[k].v+=360}
  /* valor de repouso para posição = o que montar() deu à peça (pivô da vista) → só grava se mexe de verdade */
  for(let j=0;j<c;j++){const pt=o.partes[ini+j+1];if(!pt)continue;
   n+=F.serieChaves(o,'p',pt.id,ang,0,.5,10);n+=F.serieChaves(o,'ps',pt.id,esc,1,.01,1000);n+=F.serieChaves(o,'pa',pt.id,alf,1,.01,1000);
   if(xs.length){const bx=pt.x,by=pt.y;n+=F.serieChaves(o,'px',pt.id,xs,bx,.75,10);n+=F.serieChaves(o,'py',pt.id,ys,by,.75,10)}}}
 return n};
/* ---------- ZIP (sem compressão) e exportação XFL/.fla ---------- */
const T=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
F.crc32=u=>{let c=0xFFFFFFFF;for(let i=0;i<u.length;i++)c=T[(c^u[i])&255]^(c>>>8);return(c^0xFFFFFFFF)>>>0};
/** itens: [[nome,Uint8Array|string]] → Uint8Array de um .zip (armazenado). A ordem é mantida (mimetype primeiro). */
F.zipar=itens=>{const te=new TextEncoder(),loc=[],cen=[];let off=0;const u16=v=>[v&255,v>>8&255],u32=v=>[v&255,v>>8&255,v>>16&255,v>>>24&255];
 for(const[nome,c]of itens){const nb=te.encode(nome),d=typeof c==='string'?te.encode(c):c,crc=F.crc32(d),h=[0x50,0x4b,3,4,...u16(20),...u16(0x0800),...u16(0),...u16(0),...u16(0x21),...u32(crc),...u32(d.length),...u32(d.length),...u16(nb.length),...u16(0)];
  loc.push(Uint8Array.from(h),nb,d);cen.push([nb,crc,d.length,off]);off+=h.length+nb.length+d.length}
 let ct=0;const cd=[];for(const[nb,crc,len,o]of cen){const h=Uint8Array.from([0x50,0x4b,1,2,...u16(20),...u16(20),...u16(0x0800),...u16(0),...u16(0),...u16(0x21),...u32(crc),...u32(len),...u32(len),...u16(nb.length),...u16(0),...u16(0),...u16(0),...u16(0),...u32(0),...u32(o)]);cd.push(h,nb);ct+=h.length+nb.length}
 const fim=Uint8Array.from([0x50,0x4b,5,6,0,0,0,0,...u16(cen.length),...u16(cen.length),...u32(ct),...u32(off),0,0]);const todos=[...loc,...cd,fim],R=new Uint8Array(todos.reduce((s,x)=>s+x.length,0));let p=0;for(const x of todos){R.set(x,p);p+=x.length}return R};
const dataParaBytes=u=>{const m=/^data:image\/(png|jpeg|webp|gif);base64,(.+)$/.exec(u||'');if(!m)return null;const b=atob(m[2]),r=new Uint8Array(b.length);for(let i=0;i<b.length;i++)r[i]=b.charCodeAt(i);return{ext:m[1]==='jpeg'?'jpg':m[1],bytes:r}};
const slug=(s,u)=>{const b=String(s||'parte').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\w ]/g,'').trim().replace(/\s+/g,'_').slice(0,30)||'parte';let x=b,k=2;while(u.has(x))x=b+'_'+k++;u.add(x);return x};
const num=v=>Math.round(v*1000)/1000;
/** boneco → pacote XFL. Mantém desenhos, camadas (uma por parte, hierarquia no nome "Pai ► Filho"), pivôs, variantes de boca/olho (quadros-chave de uma camada) e
    a animação do palco (x/y/rot/esc). recursos = projeto.recursos. Retorna Uint8Array (.zip): salve como .fla (CS5+) ou .xfl.zip. */
F.exportar=(o,recursos,{largura=1280,altura=720,fps=24}={})=>{
 if(!o||o.tipo!=='boneco')throw Error('escolha um boneco para exportar');let vazias=0;const M=N.locais(o,{partes:{}}),nomes=new Set(),midia=[],med=new Map(),partes=(o.partes||[]).filter(p=>p.id!=='raiz'),usado=new Set();
 const nomeCad=p=>{const c=[];for(let q=p;q&&q.id!=='raiz';q=q.pai?N.parte(o,q.pai):null)c.unshift(q.id);return c.join(' ► ')};
 const bm=p=>{const d=p.desenho||{};if(d.tipo!=='imagem')return null;const u=recursos[d.rec],b=dataParaBytes(u);if(!b)return null;let n=med.get(d.rec);if(!n){n=slug(p.id,nomes)+'.'+b.ext;med.set(d.rec,n);midia.push([n,b.bytes])}return{n,d}};
 const inst=(p,b)=>{const m=M[p.id],c=Math.cos(m.a),s=Math.sin(m.a),ox=b.d.ix||0,oy=b.d.iy||0;/* imagem desenhada em (ix,iy) do pivô da parte, girando com ela */
  return`<DOMBitmapInstance libraryItemName="${esc(b.n)}"><matrix><Matrix a="${num(c)}" b="${num(s)}" c="${num(-s)}" d="${num(c)}" tx="${num(m.x+ox*c-oy*s)}" ty="${num(m.y+ox*s+oy*c)}"/></matrix></DOMBitmapInstance>`};
 const sim=slug(o.nome||'Puppet',usado),extra=[],cab=n=>/head|cabe/i.test(n),I0='<matrix><Matrix a="1" b="0" c="0" d="1" tx="0" ty="0"/></matrix>',cabC='<DOMFrame index="0" duration="1" keyMode="9728"><elements>',
  fazCam=(lista,plano)=>{const grupos=new Map(),cs=[];for(const p of lista){const t=p.desenho&&p.desenho.troca,b=bm(p);if(!b){vazias++;continue}
    if(t&&t.grupo){/* várias camadas podem ter o mesmo nome de grupo (ex.: 3 bocas): cada conjunto é separado quando o índice de variante se repete */const ch=(p.pai||'')+'|'+t.grupo;let lst=grupos.get(ch);if(!lst)grupos.set(ch,lst=[]);let c=lst.find(g=>!g.q.some(q=>q.i===t.i)&&Math.abs(g.px-M[p.id].x)<1e-6&&Math.abs(g.py-M[p.id].y)<1e-6)||lst.find(g=>!g.q.some(q=>q.i===t.i));if(!c){c={nome:(plano&&p.pai&&p.pai!=='raiz'?nomeCad(N.parte(o,p.pai))+' ► ':'')+t.grupo,z:p.z,q:[],px:M[p.id].x,py:M[p.id].y};lst.push(c);cs.push(c)}c.q.push({i:t.i,x:inst(p,b)})}
    else cs.push({nome:plano?nomeCad(p):p.id,z:p.z,q:[{i:0,x:inst(p,b)}],px:M[p.id].x,py:M[p.id].y})}return cs},
  simples=(sn,nome,xml)=>{extra.push([sn,`<DOMSymbolItem xmlns="http://ns.adobe.com/xfl/2008/" name="${esc(sn)}" symbolType="graphic"><timeline><DOMTimeline name="${esc(sn)}"><layers>${xml}</layers></DOMTimeline></timeline></DOMSymbolItem>`])},
  instXml=(sn,px,py)=>`<DOMSymbolInstance libraryItemName="${esc(sn)}" symbolType="graphic" loop="loop">${I0}<transformationPoint><Point x="${num(px)}" y="${num(py)}"/></transformationPoint></DOMSymbolInstance>`,
  /* variantes (boca/olho/asa) = símbolo aninhado com um quadro por variante, como nos puppets do Flash */
  camXml=c=>{if(c.comp)return`<DOMLayer name="${esc(c.nome)}"><frames>${cabC}${instXml(c.comp,c.px,c.py)}</elements></DOMFrame></frames></DOMLayer>`;c.q.sort((a,b)=>a.i-b.i);
   if(c.q.length===1)return`<DOMLayer name="${esc(c.nome)}"><frames>${cabC}${c.q[0].x}</elements></DOMFrame></frames></DOMLayer>`;
   const curto=c.nome.split(' ► ').pop(),sn=slug(sim+'_'+curto,usado);simples(sn,curto,`<DOMLayer name="${esc(curto)}"><frames>${c.q.map((q,i)=>`<DOMFrame index="${i}" duration="1" keyMode="9728"><elements>${q.x}</elements></DOMFrame>`).join('')}</frames></DOMLayer>`);
   return`<DOMLayer name="${esc(c.nome)}"><frames>${cabC}${instXml(sn,c.px,c.py)}</elements></DOMFrame></frames></DOMLayer>`},
  filhos=h=>partes.filter(p=>{if(p===h)return false;for(let q=p;q&&q.id!=='raiz';q=q.pai?N.parte(o,q.pai):null)if(q.id===h.id)return true;return false}),tratados=new Set(),camadas=[];
 /* a cabeça vira um símbolo com seus olhos/boca/etc. dentro (é assim que o leitor — e os puppets do Flash — a reconhecem) */
 for(const h of partes.filter(p=>cab(p.id)&&!tratados.has(p))){const d=filhos(h);if(!d.length)continue;const sub=fazCam([h,...d],false).sort((a,b)=>b.z-a.z);if(!sub.length)continue;const sn=slug(sim+'_'+h.id,usado);simples(sn,h.id,sub.map(camXml).join(''));[h,...d].forEach(x=>tratados.add(x));camadas.push({nome:nomeCad(h),z:h.z,comp:sn,px:M[h.id].x,py:M[h.id].y})}
 camadas.push(...fazCam(partes.filter(p=>!tratados.has(p)),true));
 if(!camadas.length)throw Error('este boneco não tem partes com imagem para exportar');camadas.sort((a,b)=>b.z-a.z);
 const lay=camadas.map(camXml).join(''),simXml=`<DOMSymbolItem xmlns="http://ns.adobe.com/xfl/2008/" name="${esc(sim)}" symbolType="graphic"><timeline><DOMTimeline name="${esc(sim)}"><layers>${lay}</layers></DOMTimeline></timeline></DOMSymbolItem>`;
 /* palco: uma camada com o símbolo e as trilhas x/y/rot/esc como interpolação clássica */
 const tr=o.trilhas||{},fr=[...new Set(['x','y','rot','esc'].flatMap(k=>(tr[k]||[]).map(q=>q.f)))].sort((a,b)=>a-b),b0=o.base,val=(k,f)=>tr[k]&&tr[k].length?N.valor(tr[k],f,b0[k]):b0[k];
 const quadro=(f,dur,e,ultimo)=>{const r=val('rot',f)*Math.PI/180,s=val('esc',f)*((b0.esp<0)?-1:1),sy=val('esc',f),c=Math.cos(r),sn=Math.sin(r),tipo=!ultimo&&e!=='degrau'&&fr.length>1?' tweenType="motion"'+(e==='entrada'?' acceleration="-50"':e==='saida'?' acceleration="50"':''):'';
  return`<DOMFrame index="${f}" duration="${dur}" keyMode="9728"${tipo}><elements><DOMSymbolInstance libraryItemName="${esc(sim)}" symbolType="graphic" loop="loop"><matrix><Matrix a="${num(c*s)}" b="${num(sn*s)}" c="${num(-sn*sy)}" d="${num(c*sy)}" tx="${num(val('x',f))}" ty="${num(val('y',f))}"/></matrix><transformationPoint><Point/></transformationPoint></DOMSymbolInstance></elements></DOMFrame>`};
 const quadros=fr.length?fr.map((f,i)=>{const prox=fr[i+1],k=['x','y','rot','esc'].map(p=>(tr[p]||[]).find(q=>q.f===f)).find(Boolean);return quadro(f,prox!=null?prox-f:1,k?k.e:'linear',prox==null)}).join(''):quadro(0,1,'degrau',true);
 const doc=`<?xml version="1.0" encoding="UTF-8"?>\n<DOMDocument xmlns="http://ns.adobe.com/xfl/2008/" width="${largura}" height="${altura}" frameRate="${fps}" xflVersion="2.97" currentTimeline="1"><media>${midia.map(([n])=>`<DOMBitmapItem name="${esc(n)}" href="${esc(n)}" allowSmoothing="true"/>`).join('')}</media><symbols>${[[sim],...extra].map(([n])=>`<Include href="${esc(n)}.xml"/>`).join('')}</symbols><timelines><DOMTimeline name="Cena 1"><layers><DOMLayer name="${esc(o.nome||'Puppet')}"><frames>${quadros}</frames></DOMLayer></layers></DOMTimeline></timelines></DOMDocument>`;
 const xfl=`<flash_profiles><flash_profile version="1.0" name="Default" current="true"><publish_properties/></flash_profile></flash_profiles>`;
 return{bytes:F.zipar([['mimetype','application/vnd.adobe.xfl'],['DOMDocument.xml',doc],['PublishSettings.xml',xfl],['LIBRARY/'+sim+'.xml',simXml],...extra.map(([n,x])=>['LIBRARY/'+n+'.xml',x]),...midia.map(([n,b])=>['LIBRARY/'+n,b]),['MobileSettings.xml','<?xml version="1.0"?><mobileSettings/>']]),partes:camadas.length,semImagem:vazias,midias:midia.length,simbolo:sim}};
/* ---------- SWF: zlib e LZMA, imagens embutidas, formas vetoriais (→ SVG) e lista de exibição do 1º quadro. ActionScript nunca é lido nem executado. ---------- */
const inflar=async(u8,fmt)=>new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream(fmt||'deflate'))).arrayBuffer());
/** LZMA (decodificador próprio, domínio público/sem dependências). inp[pos..] = fluxo; props = 5 bytes; devolve outSize bytes */
F.lzma=(inp,pos,props,outSize)=>{let d=props[0];const lc=d%9;d=(d/9)|0;const lp=d%5,pb=(d/5)|0,out=new Uint8Array(outSize),mk=n=>new Uint16Array(n).fill(1024);let op=0,range=0xFFFFFFFF,code=0;pos++;for(let i=0;i<4;i++)code=((code<<8)|inp[pos++])>>>0;
 const isM=mk(192),isR=mk(12),g0=mk(12),g1=mk(12),g2=mk(12),r0l=mk(192),slot=mk(256),pdec=mk(115),al=mk(16),lit=mk(0x300<<(lc+lp)),mkL=()=>({ch:mk(2),lo:mk(128),mi:mk(128),hi:mk(256)}),LM=mkL(),LR=mkL();
 const nor=()=>{if(range<0x1000000){range=(range<<8)>>>0;code=((code<<8)|inp[pos++])>>>0}};
 const bit=(P,i)=>{const p=P[i],b=((range>>>11)*p)>>>0;let r;if(code<b){range=b;P[i]=p+((2048-p)>>5);r=0}else{range=(range-b)>>>0;code=(code-b)>>>0;P[i]=p-(p>>5);r=1}nor();return r};
 const tree=(P,o,n)=>{let m=1;for(let i=0;i<n;i++)m=(m<<1)|bit(P,o+m);return m-(1<<n)},rtree=(P,o,n)=>{let m=1,s=0;for(let i=0;i<n;i++){const b=bit(P,o+m);m=(m<<1)|b;s|=b<<i}return s};
 const direto=n=>{let r=0;for(let i=0;i<n;i++){range>>>=1;let b=0;if(code>=range){code=(code-range)>>>0;b=1}r=(r*2)+b;nor()}return r};
 const len=(L,ps)=>{if(!bit(L.ch,0))return tree(L.lo,ps<<3,3);if(!bit(L.ch,1))return 8+tree(L.mi,ps<<3,3);return 16+tree(L.hi,0,8)};
 let st=0,r0=0,r1=0,r2=0,r3=0;
 while(op<outSize){const ps=op&((1<<pb)-1);
  if(!bit(isM,(st<<4)+ps)){const pv=op?out[op-1]:0,base=0x300*(((op&((1<<lp)-1))<<lc)+(pv>>(8-lc)));let sy=1;
   if(st>=7){let mb=out[op-r0-1];do{const m=(mb>>7)&1;mb<<=1;const b=bit(lit,base+((1+m)<<8)+sy);sy=(sy<<1)|b;if(m!==b)break}while(sy<0x100)}
   while(sy<0x100)sy=(sy<<1)|bit(lit,base+sy);out[op++]=sy&255;st=st<4?0:st<10?st-3:st-6;continue}
  let n;
  if(bit(isR,st)){if(!bit(g0,st)){if(!bit(r0l,(st<<4)+ps)){st=st<7?9:11;out[op]=out[op-r0-1];op++;continue}}else{let x;if(!bit(g1,st))x=r1;else{if(!bit(g2,st))x=r2;else{x=r3;r3=r2}r2=r1}r1=r0;r0=x}n=len(LR,ps);st=st<7?8:11}
  else{r3=r2;r2=r1;r1=r0;n=len(LM,ps);st=st<7?7:10;const sl=tree(slot,(n<4?n:3)<<6,6);
   if(sl<4)r0=sl;else{const nb=(sl>>1)-1;let x=(2|(sl&1))*2**nb;if(sl<14)x+=rtree(pdec,x-sl,nb);else{x+=direto(nb-4)*16;x+=rtree(al,0,4)}r0=x;if(r0===0xFFFFFFFF)break}}
  n+=2;if(r0>=op)throw Error('LZMA inválido');while(n-->0&&op<outSize){out[op]=out[op-r0-1];op++}}
 return out};
/* leitor de bits do SWF */
const bits=(u,p0)=>{let p=p0,b=0,n=0;const o={u,get p(){return p},ler(k){let r=0;while(k-->0){if(!n){b=u[p++];n=8}n--;r=r*2+((b>>n)&1)}return r},sin(k){if(!k)return 0;const v=o.ler(k);return v>=2**(k-1)?v-2**k:v},alinhar(){n=0},u8(){o.alinhar();return u[p++]},u16(){o.alinhar();const v=u[p]|u[p+1]<<8;p+=2;return v},mat(){o.alinhar();const m=[1,0,0,1,0,0];if(o.ler(1)){const k=o.ler(5);m[0]=o.sin(k)/65536;m[3]=o.sin(k)/65536}if(o.ler(1)){const k=o.ler(5);m[1]=o.sin(k)/65536;m[2]=o.sin(k)/65536}const k=o.ler(5);m[4]=o.sin(k)/20;m[5]=o.sin(k)/20;o.alinhar();return[m[0],m[1],m[2],m[3],m[4],m[5]]},rgb(a){const r=o.u8(),g=o.u8(),bl=o.u8(),al=a?o.u8():255;return{c:'#'+[r,g,bl].map(x=>x.toString(16).padStart(2,'0')).join(''),a:al/255}}};return o};
let uidG=0;
const grad=(B,t,v)=>{const m=B.mat();B.alinhar();const sp=B.u8(),ng=sp&15,st=[];for(let g=0;g<ng;g++){const r=B.u8(),c=B.rgb(v>=3);st.push({o:Math.round(r/255*1000)/1000,c:c.c,a:c.a})}let fo=0;if(t===0x13){const q=B.u16();fo=(q>=32768?q-65536:q)/256}
 const id='sg'+(++uidG),M=m.join(' '),R=16384/20,stops=st.map(x=>`<stop offset="${x.o}" stop-color="${x.c}"${x.a<1?` stop-opacity="${x.a}"`:''}/>`).join('');
 const def=t===0x10?`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${-R}" y1="0" x2="${R}" y2="0" gradientTransform="matrix(${M})">${stops}</linearGradient>`:`<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="${R}" fx="${fo*R}" fy="0" gradientTransform="matrix(${M})">${stops}</radialGradient>`;
 return{c:st[0]?st[0].c:'#888888',a:1,def,ref:`url(#${id})`}};
const bmpFill=(B,t)=>{const id=B.u16(),m=B.mat(),pid='sb'+(++uidG),M=[m[0]/20,m[1]/20,m[2]/20,m[3]/20,m[4],m[5]].join(' ');
 return{c:'#888888',a:1,def:`<pattern id="${pid}" patternUnits="userSpaceOnUse" width="@@W:${id}@@" height="@@H:${id}@@" patternTransform="matrix(${M})"><image href="@@U:${id}@@" width="@@W:${id}@@" height="@@H:${id}@@"/></pattern>`,ref:`url(#${pid})`,bmp:id}};
const estilos=(B,v)=>{const F0=[],L0=[];let n=B.u8();if(n===255&&v>=2)n=B.u16();
 for(let i=0;i<n;i++){const t=B.u8();let f={c:'#888888',a:1};if(t===0)f=B.rgb(v>=3);else if(t===0x10||t===0x12||t===0x13)f=grad(B,t===0x12?0x12:t,v);else if(t>=0x40)f=bmpFill(B,t);F0.push(f)}
 n=B.u8();if(n===255&&v>=2)n=B.u16();
 for(let i=0;i<n;i++){if(v>=4){const w=B.u16(),fl=B.u16();if(((fl>>4)&3)===2)B.u16();let c={c:'#000000',a:1};if(fl&8){const t=B.u8();if(t===0)c=B.rgb(true);else if(t===0x10||t===0x12||t===0x13){const g=grad(B,t===0x12?0x12:t,true);c={c:g.c,a:1}}else{B.u16();B.mat()}}else c=B.rgb(true);L0.push({w:w/20,...c})}else{const w=B.u16(),c=B.rgb(v>=3);L0.push({w:w/20,...c})}}
 return[F0,L0]};
/** DefineShape (v1..4) → fragmento SVG em px (sem <svg>); '' se vazio */
F.formaSWF=(d,v)=>{const B=bits(d,2);{const nb=B.ler(5);for(let i=0;i<4;i++)B.sin(nb);B.alinhar();if(v>=4){const n2=B.ler(5);for(let i=0;i<4;i++)B.sin(n2);B.alinhar();B.u8()}}
 let[F0,L0]=estilos(B,v),set=0;const seg=[],tabF=new Map(),tabL=new Map(),reg=()=>{F0.forEach((f,i)=>tabF.set(set+':'+(i+1),f));L0.forEach((l,i)=>tabL.set(set+':'+(i+1),l))},K=i=>i?set+':'+i:null;reg();
 let fb=B.ler(4),lb=B.ler(4),x=0,y=0,f0=0,f1=0,ln=0;
 for(let g=0;g<400000;g++){if(B.ler(1)){const reto=B.ler(1),nb=B.ler(4)+2;let nx,ny,c=null;if(reto){if(B.ler(1)){nx=x+B.sin(nb);ny=y+B.sin(nb)}else if(B.ler(1)){nx=x;ny=y+B.sin(nb)}else{nx=x+B.sin(nb);ny=y}}else{const cx=x+B.sin(nb),cy=y+B.sin(nb);nx=cx+B.sin(nb);ny=cy+B.sin(nb);c=[cx,cy]}
   seg.push({x0:x,y0:y,x1:nx,y1:ny,c,f0:K(f0),f1:K(f1),l:K(ln)});x=nx;y=ny}
  else{const fl=B.ler(5);if(!fl)break;if(fl&1){const nb=B.ler(5);x=B.sin(nb);y=B.sin(nb)}if(fl&2)f0=B.ler(fb);if(fl&4)f1=B.ler(fb);if(fl&8)ln=B.ler(lb);
   if((fl&16)&&v>=2){B.alinhar();[F0,L0]=estilos(B,v);set++;reg();fb=B.ler(4);lb=B.ler(4);f0=f1=ln=0}}}
 const n=t=>Math.round(t/20*100)/100,pt=(X,Y)=>n(X)+' '+n(Y),cad=(es)=>{const por=new Map();es.forEach((e,i)=>{const k=e.x0+','+e.y0;(por.get(k)||por.set(k,[]).get(k)).push(i)});const usado=new Set();let dd='';
  for(let i=0;i<es.length;i++){if(usado.has(i))continue;usado.add(i);let e=es[i];dd+='M'+pt(e.x0,e.y0);const ini=e.x0+','+e.y0;for(;;){dd+=e.c?'Q'+pt(e.c[0],e.c[1])+' '+pt(e.x1,e.y1):'L'+pt(e.x1,e.y1);const k=e.x1+','+e.y1;if(k===ini){dd+='Z';break}const prox=(por.get(k)||[]).find(j=>!usado.has(j));if(prox==null)break;usado.add(prox);e=es[prox]}}return dd};
 const inv=e=>({x0:e.x1,y0:e.y1,x1:e.x0,y1:e.y0,c:e.c}),fs=new Map(),ls=new Map();
 for(const s of seg){if(s.f1)(fs.get(s.f1)||fs.set(s.f1,[]).get(s.f1)).push(s);if(s.f0)(fs.get(s.f0)||fs.set(s.f0,[]).get(s.f0)).push(inv(s));if(s.l)(ls.get(s.l)||ls.set(s.l,[]).get(s.l)).push(s)}
 const ord=m=>[...m.keys()].sort((a,b)=>{const[p,q]=a.split(':').map(Number),[r,t]=b.split(':').map(Number);return p-r||q-t});let o='';
 /* f0 e f1 usam o mesmo conjunto: as arestas invertidas perdem as chaves, mas já foram agrupadas acima */
 for(const k of ord(fs)){const st=tabF.get(k)||{c:'#888888',a:1};if(st.def)o+=st.def;o+=`<path d="${cad(fs.get(k))}" fill="${st.ref||st.c}"${st.a<1&&!st.ref?` fill-opacity="${st.a}"`:''} fill-rule="evenodd"/>`}
 for(const k of ord(ls)){const st=tabL.get(k)||{w:1,c:'#000000',a:1};o+=`<path d="${cad(ls.get(k))}" fill="none" stroke="${st.c}" stroke-width="${Math.max(st.w,.5)}" stroke-linecap="round" stroke-linejoin="round"${st.a<1?` stroke-opacity="${st.a}"`:''}/>`}
 return o};
F.swf=async buf=>{let u=new Uint8Array(buf);const sig=String.fromCharCode(u[0],u[1],u[2]);if(!/^[FCZ]WS$/.test(sig))throw Error('arquivo não é um .swf válido');const ver=u[3],tam=new DataView(u.buffer,u.byteOffset).getUint32(4,true);if(tam>200*2**20)throw Error('swf grande demais');
 if(sig==='CWS')u=new Uint8Array([...u.subarray(0,8),...await inflar(u.subarray(8))]);
 else if(sig==='ZWS'){if(tam<9)throw Error('swf inválido');const dv=new DataView(u.buffer,u.byteOffset);void dv;const props=u.subarray(12,17),corpo=F.lzma(u,17,props,tam-8);u=new Uint8Array(tam);u.set(buf.slice?new Uint8Array(buf).subarray(0,8):[],0);u.set(corpo,8)}
 const B0=bits(u,8),nb=B0.ler(5),r=[0,0,0,0].map(()=>B0.sin(nb));let p=8+Math.ceil((5+nb*4)/8);const fps=u[p+1]+u[p]/256,qd=u[p+2]|u[p+3]<<8;p+=4;
 const info={versao:ver,fps,quadros:qd,larg:(r[1]-r[0])/20,alt:(r[3]-r[2])/20,formas:0,sprites:0,scripts:0,bitmaps:[],sons:[],disparos:[],fluxo:null,shapes:new Map(),sprs:new Map(),disp:new Map(),sprq:new Map(),avisos:[]};const snap2=m=>new Map([...m].map(([k,v])=>[k,{...v}]));
 const dv=new DataView(u.buffer,u.byteOffset);let guard=0;
 const corre=async(p,fim,ctx,topo)=>{let q1=true;ctx.quadros=[];const snap=()=>new Map([...ctx.disp].map(([k,v])=>[k,{...v}]));while(p+2<=fim&&guard++<400000){const h=dv.getUint16(p,true);p+=2;const t=h>>6;let l=h&63;if(l===63){l=dv.getUint32(p,true);p+=4}const d=u.subarray(p,p+l);p+=l;if(t===0)break;
  if(t===1){q1=false;if(ctx.quadros.length<4000)ctx.quadros.push(snap());continue}
  if(t===28||t===5){const dd=t===28?d[0]|d[1]<<8:d[2]|d[3]<<8;ctx.disp.delete(dd);continue}
  if([2,22,32,83].includes(t)){info.formas++;const v=t===2?1:t===22?2:t===32?3:4;try{info.shapes.set(d[0]|d[1]<<8,F.formaSWF(d,v))}catch(e){info.avisos.push('forma '+(d[0]|d[1]<<8)+' ilegível')}}
  else if(t===39&&topo){info.sprites++;const id=d[0]|d[1]<<8,c2={disp:new Map()};await corre(p-l+4,p,c2,false);if(!c2.quadros.length)c2.quadros.push(snap2(c2.disp));info.sprs.set(id,c2.quadros[0]);info.sprq.set(id,c2.quadros)}
  else if(t===26||t===70){const B=bits(d,0),f=B.u8();let f2=0;if(t===70)f2=B.u8();const dep=B.u16();if(t===70&&((f2&8)||((f2&16)&&(f&2)))){while(d[B.p]!==0&&B.p<d.length)B.u8();B.u8()}
   let it=ctx.disp.get(dep);const novoId=f&2,qNow=ctx.quadros.length;if(!it||(novoId&&!(f&1)))it={id:null,m:[1,0,0,1,0,0],al:1,f0:qNow};if(novoId){const id=B.u16();if(id!==it.id)it.f0=qNow;it.id=id}if(f&4)it.m=B.mat();
   if(f&8){B.alinhar();const ha=B.ler(1),hm=B.ler(1),nb=B.ler(4);let am=256;if(hm){B.sin(nb);B.sin(nb);B.sin(nb);am=B.sin(nb)}if(ha){B.sin(nb);B.sin(nb);B.sin(nb);B.sin(nb)}it.al=Math.max(0,Math.min(1,am/256))}
   ctx.disp.set(dep,it)}
  else if(t===14&&topo){/* DefineSound */const id=d[0]|d[1]<<8,fl=d[2],fmt=fl>>4,rate=[5512,11025,22050,44100][(fl>>2)&3],b16=(fl>>1)&1,st=fl&1,ns=d[3]|d[4]<<8|d[5]<<16|d[6]<<24,dados=d.subarray(7);info.sons.push({id,fmt,rate,b16,st,ns,dados:fmt===2?dados.subarray(2):dados})}
  else if(t===15&&topo){/* StartSound */const id=d[0]|d[1]<<8,fl=d[2];let o=3,ini=null,fim=null,lp=1;if(fl&1){ini=(d[o]|d[o+1]<<8|d[o+2]<<16|d[o+3]<<24)>>>0;o+=4}if(fl&2){fim=(d[o]|d[o+1]<<8|d[o+2]<<16|d[o+3]<<24)>>>0;o+=4}if(fl&4){lp=d[o]|d[o+1]<<8;o+=2}info.disparos.push({id,quadro:ctx.quadros.length,parar:!!(fl&32),ini,fim,loop:lp})}
  else if(t===18&&topo){info.fluxo={fmt:d[1]>>4,rate:[5512,11025,22050,44100][(d[1]>>2)&3],blocos:[],q0:null}}
  else if(t===19&&topo&&info.fluxo){if(info.fluxo.q0===null)info.fluxo.q0=ctx.quadros.length;info.fluxo.blocos.push(d.subarray(4))}
  else if(t===12||t===82||t===59)info.scripts++;
  else if(t===21||t===35){let o=2;const id=d[0]|d[1]<<8;if(t===35)o=6;const j=d.subarray(o);let k=0;if(j[0]===0xFF&&j[1]===0xD9&&j[2]===0xFF&&j[3]===0xD8)k=4;const mime=j[k]===0x89?'image/png':'image/jpeg';info.bitmaps.push({id,blob:new Blob([j.subarray(k)],{type:mime})})}
  else if(t===20||t===36){const id=d[0]|d[1]<<8,fm=d[2],w=d[3]|d[4]<<8,h2=d[5]|d[6]<<8;if(w*h2>16e6)continue;let o=7,cn=0;if(fm===3){cn=d[7]+1;o=8}if(fm!==3&&fm!==5)continue;try{const z=await inflar(d.subarray(o)),cv=document.createElement('canvas');cv.width=w;cv.height=h2;const cx=cv.getContext('2d'),im=cx.createImageData(w,h2),a=t===36;
    if(fm===3){const st=Math.ceil(w/4)*4,pl=a?4:3;for(let y=0;y<h2;y++)for(let x=0;x<w;x++){const q=z[cn*pl+y*st+x]*pl,r=(y*w+x)*4;im.data[r]=z[q];im.data[r+1]=z[q+1];im.data[r+2]=z[q+2];im.data[r+3]=a?z[q+3]:255}}
    else for(let i=0;i<w*h2;i++){const A=a?z[i*4]:255,q=i*4;let R=z[q+1],G=z[q+2],Bl=z[q+3];if(a&&A&&A<255){R=Math.min(255,R*255/A);G=Math.min(255,G*255/A);Bl=Math.min(255,Bl*255/A)}im.data[q]=R;im.data[q+1]=G;im.data[q+2]=Bl;im.data[q+3]=A}
    cx.putImageData(im,0,0);info.bitmaps.push({id,canvas:cv})}catch(e){info.avisos.push('imagem '+id+' ilegível')}}}};
 const top={disp:info.disp};await corre(p,u.length,top,true);if(!top.quadros.length)top.quadros.push(snap2(top.disp));info.nq=top.quadros.length;
 /* preenchimentos com bitmap: troca os marcadores por data URL e tamanho reais */
 const urlBmp=async id=>{const b=info.bitmaps.find(x=>x.id===id);if(!b)return null;let url;if(b.canvas)url=b.canvas.toDataURL('image/png');else url=await new Promise(r=>{const fr=new FileReader();fr.onload=()=>r(fr.result);fr.readAsDataURL(b.blob)});
  const d=await new Promise(r=>{const im=new Image();im.onload=()=>r([im.naturalWidth,im.naturalHeight]);im.onerror=()=>r(null);im.src=url});return d?{url,w:d[0],h:d[1]}:null};
 for(const[sid,frag]of info.shapes){if(!frag||!frag.includes('@@U:'))continue;let out=frag;for(const id of new Set([...frag.matchAll(/@@U:(\d+)@@/g)].map(m=>+m[1]))){const u=await urlBmp(id);out=out.replace(new RegExp('@@U:'+id+'@@','g'),u?u.url:'').replace(new RegExp('@@W:'+id+'@@','g'),u?u.w:1).replace(new RegExp('@@H:'+id+'@@','g'),u?u.h:1)}info.shapes.set(sid,out)}
 /* camadas do 1º quadro, com sprites abertos: [{nome,svg(fragmento),m}] */
 /* resolve a árvore de exibição no quadro f (sprites aninhados giram no próprio ritmo): Map nome → {id,m,al} */
 const resolver=(q,f)=>{const R=new Map(),abrir=(quadros,fq,M,al0,pre,prof)=>{const disp=quadros[Math.min(quadros.length-1,fq)]||new Map();for(const dep of [...disp.keys()].sort((a,b)=>a-b)){const it=disp.get(dep);if(it.id==null)continue;const m=F.mult(M,it.m),al=al0*(it.al??1),nome=pre+'camada '+dep;
   if(info.shapes.has(it.id)){if(info.shapes.get(it.id))R.set(nome,{id:it.id,m,al})}else if(info.sprq.has(it.id)&&prof<8){const sq=info.sprq.get(it.id),loc=Math.max(0,fq-(it.f0||0));abrir(sq,sq.length?loc%sq.length:0,m,al,nome+' ► ',prof+1)}}};abrir(q,f,[1,0,0,1,0,0],1,'',0);return R};
 info.quadroDe=f=>resolver(top.quadros,Math.min(top.quadros.length-1,f));
 info.camadas=[];for(const[nome,c]of info.quadroDe(0))info.camadas.push({nome,svg:info.shapes.get(c.id),m:c.m,al:c.al,id:c.id});
 if(info.formas&&!info.camadas.length)info.avisos.push('formas definidas mas não exibidas no 1º quadro');
 if(info.scripts)info.avisos.push('ActionScript ignorado (nunca é executado)');return info};
/* ---------- ÁUDIO do XFL: DOMSoundItem (biblioteca) + DOMFrame soundName/soundSync/inPoint44/outPoint44/soundLoop ----------
   Só lê os bytes como dados (nunca executa nada). Reconhece WAV/MP3/OGG/FLAC pelo cabeçalho; formatos que o navegador não decodifica
   (ADPCM cru, Speex/Nellymoser dentro de .dat) são listados em avisos, não inventados. */
F.mimeSom=u=>{if(u.length<12)return null;const t4=String.fromCharCode(u[0],u[1],u[2],u[3]);if(t4==='RIFF'&&String.fromCharCode(u[8],u[9],u[10],u[11])==='WAVE')return'audio/wav';if(t4==='OggS')return'audio/ogg';if(t4==='fLaC')return'audio/flac';
 if(u[0]===0x49&&u[1]===0x44&&u[2]===0x33)return'audio/mpeg';let n=0;for(let i=0;i<Math.min(u.length-4,4096);i++)if(u[i]===0xFF&&(u[i+1]&0xE0)===0xE0&&((u[i+1]>>3)&3)!==1&&((u[i+2]>>4)&15)!==15){n=i;break}
 if(u[n]===0xFF&&(u[n+1]&0xE0)===0xE0){/* 10 quadros MP3 seguidos = é MP3 de verdade */const br=[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320],sr=[44100,48000,32000];let p=n,k=0;while(p+4<u.length&&k<10){if(u[p]!==0xFF||(u[p+1]&0xE0)!==0xE0)break;const L=(u[p+1]>>3)&3,b=br[(u[p+2]>>4)&15],r=sr[(u[p+2]>>2)&3];if(!b||!r||L!==3)break;const len=Math.floor(144000*b/r)+((u[p+2]>>1)&1);p+=len;k++}if(k>=10)return'audio/mpeg'}return null};
F.sons=async(X,opts={})=>{const R={itens:[],eventos:[],avisos:[],dentroDeSimbolos:0},z=X.z;if(!z||!X.doc)return R;const doc=X.doc,fps=+doc.getAttribute('frameRate')||24,LIM=(opts.limiteMB||40)*2**20;
 for(const it of doc.getElementsByTagName('DOMSoundItem')){const nm=it.getAttribute('name'),href=it.getAttribute('href')||nm,cand=[href,'LIBRARY/'+href,nm,'LIBRARY/'+nm,'bin/'+(it.getAttribute('soundDataHRef')||'-')];let ok=false;
  for(const c of cand){if(!z.nomes.includes(c))continue;const u=await z.ler(c),m=F.mimeSom(u);if(!m)continue;if(u.length>LIM){R.avisos.push('som '+nm+' maior que '+(LIM>>20)+' MB: não importado');ok=true;break}let b='';for(let i=0;i<u.length;i+=8192)b+=String.fromCharCode.apply(null,u.subarray(i,i+8192));
   R.itens.push({nome:nm,mime:m,url:'data:'+m+';base64,'+btoa(b),bytes:u.length,taxa:+it.getAttribute('sampleRate')||null,amostras:+it.getAttribute('sampleCount')||null,formato:it.getAttribute('format')||null});ok=true;break}
  if(!ok)R.avisos.push('som '+nm+': dados não encontrados ou em formato que o navegador não decodifica ('+(it.getAttribute('format')||'?')+')')}
 const noPrincipal=(fr)=>{let n=fr;while(n){if(n.localName==='DOMSymbolItem')return false;if(n.localName==='DOMDocument')return true;n=n.parentElement}return true};
 for(const fr of doc.getElementsByTagName('DOMFrame')){const nome=fr.getAttribute('soundName');if(!nome)continue;if(!noPrincipal(fr)){R.dentroDeSimbolos++;continue}
  R.eventos.push({nome,quadro:+fr.getAttribute('index')||0,sync:fr.getAttribute('soundSync')||'event',loop:+fr.getAttribute('soundLoop')||(fr.getAttribute('soundLoopMode')==='loop'?999:1),in44:fr.hasAttribute('inPoint44')?+fr.getAttribute('inPoint44'):null,out44:fr.hasAttribute('outPoint44')?+fr.getAttribute('outPoint44'):null,fps})}
 /* os símbolos (doc externo em LIBRARY/*.xml) também podem ter som: conta, mas não posiciona */
 for(const [n,s] of X.sim)for(const fr of s.getElementsByTagName('DOMFrame'))if(fr.getAttribute('soundName'))R.dentroDeSimbolos++;
 if(R.dentroDeSimbolos)R.avisos.push(R.dentroDeSimbolos+' som(ns) tocado(s) por dentro de símbolos/clipes: o tempo deles depende do clipe e não foi posicionado na linha do tempo');
 return R};
/** corta (in/out em amostras a 44,1 kHz) e repete (loop) o som decodificado; devolve WAV 16 bits em data URL */
F.prepararSom=async(url,ev)=>{const AC=window.OfflineAudioContext||window.webkitOfflineAudioContext;if(!AC||(ev.in44==null&&ev.out44==null&&(ev.loop||1)<=1))return url;
 const ab=await (await fetch(url)).arrayBuffer(),dec=new (window.AudioContext||window.webkitAudioContext)();let buf;try{buf=await dec.decodeAudioData(ab)}finally{dec.close&&dec.close()}
 const sr=buf.sampleRate,i0=Math.max(0,Math.min(buf.length,Math.round((ev.in44||0)/44100*sr))),i1=ev.out44!=null&&ev.out44>0?Math.min(buf.length,Math.round(ev.out44/44100*sr)):buf.length,base=Math.max(1,i1-i0);
 const rep=Math.max(1,Math.min(ev.loop||1,Math.floor(600*sr/base))),tot=base*rep,ch=Math.min(2,buf.numberOfChannels),dados=new Int16Array(tot*ch);
 for(let c=0;c<ch;c++){const d=buf.getChannelData(c);for(let r=0;r<rep;r++)for(let i=0;i<base;i++){const v=Math.max(-1,Math.min(1,d[i0+i]));dados[(r*base+i)*ch+c]=v<0?v*32768:v*32767}}
 const h=new ArrayBuffer(44+dados.length*2),w=new DataView(h),S=(o,t)=>{for(let i=0;i<t.length;i++)w.setUint8(o+i,t.charCodeAt(i))};S(0,'RIFF');w.setUint32(4,36+dados.length*2,true);S(8,'WAVEfmt ');w.setUint32(16,16,true);w.setUint16(20,1,true);w.setUint16(22,ch,true);w.setUint32(24,sr,true);w.setUint32(28,sr*ch*2,true);w.setUint16(32,ch*2,true);w.setUint16(34,16,true);S(36,'data');w.setUint32(40,dados.length*2,true);new Int16Array(h,44).set(dados);
 const u=new Uint8Array(h);let b='';for(let i=0;i<u.length;i+=8192)b+=String.fromCharCode.apply(null,u.subarray(i,i+8192));return 'data:audio/wav;base64,'+btoa(b)};

/** sons do SWF (DefineSound/StartSound + fluxo MP3 da linha do tempo) → {itens:[{nome,url,mime}],eventos:[{nome,quadro,loop,...}],avisos} */
F.sonsSWF=(I,fps)=>{const R={itens:[],eventos:[],avisos:[],dentroDeSimbolos:0},b64=u=>{let b='';for(let i=0;i<u.length;i+=8192)b+=String.fromCharCode.apply(null,u.subarray(i,i+8192));return btoa(b)};
 const wav=(pcm,sr,ch,b16)=>{const n=pcm.length,h=new ArrayBuffer(44+n),w=new DataView(h),S=(o,t)=>{for(let i=0;i<t.length;i++)w.setUint8(o+i,t.charCodeAt(i))};S(0,'RIFF');w.setUint32(4,36+n,true);S(8,'WAVEfmt ');w.setUint32(16,16,true);w.setUint16(20,1,true);w.setUint16(22,ch,true);w.setUint32(24,sr,true);w.setUint32(28,sr*ch*(b16?2:1),true);w.setUint16(32,ch*(b16?2:1),true);w.setUint16(34,b16?16:8,true);S(36,'data');w.setUint32(40,n,true);new Uint8Array(h,44).set(pcm);return new Uint8Array(h)};
 const mk=(nome,fmt,rate,st,b16,dados)=>{if(fmt===2){R.itens.push({nome,mime:'audio/mpeg',url:'data:audio/mpeg;base64,'+b64(dados),bytes:dados.length});return true}
  if(fmt===0||fmt===3){let p=dados;if(fmt===0&&b16){p=new Uint8Array(dados.length);for(let i=0;i+1<dados.length;i+=2){p[i]=dados[i+1];p[i+1]=dados[i]}}/* fmt 0 = PCM na ordem nativa; Flash grava little-endian na prática */const u=wav(fmt===0?dados:p,rate,st?2:1,!!b16);R.itens.push({nome,mime:'audio/wav',url:'data:audio/wav;base64,'+b64(u),bytes:u.length});return true}
  R.avisos.push('som '+nome+': codec '+({1:'ADPCM',4:'Nellymoser 16 kHz',5:'Nellymoser 8 kHz',6:'Nellymoser',11:'Speex'}[fmt]||fmt)+' não decodificado pelo navegador (precisa do FFDec)');return false};
 for(const s of I.sons)mk('som'+s.id,s.fmt,s.rate,s.st,s.b16,s.dados);
 for(const d of I.disparos){const it=R.itens.find(x=>x.nome==='som'+d.id);if(it&&!d.parar)R.eventos.push({nome:it.nome,quadro:d.quadro,sync:'event',loop:d.loop,in44:d.ini,out44:d.fim,fps})}
 if(I.fluxo&&I.fluxo.blocos.length){const n=I.fluxo.blocos.reduce((a,b)=>a+b.length,0),u=new Uint8Array(n);let o=0;for(const b of I.fluxo.blocos){u.set(b,o);o+=b.length}if(I.fluxo.fmt===2&&mk('fluxo',2,I.fluxo.rate,1,1,u))R.eventos.push({nome:'fluxo',quadro:I.fluxo.q0||0,sync:'stream',loop:1,in44:null,out44:null,fps});else if(I.fluxo.fmt!==2)R.avisos.push('som em fluxo (codec '+I.fluxo.fmt+') não decodificado')}
 return R};

})();
