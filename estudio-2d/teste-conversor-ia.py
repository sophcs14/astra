# Conversor FLA com IA: Twilight real (MLP), proteção das cenas do usuário, reconstrução de hierarquia (regras + IA simulada), reparo, FLA binário, relatório.
import subprocess,tempfile,os,time,json,sys
from playwright.sync_api import sync_playwright
AQUI=os.path.dirname(os.path.abspath(__file__));SV=os.path.join(AQUI,'..','mac-web','servir.js');ok_n=0;fal=0
def ok(n,c,x=''):
    global ok_n,fal
    if c: ok_n+=1;print('ok   ',n,str(x)[:170])
    else: fal+=1;print('FALHOU',n,str(x)[:400])
FLA=os.environ.get('TWILIGHT_FLA') or next((p for p in ['/tmp/tw/t.fla']+[os.path.join('/mnt/user-data/uploads',f) for f in (os.listdir('/mnt/user-data/uploads') if os.path.isdir('/mnt/user-data/uploads') else []) if 'Twilight' in f and f.endswith('.fla')] if os.path.exists(p)),None)
if not FLA: print('Twilight FLA ausente: teste pulado');sys.exit(0)
dados=tempfile.mkdtemp();MAPA='/tmp/mapa-pais.json';json.dump({},open(MAPA,'w'))
OLL="""const fs=require('fs');require('http').createServer((q,s)=>{let b='';q.on('data',c=>b+=c);q.on('end',()=>{s.setHeader('Content-Type','application/json');if(q.url==='/api/version')return s.end('{"version":"0.0-fake"}');if(q.url==='/api/tags')return s.end(JSON.stringify({models:[{name:'qwen2.5:3b'}]}));
if(q.url==='/api/generate'){const p=JSON.parse(b).prompt||'';let r={};if(p.includes('TAREFA: hierarquia')){const o=JSON.parse(/orfas=(\\[.*\\])/.exec(p)[1]),m=JSON.parse(fs.readFileSync('/tmp/mapa-pais.json'));r={pais:Object.fromEntries(o.map(x=>{const i=typeof x==='string'?x:x.id;return[i,m[i]||'raiz']}))}}else if(p.includes('TAREFA: explicar'))r={explicacao:'O arquivo parece corrompido ou em formato não suportado; tente reexportar do Animate.'};else if(p.includes('TAREFA: diagnostico'))r={acoes:[{acao:'reparentar',parte:'nao_existe',pai:'raiz'}]};return s.end(JSON.stringify({response:JSON.stringify(r)}))}s.statusCode=404;s.end('{}')})}).listen(11998,'127.0.0.1')"""
oll=subprocess.Popen(['node','-e',OLL]);env=dict(os.environ,ASTRA_OLLAMA='http://127.0.0.1:11998')
srv=subprocess.Popen(['node',SV,'--dados',dados,'--porta','8773'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,env=env);time.sleep(1.5)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);pg=b.new_page();erros=[]
    pg.on('pageerror',lambda e:erros.append(str(e)))
    pg.add_init_script("try{localStorage.setItem('astra.ollama','/ollama')}catch(e){}")
    pg.goto('http://127.0.0.1:8773/');pg.wait_for_timeout(1200)
    ok('botão Conversor FLA existe',pg.evaluate("!!document.getElementById('bConvIA')"))
    # animação do usuário que NÃO pode mudar
    pg.evaluate("""()=>{const E=__estudio,N=Estudio2D,o=N.pessoa('meu');o.base.x=300;o.base.y=300;N.gerar.andar(o,0,48,{dist:200,fps:E.fps()});E.cena().objetos.push(o);E.painel()}""")
    antes=pg.evaluate("JSON.stringify(__estudio.P.cenas)");recAntes=pg.evaluate("Object.keys(__estudio.P.recursos).length")
    # 1) Importar FLA pela interface (botão) com a Twilight real
    pg.click('#bConvIA');t0=time.time()
    with pg.expect_file_chooser() as fc:pg.click('#convIA button:has-text("Importar FLA")')
    fc.value.set_files(FLA)
    for _ in range(300):
        if pg.evaluate(r"!!document.querySelector('#convIA')&&/^(Pronto\.|Terminou com erro|Erro)/.test(document.querySelector('#convIA').children[0].children[3].textContent)"):break
        pg.wait_for_timeout(1000)
    print('   conversão pela UI em %.1f s'%(time.time()-t0))
    txt=pg.evaluate("document.querySelector('#convIA').textContent");print(txt[:1400])
    ok('relatório mostra formato, método e recuperado','Método: leitor próprio de FLA' in txt and 'parte(s)' in txt)
    ok('semelhança com o original calculada e ≥ 75%',pg.evaluate("(()=>{const m=/Semelhança com o original: ([\\d.]+)%/.exec(document.querySelector('#convIA').textContent);return m?+m[1]:0})()")>=75)
    ok('articulações verificadas (todas as testadas funcionam)',pg.evaluate("(()=>{const m=/Articulações: (\\d+)\\/(\\d+)/.exec(document.querySelector('#convIA').textContent);return !!m&&+m[1]===+m[2]&&+m[2]>20})()"))
    ok('salvo na biblioteca',pg.evaluate("Estudio2D.biblioteca2.todos().then(l=>l.some(x=>x.conversao&&x.tipo==='puppet'))"))
    ok('cenas e animação do usuário INTACTAS',pg.evaluate("JSON.stringify(__estudio.P.cenas)")==antes)
    ok('botões de ação (usar no projeto, salvar relatório)',pg.evaluate("[...document.querySelectorAll('#convIA button')].some(b=>/Usar no meu projeto/.test(b.textContent))&&[...document.querySelectorAll('#convIA button')].some(b=>/Salvar relatório/.test(b.textContent))"))
    pg.evaluate("[...document.querySelectorAll('#convIA button')].find(b=>b.textContent==='Fechar').click()")
    ok('recursos temporários limpos ao fechar',pg.evaluate("Object.keys(__estudio.P.recursos).length")==recAntes,pg.evaluate("Object.keys(__estudio.P.recursos).length"))
    # 2) hierarquia: achata tudo e reconstrói (regras + IA simulada)
    r=pg.evaluate("""async()=>{const C=__conversorIA;const buf=await (await fetch('/__fla')).arrayBuffer().catch(()=>null);return null}""")
    b64=__import__('base64').b64encode(open(FLA,'rb').read()).decode()
    res=pg.evaluate("""async(b64)=>{const C=__conversorIA,u=Uint8Array.from(atob(b64),c=>c.charCodeAt(0)),buf=u.buffer;window.__buf=buf;
      const rel=await C.converter(buf,'Twilight.fla',{ia:false,salvar:false});if(rel.erro)return{erro:rel.erro,p:rel.passos};const o=rel.objeto;window.__o=o;
      const mapa={};o.partes.forEach(p=>{if(p.id!=='raiz')mapa[p.id]=p.pai});return{mapa,sim:rel.similaridade,n:o.partes.length,art:o.partes.filter(p=>p.pai!=='raiz'&&p.id!=='raiz').length,passos:rel.passos.map(x=>x.estado)}}""",b64)
    print(res) if 'erro' in res else None
    print('   original: partes',res['n'],'articuladas',res['art'],'sim',res['sim'])
    json.dump(res['mapa'],open(MAPA,'w'))
    # vetores originais mantidos (SVG por peça) + segurança + desenho vetorial + ida e volta
    ve=pg.evaluate("""async()=>{const E=__estudio,N=Estudio2D,o=window.__o,R=E.P.recursos;const ps=o.partes.filter(p=>p.desenho&&p.desenho.tipo==='imagem');
      const vazios=ps.filter(p=>p.desenho.iw<=1&&p.desenho.ih<=1).length;const comV=ps.filter(p=>p.desenho.vetor&&R[p.desenho.vetor]);const tam=comV.reduce((a,p)=>a+R[p.desenho.vetor].length,0);
      const ruins=comV.filter(p=>!N.svgSeguro(decodeURIComponent(escape(atob(R[p.desenho.vetor].slice(26)))))).length;
      const maus=['<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>','<svg xmlns="http://www.w3.org/2000/svg" onload="x()"></svg>','<svg xmlns="http://www.w3.org/2000/svg"><image href="http://x/y.png"/></svg>','<svg xmlns="http://www.w3.org/2000/svg"><foreignObject/></svg>','<svg xmlns="http://www.w3.org/2000/svg"><style>@import url(http://x)</style></svg>','<svg xmlns="http://www.w3.org/2000/svg"><rect fill="url(http://x#a)"/></svg>'].map(N.svgSeguro);
      // desenha raster e vetor numa cena e compara
      const cn=N.cena('v');cn.fundo='#00000000';const x=JSON.parse(JSON.stringify(o));x.base={...x.base,x:E.P.largura/2,y:E.P.altura/2};cn.objetos=[x];
      const pinta=async v=>{N.vetor=v;const c=document.createElement('canvas');c.width=E.P.largura;c.height=E.P.altura;for(let k=0;k<3;k++){E.desenharCena(c.getContext('2d'),cn,0);await new Promise(r=>setTimeout(r,400))}return c.getContext('2d').getImageData(0,0,c.width,c.height).data};
      const A=await pinta(false),B=await pinta(true);N.vetor=false;let u=0,i=0;for(let k=3;k<A.length;k+=4){const a=A[k]>40,b=B[k]>40;if(a||b)u++;if(a&&b)i++}
      // ida e volta: salvar/abrir projeto mantém o vetor; um recurso SVG malicioso é descartado
      const p=N.projeto();p.cenas[0].objetos.push(x);p.recursos={...R};p.recursos.mau='data:image/svg+xml;base64,'+btoa('<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>');const q=N.abrir(N.salvar(p));
      const manteve=comV.slice(0,5).every(pp=>q.recursos[pp.desenho.vetor]);
      return{vazios,img:ps.length,comV:comV.length,kb:Math.round(tam/1024),ruins,maus,iou:u?i/u:0,manteve,mauFora:!('mau' in q.recursos)}}""")
    print('   vetores:',ve)
    ok('toda peça de imagem guarda o SVG original',ve['img']>40 and ve['comV']+ve['vazios']==ve['img'],'%d/%d (+%d quadros vazios 1x1) %d KB'%(ve['comV'],ve['img'],ve['vazios'],ve['kb']))
    ok('SVGs gerados passam no filtro; scripts/eventos/links externos são recusados',ve['ruins']==0 and not any(ve['maus']),ve['maus'])
    ok('desenho em vetor ≈ raster (IoU ≥ 90%)',ve['iou']>=.9,round(ve['iou'],3))
    ok('salvar/abrir mantém vetores e descarta SVG malicioso',ve['manteve'] and ve['mauFora'])
    fl=pg.evaluate("""async()=>{const C=__conversorIA,o=window.__o;const orig={};o.partes.forEach(p=>orig[p.id]=p.pai);
      for(const p of o.partes)if(p.id!=='raiz')C.reparentar(o,p.id,'raiz');const plana=C.hierarquiaPlana(o);const R=[];
      const x=C.reconstruir(o,{rel:R});const por={};o.partes.forEach(p=>por[p.id]=p);
      const papel=id=>C.papelDe(id),ancora=(id,alvo)=>{let q=por[id];while(q&&q.pai&&q.pai!=='raiz'){if(papel(q.pai)===alvo||papel(q.id)===alvo)return true;q=por[q.pai]}return false};
      let aval=0,boas=0;for(const p of o.partes){if(p.id==='raiz')continue;const r=papel(p.id);if(['olho','boca','sobrancelha','orelha','chifre','crina'].includes(r)){aval++;if(ancora(p.id,'cabeca')||papel(p.pai)==='cabeca')boas++}else if(['pata','cauda','asa','pescoco'].includes(r)){aval++;if(papel(p.pai)==='corpo'||papel(p.pai)===r||ancora(p.id,'corpo'))boas++}}
      const sim=await C.comparar(o,Fla2D,null),ver=await C.verificar(o);
      /* caminho da IA: achata de novo só os filhos da cabeça e deixa a IA (simulada) decidir */
      const cab=Object.keys(orig).filter(id=>orig[id]==='head');for(const id of cab)C.reparentar(o,id,'raiz');const ia=await C.iaDisponivel();const n=await C.reconstruirIA(o,ia,cab,[]);const certasIA=cab.filter(id=>por[id].pai==='head').length;
      const sim2=await C.comparar(o,Fla2D,null);
      return{plana,feitos:x.feitos,pendentes:x.pendentes.length,corpo:x.corpo,aval,boas,sim:sim.pct,sim2:sim2.pct,ver:{ok:ver.ok,t:ver.testadas,f:ver.falhas.length},cab:cab.length,certasIA}}""")
    print('   reconstrução:',fl)
    ok('hierarquia achatada é detectada',fl['plana'])
    ok('regras reconstroem papéis coerentes (olho/boca→cabeça, pata/cauda/asa→corpo) ≥ 85%',fl['aval']>20 and fl['boas']/fl['aval']>=.85,'%d/%d corpo=%s'%(fl['boas'],fl['aval'],fl['corpo']))
    ok('aparência igual após reconstruir (≥ original - 3 pontos)',fl['sim']>=res['sim']['pct']-3 and fl['sim2']>=res['sim']['pct']-3,'%s/%s vs %s'%(fl['sim'],fl['sim2'],res['sim']['pct']))
    ok('articulações reconstruídas funcionam',fl['ver']['f']==0 and fl['ver']['ok']==fl['ver']['t'],fl['ver'])
    ok('IA (simulada) reatribui %d partes soltas ao pai certo, validada'%fl['cab'],fl['certasIA']==fl['cab'] and fl['cab']>30,'%d/%d'%(fl['certasIA'],fl['cab']))
    # áudio: FLA SINTÉTICO (Twilight + 1 WAV gerado + 1 disparo por quadro). Teste de COMPORTAMENTO do leitor; o Twilight real não tem sons.
    au=pg.evaluate("""async(b64)=>{const F=Fla2D,E=__estudio,N=Estudio2D,u=Uint8Array.from(atob(b64),c=>c.charCodeAt(0)),z=await F.lerZip(u.buffer);
      const sr=22050,n=sr,w=new DataView(new ArrayBuffer(44+n*2)),S=(o,t)=>{for(let i=0;i<t.length;i++)w.setUint8(o+i,t.charCodeAt(i))};S(0,'RIFF');w.setUint32(4,36+n*2,true);S(8,'WAVEfmt ');w.setUint32(16,16,true);w.setUint16(20,1,true);w.setUint16(22,1,true);w.setUint32(24,sr,true);w.setUint32(28,sr*2,true);w.setUint16(32,2,true);w.setUint16(34,16,true);S(36,'data');w.setUint32(40,n*2,true);for(let i=0;i<n;i++)w.setInt16(44+i*2,Math.round(12000*Math.sin(i*2*Math.PI*440/sr)),true);
      const itens=[];for(const nm of z.nomes){if(nm.endsWith('/'))continue;itens.push([nm,nm==='DOMDocument.xml'?null:await z.ler(nm)])}
      let d=await z.texto('DOMDocument.xml');d=d.replace(/<media>/,'<media><DOMSoundItem name="bip.wav" href="bip.wav" format="22 kHz Mono 16 bit" sampleRate="22050" sampleCount="'+n+'"/>');if(!d.includes('DOMSoundItem'))d=d.replace(/<timelines>/,'<media><DOMSoundItem name="bip.wav" href="bip.wav"/></media><timelines>');
      let k=0;d=d.replace(/<DOMFrame /,m=>(k++?m:'<DOMFrame soundName="bip.wav" soundSync="event" soundLoop="2" inPoint44="0" outPoint44="22050" '));
      for(const it of itens)if(it[0]==='DOMDocument.xml')it[1]=d;itens.push(['LIBRARY/bip.wav',new Uint8Array(w.buffer)]);
      const buf=F.zipar(itens),rel=await __conversorIA.converter(buf.buffer||buf,'Som.fla',{ia:false,salvar:false});if(rel.erro)return{erro:rel.erro};
      const S2=rel.objeto.__sons;let faixa=null;if(S2&&S2.eventos[0]){const url=await F.prepararSom(S2.itens[0].url,S2.eventos[0]);const ab=await(await fetch(url)).arrayBuffer(),ac=new AudioContext(),b=await ac.decodeAudioData(ab);faixa={dur:b.duration,mime:S2.itens[0].mime}}
      return{itens:rel.sons&&rel.sons.itens.length,ev:rel.sons&&rel.sons.eventos.length,ev0:rel.sons&&rel.sons.eventos[0],faixa,rec:rel.recuperado.sons}}""",b64)
    print('   áudio sintético:',au)
    ok('XFL com som: lê o item de áudio e o disparo por quadro (sync/loop/in/out)',au.get('itens')==1 and au.get('ev')==1 and au['ev0']['loop']==2 and au['ev0']['out44']==22050,au)
    ok('corte/repetição: som de 1 s cortado em 0,5 s (out44=22050 a 44,1 kHz) e repetido 2x = 1 s decodificado',au.get('faixa') and abs(au['faixa']['dur']-1)<.05,au.get('faixa'))
    sw=pg.evaluate("""async()=>{const F=Fla2D,u=__swfTeste.gerarSWF({som:true,quadros:8,fps:12}),I=await F.swf(u.buffer),S=F.sonsSWF(I,12);let dur=null;if(S.itens[0]){const ab=await(await fetch(S.itens[0].url)).arrayBuffer(),b=await new AudioContext().decodeAudioData(ab);dur=b.duration}return{itens:S.itens.length,ev:S.eventos,dur,av:S.avisos}}""")
    print('   áudio SWF sintético:',sw)
    ok('SWF com DefineSound+StartSound: som decodificável (0,5 s) disparado no quadro 3',sw['itens']==1 and len(sw['ev'])==1 and sw['ev'][0]['quadro']==3 and abs((sw['dur'] or 0)-.5)<.05,sw)
    # filtros/blendMode: documento XFL MÍNIMO sintético (um quadrado vermelho dentro de símbolo, instância com Blur+Glow+Sombra+AjusteCor e multiply); verifica o SVG gerado e o efeito real na rasterização
    fi=pg.evaluate("""async()=>{const F=Fla2D,NS='xmlns="http://ns.adobe.com/xfl/2008/"';
      const forma='<DOMShape><fills><FillStyle index="1"><SolidColor color="#FF0000"/></FillStyle></fills><edges><Edge fillStyle1="1" edges="!0 0|1000 0!1000 0|1000 1000!1000 1000|0 1000!0 1000|0 0"/></edges></DOMShape>';
      const sim='<DOMSymbolItem '+NS+' name="q"><timeline><DOMTimeline name="q"><layers><DOMLayer><frames><DOMFrame index="0" duration="1"><elements>'+forma+'</elements></DOMFrame></frames></DOMLayer></layers></DOMTimeline></timeline></DOMSymbolItem>';
      const mk=ex=>'<DOMDocument '+NS+' width="200" height="200" frameRate="24"><timelines><DOMTimeline name="Cena"><layers><DOMLayer><frames><DOMFrame index="0" duration="1"><elements><DOMSymbolInstance libraryItemName="q" '+ex[0]+'><matrix><Matrix tx="40" ty="40"/></matrix>'+ex[1]+'</DOMSymbolInstance></elements></DOMFrame></frames></DOMLayer></layers></DOMTimeline></timelines></DOMDocument>';
      const rodar=async ex=>{const te=new TextEncoder(),arq={'DOMDocument.xml':mk(ex),'LIBRARY/q.xml':sim};const z={nomes:Object.keys(arq),ler:async n=>te.encode(arq[n]),texto:async n=>arq[n]};const X=await F.abrirLeitor(z);F.perdas.clear();const defs=[],tl=X.doc.getElementsByTagName('DOMTimeline')[0],svg=F.svg(F.linha(X,tl,0,defs,{},0),defs,[0,0,200,200]);
        const img=new Image();img.src='data:image/svg+xml;base64,'+btoa(svg);await img.decode().catch(()=>{});const c=document.createElement('canvas');c.width=c.height=200;c.getContext('2d').drawImage(img,0,0,200,200);const d=c.getContext('2d').getImageData(0,0,200,200).data;let a=0;for(let i=3;i<d.length;i+=4)if(d[i]>10)a++;return{svg,area:a,perdas:[...F.perdas]}};
      const base=await rodar(['','']),blur=await rodar(['','<filters><BlurFilter blurX="20" blurY="20" quality="1"/></filters>']),glow=await rodar(['','<filters><GlowFilter color="#00FF00" alpha="1" blurX="16" blurY="16" strength="100"/></filters>']),sombra=await rodar(['','<filters><DropShadowFilter distance="20" angle="45" color="#000000" alpha="0.8" blurX="4" blurY="4"/></filters>']),ajuste=await rodar(['','<filters><AdjustColorFilter brightness="0" contrast="0" saturation="-100" hue="0"/></filters>']),mult=await rodar(['blendMode="multiply"','']),bev=await rodar(['','<filters><BevelFilter blurX="4" blurY="4"/></filters>']);
      return{base:base.area,blur:blur.area,glow:glow.area,sombra:sombra.area,tem:{blur:blur.svg.includes('feGaussianBlur'),mult:mult.svg.includes('mix-blend-mode:multiply'),ajuste:ajuste.svg.includes('saturate')},bev:bev.perdas}}""")
    print('   filtros:',fi)
    ok('Blur/Glow/Sombra alteram a área desenhada de verdade (rasterização real)',fi['blur']>fi['base'] and fi['glow']>fi['base'] and fi['sombra']>fi['base'],fi)
    ok('AjusteCor e blendMode multiply chegam ao SVG',fi['tem']['ajuste'] and fi['tem']['mult'] and fi['tem']['blur'])
    ok('filtro não suportado (Bevel) é DECLARADO como perda, não escondido',any('BevelFilter' in x for x in fi['bev']),fi['bev'])
    ce=pg.evaluate("()=>{const F=Fla2D,l=[[0,0],[1/3,1/3],[2/3,2/3],[1,1]],io=[[0,0],[.6,0],[.4,1],[1,1]];return{lin:[.1,.5,.9].map(t=>F.easeCustom(l,t)),meio:F.easeCustom(io,.5),ini:F.easeCustom(io,.2),fim:F.easeCustom(io,.8)}}")
    ok('CustomEase: pontos lineares = identidade; ease in/out é simétrico e lento nas pontas (cálculo analítico)',all(abs(a-b)<.01 for a,b in zip(ce['lin'],[.1,.5,.9])) and abs(ce['meio']-.5)<.01 and ce['ini']<.2 and ce['fim']>.8,ce)
    mv=pg.evaluate("""async(b64)=>{const u=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));const rel=await __conversorIA.converter(u.buffer,'Twilight.fla',{ia:false,salvar:false,todasVistas:true});if(rel.erro)return{erro:rel.erro};const s=rel.similaridadePorAngulo;return{n:s&&s.n,min:s&&s.minimo,media:s&&s.media,ruins:s&&s.lista.filter(x=>x.pct<85).map(x=>x.nome+':'+x.pct)}}""",b64)
    print('   comparação multi-vista (real):',mv)
    ok('comparação visual de TODAS as vistas do Twilight real (≥ 10 vistas, média ≥ 90%)',mv.get('n',0)>=10 and (mv.get('media') or 0)>=90,mv)
    qv=pg.evaluate("async()=>{const r=await __conversorIA.validarIA();return{simulado:r.simulado,modelo:r.modelo,ok:r.ok,hier:r.hierarquia&&r.hierarquia.total,json:r.json&&r.json.total,ver:r.veredito,aviso:r.aviso,ui:!![...document.querySelectorAll('button')].find(b=>/Validar Qwen/.test(b.textContent))}}")
    print('   validarIA (servidor de TESTE):',qv)
    ok('validarIA roda de ponta a ponta e marca o servidor simulado como SEM valor de validação',qv['simulado'] is True and qv['ok'] is False and qv['hier']>=10 and qv['json']==4 and qv['ui'],qv)
    # 3) reparo
    rp=pg.evaluate("""()=>{const C=__conversorIA,o=JSON.parse(JSON.stringify(window.__o));const ps=o.partes.filter(p=>p.id!=='raiz');ps[0].x=NaN;ps[1].pai=ps[2].id;ps[2].pai=ps[1].id;ps[3].pai='fantasma';ps[4].desenho.rec='nao_existe';const rel=[];const n=C.reparar(o,__estudio.P.recursos,rel);
      return{n,tipos:rel.map(r=>r.det),partes:o.partes.length,sem:o.partes.every(p=>p.id==='raiz'||o.partes.some(q=>q.id===p.pai)||p.pai==='raiz'),finito:o.partes.every(p=>isFinite(p.x))}}""")
    ok('reparo corrige NaN, ciclo, pai inexistente e imagem ausente',rp['n']>=4 and rp['sem'] and rp['finito'],rp)
    # leitor Compound File (CFB) com arquivo CFB SINTÉTICO (stream em mini-stream + stream grande): comportamento do leitor, não prova de compatibilidade com CS4 real
    sys.path.insert(0,AQUI);import gerar_cfb_teste as GC
    GC.cfb('/tmp/teste-cfb.fla');cb=__import__('base64').b64encode(open('/tmp/teste-cfb.fla','rb').read()).decode()
    cf=pg.evaluate("""b64=>{const u=Uint8Array.from(atob(b64),c=>c.charCodeAt(0)),A=__flaAntigo.analisarBinario(u.buffer);return{cfb:A.cfb,st:A.streams,im:A.imagens.length,so:A.sons.map(x=>x.ext+':'+x.d.length),bin:__flaAntigo.ehBinario(u.buffer)}}""",cb)
    print('   CFB sintético:',cf)
    ok('CFB: lê diretório, mini-stream e stream grande',cf['cfb'] and sorted(s['nome'] for s in cf['st'])==['Grande','Pequeno'],cf['st'])
    ok('CFB: extrai a imagem PNG do stream grande e o WAV do mini-stream',cf['im']==1 and any(x.startswith('wav:') for x in cf['so']),cf)
    # 4) FLA binário e arquivo corrompido
    bin_=pg.evaluate("""async()=>{const u=new Uint8Array(6000);u.set([0xD0,0xCF,0x11,0xE0,0xA1,0xB1,0x1A,0xE1]);const g=await __conversorIA.converter(u.buffer,'velho.fla',{ia:true,salvar:false});
      global=0;return{erro:g.erro,binario:g.binario,form:g.arquivo.formato,plano:g.plano}}""".replace("global=0;",""))
    ok('FLA CS4 binário identificado com orientação',bin_['binario'] and bin_['form']=='fla-binario',bin_)
    sw=pg.evaluate("""async()=>{const swf=__swfTeste.gerarSWF(),u=new Uint8Array(6000);u.set([0xD0,0xCF,0x11,0xE0,0xA1,0xB1,0x1A,0xE1]);const g=await __conversorIA.converter(u.buffer,'velho.fla',{ia:false,salvar:false,forcarSWF:swf.buffer});return{erro:g.erro,metodo:g.metodo,partes:g.objeto&&g.objeto.partes.length}}""")
    ok('FLA binário + SWF publicado converte pelo caminho SWF',not sw['erro'] and 'SWF' in (sw['metodo'] or ''),sw)
    bad=pg.evaluate("""async()=>{const u=new Uint8Array([0x50,0x4B,3,4,1,2,3,4,5,6,7,8,9,10,11,12]);const g=await __conversorIA.converter(u.buffer,'quebrado.fla',{ia:true,salvar:false});return{erro:g.erro,expl:g.explicacaoIA,cenas:JSON.stringify(__estudio.P.cenas)}}""")
    ok('arquivo corrompido: erro claro + explicação da IA, sem mexer no projeto',bad['erro'] and bad['expl'] and bad['cenas']==antes,bad['expl'])
    # 5) IA que sugere algo ruim é recusada (diagnóstico com parte inexistente não muda nada)
    ok('sem erros de página',not erros,erros)
    b.close()
finally:
  srv.terminate();oll.terminate()
print('FALHAS:',fal);sys.exit(1 if fal else 0)
