"""Teste da compatibilidade FLA/XFL/SWF. Precisa de Playwright e Chrome. Uso: python teste-fla.py [chrome]"""
import os,sys,subprocess,time
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from swf_fix import swf
from playwright.sync_api import sync_playwright
D=os.path.dirname(os.path.abspath(__file__));CH=sys.argv[1] if len(sys.argv)>1 else None
srv=subprocess.Popen(['python3','-m','http.server','8765','-d',D],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL);time.sleep(1)
R=[]
def ok(n,c,x=''):R.append(('ok ' if c else 'FALHOU ')+n+(' '+str(x) if x and not c else ''))
JS_FIX="""
const sq=(c,x)=>`<DOMShape><fills><FillStyle index="1"><SolidColor color="${c}"/></FillStyle></fills><edges><Edge fillStyle1="1" edges="!${x} 0|${x+2000} 0|${x+2000} 2000|${x} 2000|${x} 0"/></edges></DOMShape>`;
const cam=(n,fr)=>`<DOMLayer name="${n}"><frames>${fr}</frames></DOMLayer>`;
const fq=(i,d,el,extra='')=>`<DOMFrame index="${i}" duration="${d}" ${extra}><elements>${el}</elements></DOMFrame>`;
const sim=(tx,ty)=>`<DOMSymbolInstance libraryItemName="Pony" symbolType="graphic"><matrix><Matrix a="1" d="1" tx="${tx}" ty="${ty}"/></matrix><transformationPoint><Point x="0" y="0"/></transformationPoint></DOMSymbolInstance>`;
window.fixXFL=()=>{
 const doc=`<DOMDocument xmlns="http://ns.adobe.com/xfl/2008/" width="800" height="600" frameRate="24"><timelines><DOMTimeline name="Cena"><layers>${cam('L',fq(0,10,sim(100,300),'tweenType="motion"')+fq(10,5,sim(300,300)))}</layers></DOMTimeline></timelines></DOMDocument>`;
 const pony=`<DOMSymbolItem xmlns="http://ns.adobe.com/xfl/2008/" name="Pony"><timeline><DOMTimeline name="Pony"><layers>${cam('corpo',fq(0,1,sq('#C49FD8',0))+fq(1,1,sq('#C49FD8',300)))}${cam('cabeca',fq(0,1,sq('#FFFFFF',0))+fq(1,1,sq('#FFFFFF',300)))}</layers></DOMTimeline></timeline></DOMSymbolItem>`;
 return {doc,pony}};
window.zipFix=()=>{const f=fixXFL();return Fla2D.zipar([['mimetype','application/vnd.adobe.xfl'],['DOMDocument.xml',f.doc],['LIBRARY/Pony.xml',f.pony]])};
"""
try:
 with sync_playwright() as p:
  b=p.chromium.launch(**({'executable_path':CH} if CH else {'executable_path':'/usr/bin/google-chrome'} if os.path.exists('/usr/bin/google-chrome') else {}),args=['--no-sandbox'])
  ctx=b.new_context(viewport={'width':1536,'height':864},accept_downloads=True);pg=ctx.new_page();errs=[]
  pg.on('pageerror',lambda e:errs.append(str(e)));pg.on('console',lambda m:m.type=='error' and 'favicon' not in m.text and '404' not in m.text and errs.append(m.text))
  pg.goto('http://localhost:8765/index.html');pg.wait_for_timeout(1200);pg.evaluate(JS_FIX)
  # 1 zip ida/volta
  r=pg.evaluate("""async()=>{const z=zipFix(),L=await Fla2D.leitorZip(z.buffer.slice(z.byteOffset,z.byteOffset+z.length));return {n:L.nomes,t:(await L.texto('DOMDocument.xml')).length}}""")
  ok('zip próprio é lido de volta',r['t']>100 and 'LIBRARY/Pony.xml' in r['n'],r)
  # 2 zip com pasta no topo
  r=pg.evaluate("""async()=>{const f=fixXFL(),z=Fla2D.zipar([['meu/DOMDocument.xml',f.doc],['meu/LIBRARY/Pony.xml',f.pony]]),L=await Fla2D.leitorZip(z.buffer.slice(z.byteOffset,z.byteOffset+z.length));return L.nomes}""")
  ok('zip com pasta no topo é normalizado',r==['DOMDocument.xml','LIBRARY/Pony.xml'],r)
  # 3 pasta XFL (File com webkitRelativePath)
  r=pg.evaluate("""async()=>{const f=fixXFL(),mk=(n,t)=>{const x=new File([t],n.split('/').pop());Object.defineProperty(x,'webkitRelativePath',{value:n});return x};
   const L=Fla2D.leitorArquivos([mk('Pony/DOMDocument.xml',f.doc),mk('Pony/LIBRARY/Pony.xml',f.pony)]);return {n:L.nomes,t:!!(await L.texto('LIBRARY/Pony.xml'))}}""")
  ok('pasta XFL vira leitor',r['t'] and 'DOMDocument.xml' in r['n'],r)
  ok('pasta sem DOMDocument.xml é recusada',pg.evaluate("(()=>{try{Fla2D.leitorArquivos([new File(['x'],'a.txt')]);return false}catch(e){return /DOMDocument/.test(e.message)}})()"))
  # 4 importa: todas as vistas + movimento
  r=pg.evaluate("""async()=>{const z=zipFix(),L=await Fla2D.leitorZip(z.buffer.slice(z.byteOffset,z.byteOffset+z.length)),n0=__estudio.cena().objetos.length;
   window.prompt=()=>{throw Error('não deve perguntar')};const o=await __estudioFLA('Pony',null,{todas:true,leitor:L});
   return {n:__estudio.cena().objetos.length-n0,ang:(o.angulos||[]).map(a=>a.nome),partes:o.partes.length,x:(o.trilhas.x||[]).map(k=>[k.f,Math.round(k.v),k.e]),sel:__estudio.sel===o.id}}""")
  ok('importa 1 puppet só (vistas extras não ficam no palco)',r['n']==1,r)
  ok('todas as vistas viram ângulos',len(r['ang'])==2,r)
  ok('movimento do palco vira chaves x (com interpolação)',len(r['x'])==2 and r['x'][0][2]=='linear' and r['x'][1][1]-r['x'][0][1]>50,r)
  # 4b poses animadas das partes
  r=pg.evaluate("""async()=>{const f=fixXFL(),sq2=`<DOMShape><fills><FillStyle index="1"><SolidColor color="#FF0000"/></FillStyle></fills><edges><Edge fillStyle1="1" edges="!0 0|1000 0|1000 300|0 300|0 0"/></edges></DOMShape>`;
   const br=a=>`<DOMSymbolInstance libraryItemName="Braco" symbolType="graphic"><matrix><Matrix a="${Math.cos(a)}" b="${Math.sin(a)}" c="${-Math.sin(a)}" d="${Math.cos(a)}" tx="100" ty="-100"/></matrix><transformationPoint><Point x="0" y="150"/></transformationPoint></DOMSymbolInstance>`;
   const pony=f.pony.replace('</layers>',`<DOMLayer name="braco"><frames><DOMFrame index="0" duration="1"><elements>${br(0)}</elements></DOMFrame><DOMFrame index="1" duration="1"><elements>${br(0.5236)}</elements></DOMFrame></frames></DOMLayer></layers>`);
   const bra=`<DOMSymbolItem xmlns="http://ns.adobe.com/xfl/2008/" name="Braco"><timeline><DOMTimeline name="Braco"><layers><DOMLayer name="f"><frames><DOMFrame index="0" duration="1"><elements>${sq2}</elements></DOMFrame></frames></DOMLayer></layers></DOMTimeline></timeline></DOMSymbolItem>`;
   const z=Fla2D.zipar([['DOMDocument.xml',f.doc],['LIBRARY/Pony.xml',pony],['LIBRARY/Braco.xml',bra]]),L=await Fla2D.leitorZip(z.buffer.slice(z.byteOffset,z.byteOffset+z.length));
   window.prompt=()=>'0';const o=await __estudioFLA('Pose',null,{leitor:L,todas:false});const k=Object.keys(o.trilhas).filter(x=>x.startsWith('p:'));
   return {k,v:k.length?o.trilhas[k[0]].map(q=>[q.f,q.v]).slice(0,4):[]}}""")
  ok('poses do puppet ao longo do tempo viram chaves de rotação das partes',len(r['k'])>=1 and any(abs(q[1]-30)<1 for q in r['v']),r)
  # 4c tween clássico: posição, rotação (horária, 1 volta extra não), escala e transparência
  r=pg.evaluate("""async()=>{const f=fixXFL(),sq2=`<DOMShape><fills><FillStyle index="1"><SolidColor color="#FF0000"/></FillStyle></fills><edges><Edge fillStyle1="1" edges="!0 0|1000 0|1000 300|0 300|0 0"/></edges></DOMShape>`;
   const br=(a,tx,sc,al)=>`<DOMSymbolInstance libraryItemName="Braco" symbolType="graphic"><matrix><Matrix a="${sc*Math.cos(a)}" b="${sc*Math.sin(a)}" c="${-sc*Math.sin(a)}" d="${sc*Math.cos(a)}" tx="${tx}" ty="-100"/></matrix><transformationPoint><Point x="0" y="150"/></transformationPoint><color><Color alphaMultiplier="${al}"/></color></DOMSymbolInstance>`;
   const pony=f.pony.replace('</layers>',`<DOMLayer name="braco"><frames><DOMFrame index="0" duration="6" tweenType="motion" motionTweenRotate="clockwise"><elements>${br(0,100,1,1)}</elements></DOMFrame><DOMFrame index="6" duration="1"><elements>${br(1.0472,160,2,0.5)}</elements></DOMFrame></frames></DOMLayer></layers>`);
   const bra=`<DOMSymbolItem xmlns="http://ns.adobe.com/xfl/2008/" name="Braco"><timeline><DOMTimeline name="Braco"><layers><DOMLayer name="f"><frames><DOMFrame index="0" duration="1"><elements>${sq2}</elements></DOMFrame></frames></DOMLayer></layers></DOMTimeline></timeline></DOMSymbolItem>`;
   const z=Fla2D.zipar([['DOMDocument.xml',f.doc],['LIBRARY/Pony.xml',pony],['LIBRARY/Braco.xml',bra]]),L=await Fla2D.leitorZip(z.buffer.slice(z.byteOffset,z.byteOffset+z.length));
   window.prompt=()=>'0';const o=await __estudioFLA('Tween',null,{leitor:L,todas:false});const g=p=>Object.keys(o.trilhas).filter(x=>x.startsWith(p+':')).map(k=>o.trilhas[k]);
   const rot=g('p'),esc=g('ps'),al=g('pa'),px=g('px');const mx=(t,i)=>t.map(a=>a.map(q=>q.v)).map(v=>Math.max(...v.map(Math.abs)));
   return {rot:rot.map(t=>t.map(q=>[q.f,q.v,q.e]).slice(0,3)),esc:esc.map(t=>t.map(q=>Math.round(q.v*100)/100)),al:al.map(t=>t.map(q=>Math.round(q.v*100)/100)),px:px.length,
    estado:(()=>{const e=Estudio2D.estado(o,3);return {ps:e.ps,pa:e.pa}})()}}""")
  ok('tween clássico: rotação, escala e transparência viram trilhas com interpolação',len(r['rot'])>=1 and len(r['esc'])>=1 and len(r['al'])>=1 and any(abs(v-2)<.05 for t in r['esc'] for v in t) and any(abs(v-.5)<.05 for t in r['al'] for v in t) and any(abs(q[1]-60)<1.5 for t in r['rot'] for q in t) and any(q[2]=='linear' for t in r['rot'] for q in t),r)
  # 5 exportação: boneco com imagens
  r=pg.evaluate("""async()=>{const N=Estudio2D,P=__estudio.P,mk=c=>{const cv=document.createElement('canvas');cv.width=40;cv.height=60;const x=cv.getContext('2d');x.fillStyle=c;x.fillRect(0,0,40,60);return cv.toDataURL()};
   P.recursos.r1=mk('#c0f');P.recursos.r2=mk('#0cf');P.recursos.r3=mk('#fc0');P.recursos.r4=mk('#fff');
   const im=(rec,ix)=>({tipo:'imagem',rec,ix,iy:-10,iw:40,ih:60,w:20,cor:'#888'});
   const o=N.objeto('boneco','Teste Export',{partes:[{id:'raiz',pai:null,x:0,y:0,rot:0,comp:1,z:0,desenho:{tipo:'nada',w:1,cor:'#000'}},
    {id:'corpo',pai:'raiz',x:0,y:0,rot:0,comp:30,z:1,desenho:im('r1',-20)},{id:'cabeca',pai:'corpo',x:0,y:-40,rot:0,comp:20,z:2,desenho:im('r2',-20)},
    {id:'boca_1',pai:'cabeca',x:5,y:5,rot:0,comp:8,z:3,desenho:{...im('r3',-5),troca:{grupo:'boca',i:0,n:2,chave:null,chaves:[]}}},{id:'boca_2',pai:'cabeca',x:5,y:5,rot:0,comp:8,z:3,desenho:{...im('r4',-5),troca:{grupo:'boca',i:1,n:2,chave:null,chaves:[]}}}]});
   o.base.x=200;o.base.y=300;N.chave(o,'x',0,200,'linear');N.chave(o,'x',24,400,'linear');__estudio.cena().objetos.push(o);
   const e=Fla2D.exportar(o,P.recursos,{largura:800,altura:600,fps:24}),L=await Fla2D.leitorZip(e.bytes.buffer.slice(e.bytes.byteOffset,e.bytes.byteOffset+e.bytes.length)),doc=await L.texto('DOMDocument.xml'),s=await L.texto('LIBRARY/'+e.simbolo+'.xml');
   window.__exp=e;return {camadas:e.partes,midias:e.midias,nomes:L.nomes,tw:/tweenType="motion"/.test(doc),cad:/Corpo ► |corpo ► cabeca/i.test(s),boca:((await L.texto('LIBRARY/'+e.simbolo+'_cabeca.xml')).match(/<DOMLayer name="[^"]*boca"/g)||[]).length,frames:(await L.texto('LIBRARY/'+e.simbolo+'_boca.xml')||'').split('DOMFrame index=').length-1,mime:await L.texto('mimetype')}}""")
  ok('exporta camadas (boca vira 1 camada com variantes)',r['camadas']==2 and r['boca']==1 and r['frames']==2,r)
  ok('exporta imagens, mimetype e interpolação',r['midias']==4 and r['mime']=='application/vnd.adobe.xfl' and r['tw'],r)
  ok('hierarquia no nome da camada (Pai ► Filho)',r['cad'],r)
  # 5b validade do pacote exportado: XML bem formado, mimetype primeiro e sem compressão, mídias referenciadas existem
  r=pg.evaluate("""async()=>{const e=window.__exp,b=e.bytes,L=await Fla2D.leitorZip(b.buffer.slice(b.byteOffset,b.byteOffset+b.length)),ruins=[];let xmls=0;
   for(const n of L.nomes.filter(n=>/\.xml$/i.test(n))){xmls++;const d=new DOMParser().parseFromString(await L.texto(n),'application/xml');if(d.querySelector('parsererror'))ruins.push(n)}
   const doc=await L.texto('DOMDocument.xml'),hr=[...doc.matchAll(/<DOMBitmapItem[^>]*href="([^"]+)"/g)].map(m=>m[1]),falta=hr.filter(h=>!L.nomes.some(n=>n.endsWith(h)));
   const dv=new DataView(b.buffer,b.byteOffset),nomeLen=dv.getUint16(26,true),metodo=dv.getUint16(8,true),primeiro=new TextDecoder().decode(b.subarray(30,30+nomeLen));
   return {xmls,ruins,hr:hr.length,falta,primeiro,metodo,pk:dv.getUint32(0,true)===0x04034b50,xflDoc:/<DOMDocument[^>]*xmlns="http:\/\/ns\.adobe\.com\/xfl\/2008\/"/.test(doc),fps:/frameRate="24"/.test(doc),w:/width="800"/.test(doc)}}""")
  ok('exportação: todo XML é bem formado',r['xmls']>=4 and not r['ruins'],r)
  ok('exportação: mimetype é a 1ª entrada e sem compressão (exigência do XFL)',r['pk'] and r['primeiro']=='mimetype' and r['metodo']==0,r)
  ok('exportação: namespace XFL, tamanho e fps do projeto',r['xflDoc'] and r['fps'] and r['w'],r)
  ok('exportação: toda imagem referenciada está no pacote',r['hr']>=4 and not r['falta'],r)
  # 6 ida e volta: reimporta o exportado
  r=pg.evaluate("""async()=>{const e=window.__exp,L=await Fla2D.leitorZip(e.bytes.buffer.slice(e.bytes.byteOffset,e.bytes.byteOffset+e.bytes.length)),o=await __estudioFLA('Reimport',null,{leitor:L});
   return {partes:o.partes.filter(p=>p.desenho.tipo==='imagem').length,troca:o.partes.filter(p=>p.desenho.troca).length,x:(o.trilhas.x||[]).length,pais:o.partes.filter(p=>p.pai&&p.pai!=='raiz').length}}""")
  ok('ida e volta: partes com imagem voltam',r['partes']>=4,r)
  ok('ida e volta: variantes de boca voltam',r['troca']>=2,r)
  ok('ida e volta: movimento volta',r['x']==2,r)
  ok('ida e volta: articulações (pais) voltam',r['pais']>=2,r)
  # 7 download pelo botão da aba MLP
  pg.locator('.mlpAbas button',has_text='Importar').click();pg.wait_for_timeout(300)
  btn=pg.locator('#mlp button',has_text='Exportar .fla')
  ok('botão Exportar .fla na aba MLP',btn.count()==1)
  pg.evaluate("__estudio.sel=__estudio.cena().objetos.find(o=>o.nome==='Teste Export').id")
  with pg.expect_download(timeout=5000) as d:btn.click()
  ok('download .fla gerado',d.value.suggested_filename.endswith('.fla'),d.value.suggested_filename)
  ok('botão Pasta XFL na aba MLP',pg.locator('#mlp button',has_text='Pasta XFL').count()==1)
  # 8 recusas
  r=pg.evaluate("""async()=>{const out={};try{await Fla2D.swf(new Uint8Array([90,87,83,9,0,0,0,0]).buffer)}catch(e){out.lzma=e.message}
   try{await Fla2D.swf(new Uint8Array([1,2,3,4]).buffer)}catch(e){out.inv=e.message}
   try{Fla2D.recusar(new Uint8Array([0xD0,0xCF,0x11]))}catch(e){out.bin=e.message}return out}""")
  ok('SWF LZMA corrompido é recusado sem travar',bool(r.get('lzma')),r)
  ok('SWF inválido recusado',r.get('inv','').find('swf')>=0,r)
  ok('FLA binário antigo recusado',r.get('bin','').find('formato antigo')>=0,r)
  # 9 SWF sintético: 1 bitmap lossless + forma + DoAction (não executa)
  r=pg.evaluate("""async()=>{const tag=(t,d)=>d.length<63?[(t<<6|d.length)&255,t>>2,...d]:null;
   const px=new Uint8Array([255,255,0,0, 255,0,255,0, 255,0,0,255, 255,9,9,9]);const zl=new Uint8Array(await new Response(new Blob([px]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
   const tags=[...tag(36,[7,0,5,2,0,2,0,...zl]),...tag(12,[0,0]),0,0];const body=new Uint8Array([0x08,0,0,24,1,0,...tags]);
   const swf=new Uint8Array([0x43,0x57,0x53,9,0,0,0,0,...new Uint8Array(await new Response(new Blob([body]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer())]);
   const I=await Fla2D.swf(swf.buffer);return {b:I.bitmaps.length,av:I.avisos,sc:I.scripts,fps:I.fps}}""")
  ok('SWF: lê cabeçalho e extrai a imagem embutida',r['b']==1 and r['sc']==1,r)
  ok('SWF: ActionScript só contado, nunca executado',any('ActionScript' in a for a in r['av']),r)
  # 9b SWF: formas vetoriais + sprite + LZMA
  for comp in ('raw','zlib','lzma'):
    bb=list(swf(comp))
    r=pg.evaluate("async b=>{const I=await Fla2D.swf(new Uint8Array(b).buffer);return {g:I.camadas.some(c=>/<linearGradient/.test(c.svg)&&/url\(#sg/.test(c.svg)),bm:I.camadas.some(c=>/<pattern/.test(c.svg)&&/data:image\/png/.test(c.svg)&&!/@@/.test(c.svg)),c:I.camadas.slice(0,2).map(c=>[c.nome,c.m[4],c.m[5],c.svg.includes('#FF0000')||c.svg.includes('#ff0000')?'v':c.svg.includes('#0000ff')?'a':'?']),f:I.formas,s:I.sprites,sc:I.scripts,w:I.larg}}",bb)
    ok('SWF '+comp+': formas, sprite, gradiente e bitmap como preenchimento',r['f']==4 and r['s']==1 and len(r['c'])==2 and r['g'] and r['bm'] and r['c'][0][1]==50 and r['c'][1][1]==200 and r['c'][1][3]=='a' and r['c'][0][3]=='v' and r['w']==550 and r['sc']==1,r)
  bb=list(swf('zlib'))
  r=pg.evaluate("async b=>{const f=new File([new Uint8Array(b)],'x.swf'),n0=__estudio.cena().objetos.length;const o=await __estudioSWF('Swf',new Uint8Array(b).buffer);return {n:__estudio.cena().objetos.length-n0,p:o?o.partes.length:0}}",bb)
  ok('SWF vira puppet com 4 partes no palco',r['n']==1 and r['p']==5,r)
  bb=list(swf('zlib',True))
  r=pg.evaluate("""async b=>{const I=await Fla2D.swf(new Uint8Array(b).buffer),q=I.quadroDe(1).get('camada 1'),q0=I.quadroDe(0).get('camada 1');window.prompt=()=>'0';const o=await __estudioSWF('Anim',new Uint8Array(b).buffer);
   const k=n=>Object.keys(o.trilhas).filter(x=>x.startsWith(n+':')).map(x=>o.trilhas[x].map(z=>[z.f,Math.round(z.v*100)/100]));return {nq:I.nq,al:q&&q.al,x0:q0.m[4],x1:q&&q.m[4],p:k('p'),ps:k('ps'),pa:k('pa'),px:k('px').length}}""",bb)
  ok('SWF animado: todos os quadros lidos, com posição, rotação, escala e transparência',r['nq']==2 and abs(r['al']-.5)<.01 and r['x1']==150 and any(any(abs(z[1]-45)<1 for z in t) for t in r['p']) and any(any(abs(z[1]-2)<.05 for z in t) for t in r['ps']) and any(any(abs(z[1]-.5)<.02 for z in t) for t in r['pa']) and r['px']>=1,r)
  # cache + progressivo + indicador (arquivo sintético com 2 vistas)
  r=pg.evaluate("""async()=>{const z=zipFix(),buf=()=>z.buffer.slice(z.byteOffset,z.byteOffset+z.length);window.prompt=()=>'0';await __astraCacheLimpar();
   const L=await Fla2D.leitorZip(buf());let t0=performance.now();const o=await __estudioFLA('Pony',buf(),{todas:true,progressivo:true,leitor:L});const temBarra=!!document.getElementById('impProg'),antes=(o.angulos||[]).length;await o.__prontos;const t1=performance.now()-t0;
   await new Promise(r=>setTimeout(r,1800));const sumiu=!document.getElementById('impProg');
   const n0=__estudio.cena().objetos.length;t0=performance.now();const L2=await Fla2D.leitorZip(buf());const o2=await __estudioFLA('Pony',buf(),{todas:true,leitor:L2});const t2=performance.now()-t0;
   const rec=o2.partes.filter(p=>p.desenho.rec).every(p=>__estudio.P.recursos[p.desenho.rec]);
   return {temBarra,antes,ang:(o.angulos||[]).length,ang2:(o2.angulos||[]).length,sumiu,novo:__estudio.cena().objetos.length-n0,p1:o.partes.length,p2:o2.partes.length,tr1:Object.keys(o.trilhas).length,tr2:Object.keys(o2.trilhas).length,rec,id:o.id!==o2.id,t1,t2}}""")
  ok('importação progressiva mostra barra e termina em __prontos',r['temBarra'] and r['antes']>=1 and r['ang']>=2 and r['sumiu'],r)
  ok('2ª importação vem do cache, idêntica e com imagens',r['novo']==1 and r['p1']==r['p2'] and r['ang']==r['ang2'] and r['tr1']==r['tr2'] and r['rec'] and r['id'],r)
  ok('sem erros no console',not errs,errs[:3])
  # 10 testes unitários existentes
  pg.goto('http://localhost:8765/testes.html');pg.wait_for_timeout(2500);t=pg.inner_text('#r')
  ok('testes.html passa',('TODOS PASSARAM' in t),t[-300:])
  print('\n'.join(R));print(t.strip().splitlines()[-1] if t.strip() else '')
  b.close()
finally:srv.terminate()
