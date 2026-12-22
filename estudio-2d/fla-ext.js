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
    if(t&&t.grupo){const ch=(p.pai||'')+'|'+t.grupo;if(!grupos.has(ch)){const c={nome:(plano&&p.pai&&p.pai!=='raiz'?nomeCad(N.parte(o,p.pai))+' ► ':'')+t.grupo,z:p.z,q:[],px:M[p.id].x,py:M[p.id].y};grupos.set(ch,c);cs.push(c)}grupos.get(ch).q.push({i:t.i,x:inst(p,b)})}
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
/* ---------- SWF (limitado): lê o cabeçalho e extrai as imagens embutidas; formas vetoriais e ActionScript NÃO são lidos ---------- */
const inflar=async(u8,fmt)=>new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream(fmt||'deflate'))).arrayBuffer());
F.swf=async buf=>{let u=new Uint8Array(buf);const sig=String.fromCharCode(u[0],u[1],u[2]);if(!/^[FCZ]WS$/.test(sig))throw Error('arquivo não é um .swf válido');if(sig==='ZWS')throw Error('.swf com compressão LZMA (Flash 13+) não é suportado; exporte como SWF zlib ou use o .fla');
 const ver=u[3];if(sig==='CWS')u=new Uint8Array([...u.subarray(0,8),...await inflar(u.subarray(8))]);if(u.length>80*2**20)throw Error('swf grande demais');
 const nb=u[8]>>3,rb=Math.ceil((5+nb*4)/8);let p=8+rb;const fps=u[p+1]+u[p]/256,qd=u[p+2]|u[p+3]<<8;p+=4;const dv=new DataView(u.buffer,u.byteOffset),info={versao:ver,fps,quadros:qd,formas:0,sprites:0,scripts:0,bitmaps:[],avisos:[]};
 let guard=0;while(p+2<=u.length&&guard++<200000){const h=dv.getUint16(p,true);p+=2;let t=h>>6,l=h&63;if(l===63){l=dv.getUint32(p,true);p+=4}const d=u.subarray(p,p+l);p+=l;if(t===0)break;
  if([2,22,32,83].includes(t))info.formas++;else if(t===39)info.sprites++;else if(t===12||t===82||t===59)info.scripts++;
  else if(t===21||t===35){let o=2;const id=d[0]|d[1]<<8;if(t===35)o=6;const j=d.subarray(o);let k=0;if(j[0]===0xFF&&j[1]===0xD9&&j[2]===0xFF&&j[3]===0xD8)k=4;else if(j[0]===0x89)k=0;/* jpeg com cabeçalho "erroneous" ou png */
   const mime=j[k]===0x89?'image/png':'image/jpeg';info.bitmaps.push({id,blob:new Blob([j.subarray(k)],{type:mime})})}
  else if(t===20||t===36){const id=d[0]|d[1]<<8,fm=d[2],w=d[3]|d[4]<<8,h2=d[5]|d[6]<<8;if(w*h2>16e6)continue;let o=7,cn=0;if(fm===3){cn=d[7]+1;o=8}if(fm!==3&&fm!==5)continue;try{const z=await inflar(d.subarray(o)),cv=document.createElement('canvas');cv.width=w;cv.height=h2;const cx=cv.getContext('2d'),im=cx.createImageData(w,h2),a=t===36;
    if(fm===3){const st=Math.ceil(w/4)*4,pl=a?4:3;for(let y=0;y<h2;y++)for(let x=0;x<w;x++){const q=z[cn*pl+y*st+x]*pl,r=(y*w+x)*4;im.data[r]=z[q];im.data[r+1]=z[q+1];im.data[r+2]=z[q+2];im.data[r+3]=a?z[q+3]:255}}
    else for(let i=0;i<w*h2;i++){const A=a?z[i*4]:255,r=i*4,q=i*4;let R=z[q+1],G=z[q+2],B=z[q+3];if(a&&A&&A<255){R=Math.min(255,R*255/A);G=Math.min(255,G*255/A);B=Math.min(255,B*255/A)}im.data[r]=R;im.data[r+1]=G;im.data[r+2]=B;im.data[r+3]=A}
    cx.putImageData(im,0,0);info.bitmaps.push({id,canvas:cv})}catch(e){info.avisos.push('imagem '+id+' ilegível')}}}
 if(info.formas)info.avisos.push(info.formas+' forma(s) vetorial(is) não convertida(s)');if(info.bitmaps.some(b=>b.blob))info.avisos.push('transparência de JPEG+alfa não aplicada');if(info.scripts)info.avisos.push('ActionScript ignorado (nunca é executado)');return info};
})();
