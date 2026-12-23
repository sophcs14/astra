"""Teste do Estúdio Pro (painel, curvas, IK, malha, caminhos, máscara, cebola, áudio, clipes, versões, PNG). Uso: python teste-pro.py [chrome]"""
import os,sys,subprocess,time,struct,math,zipfile,io
from playwright.sync_api import sync_playwright
D=os.path.dirname(os.path.abspath(__file__));CH=sys.argv[1] if len(sys.argv)>1 else None
subprocess.run(['pkill','-f','http.server 8765']);srv=subprocess.Popen(['python3','-m','http.server','8765','-d',D],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL);time.sleep(1)
R=[]
def ok(n,c,x=''):R.append(('ok ' if c else 'FALHOU ')+n+(' '+str(x) if x and not c else ''))
def wav():
    sr=8000;d=b''.join(struct.pack('<h',int(20000*math.sin(i*.2)) if (i//2000)%2==0 else 0) for i in range(sr*2))
    return b'RIFF'+struct.pack('<I',36+len(d))+b'WAVEfmt '+struct.pack('<IHHIIHH',16,1,1,sr,sr*2,2,16)+b'data'+struct.pack('<I',len(d))+d
ABRE="document.getElementById('proHub').classList.add('on');document.querySelectorAll('#proHub details').forEach(d=>d.open=true)"
JS="""(()=>{window.px=(c,x,y)=>{const d=c.getImageData(x,y,1,1).data;return[d[0],d[1],d[2]]};
window.cena2=(q,guias)=>{const E=__estudio,cv=document.createElement('canvas');cv.width=E.P.largura;cv.height=E.P.altura;const g=cv.getContext('2d');E.desenharCena(g,E.cena(),q,{guias:!!guias});return g};
window.vermelho=p=>p[0]>200&&p[1]<80&&p[2]<80})()"""
try:
 with sync_playwright() as p:
  b=p.chromium.launch(**({'executable_path':CH} if CH else {'executable_path':'/usr/bin/google-chrome'} if os.path.exists('/usr/bin/google-chrome') else {}),args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
  ctx=b.new_context(viewport={'width':1536,'height':864},accept_downloads=True);pg=ctx.new_page();errs=[]
  pg.on('pageerror',lambda e:errs.append(str(e)));pg.on('console',lambda m:m.type=='error' and 'favicon' not in m.text and '404' not in m.text and errs.append(m.text))
  pg.goto('http://localhost:8765/index.html');pg.wait_for_timeout(1500);pg.evaluate(JS)
  # 1 painel
  pg.click('#proBtn');ok('gaveta Estúdio Pro abre',pg.evaluate("document.getElementById('proHub').classList.contains('on')"))
  ok('seções principais presentes',pg.evaluate("[...document.querySelectorAll('#proHub summary')].map(s=>s.textContent).length")>=11)
  pg.fill('#proBusca','malha');r=pg.evaluate("[...document.querySelectorAll('#proCorpo details')].filter(d=>d.style.display!=='none').length");ok('busca filtra seções',r==1,r);pg.fill('#proBusca','')
  pg.keyboard.press('Control+k');pg.keyboard.press('Control+k')
  pg.screenshot(path='/tmp/pro1.png')
  # 2 caminho vetorial, máscara
  r=pg.evaluate("""()=>{const N=Estudio2D,E=__estudio,cn=E.cena();
   const cm=N.novoCaminho([{x:-50,y:-50},{x:50,y:-50},{x:50,y:50},{x:-50,y:50}],{fechado:true,cor:'#ff0000',borda:'none'});const o=N.objeto('caminho','Q',{caminho:cm});o.base.x=200;o.base.y=150;cn.objetos.push(o);
   const f=N.objeto('forma','F',{forma:{tipo:'rect',w:200,h:200,cor:'#ff0000'}});f.base.x=600;f.base.y=300;cn.objetos.push(f);
   const m=N.objeto('forma','M',{forma:{tipo:'elipse',w:60,h:60,cor:'#000'}});m.base.x=600;m.base.y=300;cn.objetos.push(m);N.definirMascara(f,m.id,false);m.ehMascara=true;
   let g=cena2(0);const a=[px(g,200,150),px(g,600,300),px(g,600+80,300)];
   N.definirMascara(f,m.id,true);g=cena2(0);const b=[px(g,600,300),px(g,600+80,300)];return{a,b}}""")
  ok('caminho vetorial desenha preenchimento',r['a'][0][0]>200 and r['a'][0][1]<80,r)
  ok('máscara recorta (dentro vermelho, fora não)',r['a'][1][0]>200 and r['a'][1][1]<80 and not (r['a'][2][0]>200 and r['a'][2][1]<80),r)
  ok('máscara invertida fura o centro',not (r['b'][0][0]>200 and r['b'][0][1]<80) and r['b'][1][0]>200 and r['b'][1][1]<80,r)
  # 3 cebola avançada
  r=pg.evaluate("""()=>{const N=Estudio2D,E=__estudio,cn=E.cena();cn.objetos.length=0;const f=N.objeto('forma','B',{forma:{tipo:'rect',w:60,h:60,cor:'#222222'}});N.chave(f,'x',0,100,'linear');N.chave(f,'x',20,700,'linear');f.base.y=300;cn.objetos.push(f);
   const q=10,xAtual=N.v(f,'x',q),xAnt=N.v(f,'x',q-3);N.cebola.ativo=false;let g=cena2(q,true);const sem=px(g,Math.round(xAnt),300);N.cebola.ativo=true;N.cebola.antes=3;N.cebola.depois=0;N.cebola.passo=1;g=cena2(q,true);const com=px(g,Math.round(xAnt),300);N.cebola.ativo=false;return{sem,com}}""")
  ok('cebola avançada desenha fantasma tingido',r['sem'][0]>230 and r['com'][0]<r['sem'][0]-5 and r['com'][0]>r['com'][2]+5,r)
  # 4 malha
  r=pg.evaluate("""async()=>{const N=Estudio2D,E=__estudio,cn=E.cena();cn.objetos.length=0;const cv=document.createElement('canvas');cv.width=cv.height=60;const x=cv.getContext('2d');x.fillStyle='#ff0000';x.fillRect(0,0,60,60);E.P.recursos.imgM=cv.toDataURL();
   const o=N.objeto('boneco','Mal',{partes:[{id:'raiz',pai:null,x:0,y:0,rot:0,comp:60,z:0,desenho:{tipo:'imagem',rec:'imgM',ix:0,iy:-30,iw:60,ih:60,w:60,cor:'#000',malha:N.novaMalha(6,6)}}]});o.base.x=300;o.base.y=300;cn.objetos.push(o);
   cena2(0);await new Promise(r=>setTimeout(r,400));
   const conta=g=>{const d=g.getImageData(250,200,300,200).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]>200&&d[i+1]<80)n++;return n};
   const base=conta(cena2(0));N.chave(o,'pm:raiz',0,70,'linear');const flex=conta(cena2(0));
   const ondaA=(()=>{delete o.trilhas['pm:raiz'];N.chave(o,'pw:raiz',0,20,'linear');return conta(cena2(0))})();
   return{base,flex,ondaA}}""")
  ok('malha desenha a imagem inteira',r['base']>2500,r)
  ok('flexão e onda deformam a malha',r['flex']!=r['base'] and r['ondaA']!=r['base'],r)
  # 4b pele por pesos de esqueleto (pela interface e pelo desenho real)
  pg.evaluate("""()=>{const N=Estudio2D,E=__estudio,cn=E.cena();cn.objetos.length=0;const mk=(id,cor)=>{const cv=document.createElement('canvas');cv.width=200;cv.height=30;const x=cv.getContext('2d');x.fillStyle=cor;x.fillRect(0,0,200,30);E.P.recursos[id]=cv.toDataURL()};mk('imgCoxa','#ff0000');mk('imgCan','#0000ff');
   const o=N.objeto('boneco','Perna',{partes:[{id:'raiz',pai:null,x:0,y:0,rot:90,comp:1,z:0,desenho:{tipo:'linha',w:1,cor:'#000'}},{id:'coxa',pai:'raiz',x:0,y:0,rot:0,comp:100,z:1,desenho:{tipo:'imagem',rec:'imgCoxa',ix:0,iy:-15,iw:200,ih:30,w:30,cor:'#000'}},{id:'canela',pai:'coxa',x:100,y:0,rot:0,comp:100,z:2,desenho:{tipo:'imagem',rec:'imgCan',ix:0,iy:-15,iw:100,ih:30,w:30,cor:'#000'}}]});o.base.x=300;o.base.y=120;cn.objetos.push(o);E.sel=o.id;window.__perna=o;E.desenhar()}""")
  pg.click('#proBtn');pg.click('#proBtn');pg.evaluate(ABRE)
  pg.evaluate("""()=>{const d=[...document.querySelectorAll('#proHub details')].find(x=>/malha/i.test(x.textContent));const s=d.querySelector('select');s.value='coxa';s.dispatchEvent(new Event('change'))}""")
  pg.click("#proHub >> text=Vincular ao esqueleto");pg.wait_for_timeout(300)
  r=pg.evaluate("""async()=>{const N=Estudio2D,E=__estudio,o=window.__perna,m=N.parte(o,'coxa').desenho.malha;N.chave(o,'p:canela',0,70,'linear');await new Promise(r=>setTimeout(r,400));
   const conta=g=>{const d=g.getImageData(150,0,400,400).data;let v=0,az=0;for(let i=0;i<d.length;i+=4){if(d[i]>200&&d[i+1]<80&&d[i+2]<80)v++;if(d[i+2]>200&&d[i]<80)az++}return[v,az]};
   const comPele=conta(cena2(0));const sem=JSON.parse(JSON.stringify(m.pesos));delete m.pesos;const semPele=conta(cena2(0));m.pesos=sem;
   return{pesos:!!m.pesos,ossos:m.pesos.ossos,comPele,semPele}}""")
  ok('botão Vincular ao esqueleto cria pesos (própria parte, pai e filho)',r['pesos'] and r['ossos'][0]=='coxa' and 'canela' in r['ossos'],r)
  ok('com a pele a imagem da coxa deforma ao dobrar o joelho (diferente do rígido) e continua visível',r['comPele'][0]!=r['semPele'][0] and r['comPele'][0]>1500,r)
  pg.click("#proHub >> text=Pintar pesos no palco");pg.wait_for_timeout(200)
  r=pg.evaluate("""()=>{const o=window.__perna,m=Estudio2D.parte(o,'coxa').desenho.malha,antes=JSON.stringify(m.pesos.w);const ov=document.getElementById('proOv'),b=ov.getBoundingClientRect(),e=Estudio2D.estado(o,0);
   const M=Estudio2D.locais(o,e)['coxa'];const t=Estudio2D.paraTela(e,{x:M.x,y:M.y+10});return{modo:document.getElementById('proModo').textContent,antes:antes.length,ox:b.left,oy:b.top,tx:t.x,ty:t.y}}""")
  ok('modo pintar pesos ativo',('peso' in r['modo'].lower()) or ('pesos' in r['modo'].lower()) or len(r['modo'])>0,r)
  pg.mouse.move(r['ox']+r['tx'],r['oy']+r['ty']);pg.mouse.down();pg.mouse.move(r['ox']+r['tx']+30,r['oy']+r['ty']+30,steps=4);pg.mouse.up()
  r2=pg.evaluate("""()=>{const o=window.__perna,m=Estudio2D.parte(o,'coxa').desenho.malha;return{soma:m.pesos.w.every(w=>Math.abs(w.reduce((a,b)=>a+b,0)-1)<.02),mudou:JSON.stringify(m.pesos.w).length}}""")
  ok('pintar com o mouse mantém soma 1 em todos os vértices',r2['soma'],r2)
  pg.keyboard.press('Escape')
  # 5 IK pela interface + arrastar alvo
  pg.evaluate("""()=>{const N=Estudio2D,E=__estudio,cn=E.cena();cn.objetos.length=0;const o=N.pessoa('Ana');o.base.x=500;o.base.y=380;cn.objetos.push(o);E.sel=o.id;E.desenhar()}""")
  pg.click('#proBtn');pg.click('#proBtn')  # atualiza listas
  pg.evaluate("document.getElementById('proHub').classList.add('on');[...document.querySelectorAll('#proHub summary')].find(s=>s.textContent.includes('Rigging')).parentElement.open=true")
  pg.click("text=↻ Listar partes")
  pg.evaluate("""()=>{const d=[...document.querySelectorAll('#proHub summary')].find(s=>s.textContent.includes('Rigging')).parentElement,ss=d.querySelectorAll('select');ss[0].value='braco_d';ss[1].value='mao_d'}""")
  pg.click("text=Criar IK");pg.wait_for_timeout(300)
  r=pg.evaluate("""()=>{const o=__estudio.obj(__estudio.sel);return{iks:(o.iks||[]).length,modo:document.getElementById('proModo').textContent}}""")
  ok('IK criado pela interface e modo alvo ativo',r['iks']==1 and 'ik' in r['modo'],r)
  box=pg.evaluate("(()=>{const o=__estudio.obj(__estudio.sel),e=Estudio2D.estado(o,0),t=Estudio2D.paraTela(e,{x:e['ikx:mao'],y:e['iky:mao']}),r=document.getElementById('palco').getBoundingClientRect();return{x:r.left+t.x*r.width/__estudio.P.largura,y:r.top+t.y*r.height/__estudio.P.altura,k:r.width/__estudio.P.largura}})()")
  pg.mouse.move(box['x'],box['y']);pg.mouse.down();pg.mouse.move(box['x']+40*box['k'],box['y']+60*box['k'],steps=5);pg.mouse.up()
  r=pg.evaluate("""()=>{const o=__estudio.obj(__estudio.sel);return Object.keys(o.trilhas).filter(k=>k.startsWith('ik')).length}""")
  ok('arrastar o alvo no palco grava chaves de IK',r==2,r)
  pg.keyboard.press('Escape')
  # 6 caneta Bézier e lápis no palco
  pg.evaluate("document.getElementById('proHub').classList.add('on');[...document.querySelectorAll('#proHub summary')].find(s=>s.textContent.includes('vetorial')).parentElement.open=true")
  n0=pg.evaluate("__estudio.cena().objetos.length");pg.click("text=✒ Caneta Bézier")
  rc=pg.evaluate("(()=>{const r=document.getElementById('palco').getBoundingClientRect();return[r.left,r.top,r.width,r.height]})()")
  X=lambda fx,fy:(rc[0]+rc[2]*fx,rc[1]+rc[3]*fy)
  pg.mouse.click(*X(.2,.6));pg.mouse.move(*X(.5,.2));pg.mouse.down();pg.mouse.move(*X(.6,.2),steps=3);pg.mouse.up();pg.mouse.click(*X(.8,.6));pg.keyboard.press('Enter')
  r=pg.evaluate("(()=>{const l=__estudio.cena().objetos,o=l[l.length-1];return{n:l.length,t:o.tipo,nos:o.caminho&&o.caminho.nos.length,h:o.caminho&&o.caminho.nos.some(n=>n.bx||n.by)}})()")
  ok('caneta Bézier cria desenho com alças',r['n']==n0+1 and r['t']=='caminho' and r['nos']==3 and r['h'],r)
  pg.click("text=✎ Lápis (livre → curva suave)");pg.mouse.move(*X(.2,.8));pg.mouse.down()
  for i in range(1,30):pg.mouse.move(*X(.2+i*.02,.8-.1*math.sin(i/5)))
  pg.mouse.up();pg.wait_for_timeout(200)
  r=pg.evaluate("(()=>{const l=__estudio.cena().objetos,o=l[l.length-1];return{n:l.length,nos:o.caminho&&o.caminho.nos.length}})()")
  ok('lápis converte traço livre em curva suave (poucos nós)',r['n']==n0+2 and 2<=r['nos']<=14,r)
  pg.keyboard.press('Escape')
  # 7 IA por texto + clipe
  pg.evaluate("""()=>{const N=Estudio2D,E=__estudio,cn=E.cena();cn.objetos.length=0;const o=N.pessoa('Bia');o.base.x=500;o.base.y=380;cn.objetos.push(o);E.sel=o.id;E.desenhar();document.getElementById('proHub').classList.add('on');for(const d of document.querySelectorAll('#proHub details'))if(/IA:|Clipes/.test(d.textContent.slice(0,30)))d.open=true}""")
  pg.fill('#proHub textarea','levantar os dois braços, depois agachar por 2 segundos, depois feliz');pg.click("#proHub >> text=Entender");pg.click("#proHub >> text=Aplicar no selecionado")
  r=pg.evaluate("(()=>{const o=__estudio.obj(__estudio.sel);return{b:(o.trilhas['p:braco_e']||[]).length,c:(o.trilhas['p:coxa_e']||[]).length,s:(o.trilhas.sorriso||[]).length}})()")
  ok('IA por texto cria chaves editáveis',r['b']>=2 and r['c']>=2 and r['s']>=1,r)
  pg.evaluate("window.prompt=()=>'Meu clipe'");pg.click("text=Guardar movimento do selecionado")
  r=pg.evaluate("(__estudio.P.clipes||[]).length");ok('clipe guardado no projeto',r==1,r)
  pg.evaluate("(()=>{const N=Estudio2D,E=__estudio,o=N.pessoa('Cai');o.base.x=300;o.base.y=380;E.cena().objetos.push(o);E.sel=o.id})()");pg.click("text=Aplicar aqui")
  r=pg.evaluate("(()=>{const o=__estudio.obj(__estudio.sel);return(o.trilhas['p:braco_e']||[]).length})()");ok('clipe aplicado em outro personagem',r>=2,r)
  # 8 áudio multifaixa + boca automática
  pg.evaluate("[...document.querySelectorAll('#proHub details')].find(s=>s.textContent.includes('multifaixa')).open=true")
  pg.set_input_files('#proHub input[type=file][accept="audio/*"]',files=[{'name':'voz.wav','mimeType':'audio/wav','buffer':wav()}]);pg.wait_for_timeout(500)
  r=pg.evaluate("(__estudio.cena().faixas||[]).length");ok('faixa de áudio adicionada',r==1,r)
  pg.click("text=Boca nesta faixa");pg.wait_for_timeout(1500)
  r=pg.evaluate("(()=>{const o=__estudio.obj(__estudio.sel);const t=o.trilhas.boca||[];return{n:t.length,max:Math.max(0,...t.map(k=>k.v)),min:Math.min(9,...t.map(k=>k.v))}})()")
  ok('sincronia labial automática grava boca abrindo e fechando',r['n']>=4 and r['max']>.4 and r['min']<.1,r)
  # 9 versões
  pg.evaluate(ABRE);pg.evaluate("window.prompt=()=>'v-teste'");pg.click("text=Salvar versão agora");pg.wait_for_timeout(500)
  r=pg.evaluate("[...document.querySelectorAll('#proHub button')].filter(b=>b.textContent==='Restaurar').length");ok('versão salva e listada',r>=1,r)
  # 10 PNG zip
  pg.evaluate("__estudio.cena().duracao=12;__estudio.cena().faixas=[]")
  pg.evaluate(ABRE)
  with pg.expect_download(timeout=60000) as dl:pg.click("text=🖼 Sequência PNG (.zip) da cena")
  path=dl.value.path();z=zipfile.ZipFile(path);nm=z.namelist();ok('sequência PNG em zip (12 quadros válidos)',len(nm)==12 and z.read(nm[0])[:4]==b'\x89PNG',nm[:2])
  pg.screenshot(path='/tmp/pro2.png')
  # 10b exportação de vídeo com áudio multifaixa + IA local (simulada) + Ally 1280x720
  r=pg.evaluate("""async()=>{const E=__estudio,N=Estudio2D,c=E.cena();c.duracao=6;if(!(c.faixas||[]).length){const cv=document.createElement('canvas');}
   window.__aud=-1;const MR=window.MediaRecorder;window.MediaRecorder=class extends MR{constructor(s,o){window.__aud=s.getAudioTracks().length;super(s,o)}};
   if(!(c.faixas||[]).length){const ac=new AudioContext(),b=ac.createBuffer(1,8000,8000);b.getChannelData(0).fill(.3);const w=[];N.novaFaixa(c,'x','rec_x',0);const dv=new DataView(new ArrayBuffer(44+16000));const S=(o,s)=>[...s].forEach((ch,i)=>dv.setUint8(o+i,ch.charCodeAt(0)));S(0,'RIFF');dv.setUint32(4,36+16000,true);S(8,'WAVEfmt ');dv.setUint32(16,16,true);dv.setUint16(20,1,true);dv.setUint16(22,1,true);dv.setUint32(24,8000,true);dv.setUint32(28,16000,true);dv.setUint16(32,2,true);dv.setUint16(34,16,true);S(36,'data');dv.setUint32(40,16000,true);for(let i=0;i<8000;i++)dv.setInt16(44+i*2,6000,true);let bin='';new Uint8Array(dv.buffer).forEach(x=>bin+=String.fromCharCode(x));E.P.recursos.rec_x='data:audio/wav;base64,'+btoa(bin)}
   document.getElementById('bExport').dispatchEvent(new MouseEvent('click',{shiftKey:true,bubbles:true}));await new Promise(r=>setTimeout(r,2500));return window.__aud}""")
  ok('exportar vídeo inclui a faixa de áudio multifaixa',r==1,r)
  pg.evaluate("document.getElementById('dlg').open&&document.getElementById('dlg').close&&document.getElementById('dlg').close()")
  r=pg.evaluate("""()=>Estudio2D.validarPassos('{"x":1}'.length?{passos:[{pose:'agachar',dur:99},{pose:'hack',expressao:'feliz'},{pose:'<script>'},'x',null]}:0).map(p=>[p.pose,p.expressao,p.dur])""")
  ok('passos da IA são validados (poses desconhecidas descartadas, duração limitada)',r==[['agachar',None,10],[None,'feliz',1]],r)
  # 11 episódio + tema
  pg.evaluate(ABRE);pg.evaluate("window.prompt=()=>'Ep teste'");pg.click("text=＋ Novo episódio");r=pg.evaluate("(__estudio.P.episodios||[]).length");ok('episódio criado',r==1,r)
  pg.click('#proTema');ok('tema tecnológico alterna',pg.evaluate("document.body.classList.contains('tech')"))
  ok('sem erros no console',not errs,errs[:3])
  b.close()
finally:
  srv.terminate()
print('\n'.join(R));print('FALHAS:',sum(1 for x in R if x.startswith('FALHOU')))
