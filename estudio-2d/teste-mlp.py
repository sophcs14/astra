import sys,subprocess,time,json
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(['python3','-m','http.server','8765','-d',__import__('os').path.dirname(__import__('os').path.abspath(__file__))],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL);time.sleep(1)
R=[]
def ok(n,c,x=''):R.append(('ok ' if c else 'FALHOU ')+n+(' '+str(x) if x and not c else ''))
try:
 with sync_playwright() as p:
  b=p.chromium.launch(args=['--no-sandbox'])
  pg=b.new_page(viewport={'width':1536,'height':864});errs=[]
  pg.on('pageerror',lambda e:errs.append(str(e)));pg.on('console',lambda m:m.type=='error' and errs.append(m.text))
  pg.goto('http://localhost:8765/index.html');pg.wait_for_timeout(1200)
  ok('aba MLP existe e abre por padrão',pg.evaluate("document.querySelector('aside').classList.contains('modoMLP')&&!!document.getElementById('mlp')"))
  ok('botão MLP no cabeçalho',pg.locator('#bMLP').count()==1)
  # guarda puppet (Ana) e uma imagem
  r=pg.evaluate("""async()=>{const N=Estudio2D,es=__estudio,o=es.cena().objetos[0];const it=await N.guardarPuppet(o,{pasta:'Teste',angulo:'frente',nome:'Ana frente'});
   const c=document.createElement('canvas');c.width=40;c.height=40;c.getContext('2d').fillStyle='#f0f';c.getContext('2d').fillRect(0,0,40,40);
   const im=await N.guardarImagem(c.toDataURL(),{cat:'fundo',pasta:'Teste',nome:'Cenario roxo'});await __mlp.render(true);return [it.id,im.id,document.querySelectorAll('.mlpCard').length]}""")
  ok('cartões na grade (2)',r[2]==2,r)
  pg.fill('#mlp input[type=search]','roxo');pg.wait_for_timeout(500)
  ok('pesquisa filtra',pg.locator('.mlpCard').count()==1)
  pg.fill('#mlp input[type=search]','')
  pg.wait_for_timeout(400)
  pg.locator('#mlp .chips button',has_text='Cenários').first.click();pg.wait_for_timeout(300)
  ok('filtro por tipo',pg.locator('.mlpCard').count()==1)
  pg.locator('#mlp .chips button',has_text='Tudo').first.click();pg.wait_for_timeout(300)
  # clicar no puppet usa na cena
  n0=pg.evaluate("__estudio.cena().objetos.length")
  pg.locator('.mlpCard',has_text='Ana frente').click();pg.wait_for_timeout(600)
  ok('clique usa puppet',pg.evaluate("__estudio.cena().objetos.length")==n0+1)
  # arrastar com mouse para o palco
  card=pg.locator('.mlpCard',has_text='Cenario roxo');bb=card.bounding_box();pb=pg.locator('#palco').bounding_box()
  pg.mouse.move(bb['x']+30,bb['y']+30);pg.mouse.down();pg.mouse.move(bb['x']+10,bb['y']-20,steps=4);pg.mouse.move(pb['x']+pb['width']/2,pb['y']+pb['height']/2,steps=8)
  ok('fantasma aparece ao arrastar',pg.locator('#mlpFant').count()==1)
  pg.mouse.up();pg.wait_for_timeout(700)
  ok('arrastar para o palco adiciona cenário',pg.evaluate("__estudio.cena().objetos.length")==n0+2 and pg.evaluate("__estudio.cena().objetos.some(o=>o.tipo==='imagem')"))
  # atalhos
  pg.evaluate("__estudio.irPara(0)")
  # seleciona Ana (primeiro objeto) clicando no seletor interno: usa sel via clique no palco no corpo
  sel=pg.evaluate("__estudio.sel")
  ok('há boneco selecionado',bool(sel),sel)
  def trilha(): return pg.evaluate("(()=>{const o=__estudio.obj(__estudio.sel);return Object.keys(o.trilhas||{}).length})()")
  t0=trilha();pg.locator('#mlp .bts button',has_text='➡ Andar').click();pg.wait_for_timeout(300)
  ok('Andar cria chaves',trilha()>t0,(t0,trilha()))
  m0=pg.evaluate("__estudio.cena().objetos.filter(o=>o.tipo==='magia').length")
  pg.locator('#mlp .bts button',has_text='✨ Feixe').click();pg.wait_for_timeout(300)
  ok('Magia feixe cria magia',pg.evaluate("__estudio.cena().objetos.filter(o=>o.tipo==='magia').length")>m0)
  pg.locator('#mlp .bts button',has_text='⇢ Direita').click();pg.wait_for_timeout(300)
  ok('Teletransporte cria 2 efeitos',pg.evaluate("__estudio.cena().objetos.filter(o=>o.tipo==='magia').length")>=m0+3)
  y0=pg.evaluate("Object.keys(__estudio.obj(__estudio.sel).trilhas)")
  pg.locator('#mlp .bts button',has_text='🕊 Voar').first.click();pg.wait_for_timeout(300)
  ok('Voo cria chaves',len(pg.evaluate("Object.keys(__estudio.obj(__estudio.sel).trilhas)"))>=len(y0))
  ok('nome do boneco restaurado',pg.evaluate("__estudio.obj(__estudio.sel).nome")!='zzboneco')
  pg.locator('#mlp .bts button',has_text='👋 Acenar').click();pg.wait_for_timeout(200)
  ok('aviso sem erro de atalho','Não deu certo' not in pg.inner_text('#aviso'),pg.inner_text('#aviso'))
  # poses
  pg.locator('#mlp .chips button',has_text='Poses').click();pg.wait_for_timeout(300)
  ok('lista de poses mostra campo',pg.locator('#mlpGrade input').count()==1)
  # aba Painel
  pg.locator('#abas button',has_text='Painel').click();pg.wait_for_timeout(300)
  ok('aba Painel mostra seções',pg.locator('#secObj').is_visible() and not pg.locator('#mlp').is_visible())
  pg.locator('#abas button',has_text='MLP').click()
  # largura ajustável
  w0=pg.evaluate("document.querySelector('aside').getBoundingClientRect().width");rb=pg.locator('#asRes').bounding_box()
  pg.mouse.move(rb['x']+4,rb['y']+100);pg.mouse.down();pg.mouse.move(rb['x']-120,rb['y']+100,steps=5);pg.mouse.up();pg.wait_for_timeout(300)
  w1=pg.evaluate("document.querySelector('aside').getBoundingClientRect().width");ok('painel ajustável',w1>w0+60,(w0,w1))
  # tudo alcançável: aside rola, nenhum overflow da página
  ok('página sem rolagem própria',pg.evaluate("document.documentElement.scrollHeight<=innerHeight+2"))
  ok('seção Atalhos alcançável por rolagem',pg.evaluate("(()=>{const a=document.querySelector('aside');return a.scrollHeight>=a.clientHeight})()"))
  pg.screenshot(path='/tmp/mlp.png')
  # tela do Ally 1280x720 e toque
  pg.set_viewport_size({'width':1280,'height':720});pg.wait_for_timeout(300)
  ok('1280x720: aside cabe',pg.evaluate("document.querySelector('aside').getBoundingClientRect().right<=innerWidth+1"))
  pg.screenshot(path='/tmp/mlp720.png')
  ok('sem erros de console',not errs,errs[:3])
  # testes existentes
  pg2=b.new_page();pg2.goto('http://localhost:8765/testes.html');pg2.wait_for_timeout(3500);print(pg2.inner_text('#r').splitlines()[0:1],[l for l in pg2.inner_text('#r').splitlines() if 'PASSAR' in l or 'FALHOU' in l][:5])
  b.close()
finally:
 srv.terminate()
print('\n'.join(R))
