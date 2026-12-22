"""Teste Mac/iPad/celular: servidor Node (mac-web/servir.js), proxy do Ollama, FFDec (jar falso), layout de celular, PWA. Uso: python teste-mobile.py"""
import os,sys,subprocess,time,json,urllib.request,tempfile
from playwright.sync_api import sync_playwright
D=os.path.dirname(os.path.abspath(__file__));SV=os.path.join(D,'..','mac-web','servir.js')
R=[]
def ok(n,c,x=''):R.append(('ok ' if c else 'FALHOU ')+n+(' '+str(x)[:300] if x and not c else ''))
dados=tempfile.mkdtemp(prefix='astra-t-')
os.makedirs(dados+'/ferramentas/ffdec_0.0.0')
# jar falso do FFDec (só para provar o encanamento: argumentos, pasta temporária, empacotamento, limpeza)
fk=tempfile.mkdtemp();open(fk+'/Main.java','w').write('import java.io.*;import java.util.zip.*;public class Main{public static void main(String[] a)throws Exception{String o=null,f="fla";for(int i=0;i<a.length;i++)if(a[i].equals("-export")){f=a[i+1];o=a[i+2];}new File(o).mkdirs();try(ZipOutputStream z=new ZipOutputStream(new FileOutputStream(o+"/e."+f))){z.putNextEntry(new ZipEntry("DOMDocument.xml"));z.write("<DOMDocument/>".getBytes());z.closeEntry();}}}')
open(fk+'/m.txt','w').write('Main-Class: Main\n')
subprocess.run(['javac','Main.java'],cwd=fk,capture_output=True);subprocess.run(['jar','cfm',dados+'/ferramentas/ffdec_0.0.0/ffdec.jar','m.txt','Main.class'],cwd=fk,capture_output=True)
OLL="""const M=[['braços e fica feliz','bracosCima','feliz'],['pensa','pensar',null],['abaixa a cabeça','abaixarCabeca','triste'],['chute','chutar','brava'],['soca','socar','brava'],['olha para cima','olharCima','surpresa'],['empina','empinar',null],['abre os braços','bracosAbertos',null],['descanso','repouso','neutra'],['agacha','agachar','feliz']];
require('http').createServer((q,s)=>{let b='';q.on('data',c=>b+=c);q.on('end',()=>{s.setHeader('Content-Type','application/json');if(q.url==='/api/version')return s.end('{"version":"0.0-fake"}');if(q.url==='/api/tags')return s.end(JSON.stringify({models:[{name:'qwen2.5:3b'}]}));
if(q.url==='/api/generate'){const p=(JSON.parse(b).prompt||'').split('Pedido: ')[1]||'';const m=M.find(x=>p.includes(x[0]))||['','repouso',null];return s.end(JSON.stringify({response:JSON.stringify([{pose:m[1],expressao:m[2],dur:2}])}))}s.statusCode=404;s.end('{}')})}).listen(11434,'127.0.0.1')"""
oll=subprocess.Popen(['node','-e',OLL])
srv=subprocess.Popen(['node',SV,'--dados',dados,'--porta','8738'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL);time.sleep(1.5)
def get(p):return urllib.request.urlopen('http://127.0.0.1:8738'+p).read()
try:
  st=json.loads(get('/api/status'));ok('servidor Node responde e vê o FFDec (jar falso)',st['astra']=='estudio-2d' and st['ffdec'] and not st['lan'],st)
  def code(p,m='GET',d=None,h={}):
    try:return urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8738'+p,data=d,method=m,headers=h)).status
    except urllib.error.HTTPError as e:return e.code
  os.makedirs(dados+'/puppets-baixados/twilight-teste');open(dados+'/puppets-baixados/twilight-teste/t.fla','wb').write(b'PK\x03\x04x')
  ls=json.loads(get('/puppets-baixados/lista.json'));ok('lista de puppets baixados (só leitura, dentro da pasta de dados)',ls['pastas'][0]['pasta']=='twilight-teste' and get('/puppets-baixados/twilight-teste/t.fla')[:2]==b'PK' and code('/puppets-baixados/..%2f..%2fetc/passwd')!=200,ls)
  ok('não serve arquivos de teste/scripts nem sai da pasta',code('/teste-fla.py')==404 and code('/PROJETO.md')==404 and code('/%2e%2e/servir.js')!=200)
  ok('proxy Ollama só libera caminhos de IA',code('/ollama/api/tags')==200 and code('/ollama/api/delete','POST',b'{}')==404)
  ok('POST de outra origem é recusado',code('/api/ffdec/converter','POST',b'FWS\x09xx',{'Origin':'http://evil.example'})==403)
  ok('conversor recusa o que não é SWF',code('/api/ffdec/converter','POST',b'MZ-not-swf')==400)
  z=urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8738/api/ffdec/converter?formato=fla&versao=cs6',data=b'FWS\x09'+b'\0'*20,method='POST')).read()
  ok('conversor devolve um pacote FLA e limpa a pasta temporária',z[:2]==b'PK' and not os.listdir(dados+'/tmp'),os.listdir(dados+'/tmp') if os.path.exists(dados+'/tmp') else '')
  with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,device_scale_factor=2);pg=ctx.new_page();errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)));pg.on('response',lambda r:r.status>=400 and 'favicon' not in r.url and errs.append(str(r.status)+' '+r.url))
    pg.goto('http://127.0.0.1:8738/index.html');pg.wait_for_timeout(2000)
    ok('celular: sem rolagem lateral',pg.evaluate("document.documentElement.scrollWidth<=innerWidth+1"),pg.evaluate("[document.documentElement.scrollWidth,innerWidth]"))
    ok('celular: ferramentas em faixa, palco com altura útil e painel abaixo do palco',pg.evaluate("(()=>{const m=document.getElementById('palcoBox').getBoundingClientRect(),a=document.querySelector('aside').getBoundingClientRect(),f=document.getElementById('ferr').getBoundingClientRect();return f.width>300&&f.height<80&&m.height>150&&a.top>=m.bottom-2})()"))
    pg.screenshot(path='/tmp/mobile.png')
    ok('PWA: manifesto válido e service worker registrado',pg.evaluate("""async()=>{const m=await fetch('manifest.webmanifest').then(r=>r.json());const r=await navigator.serviceWorker.getRegistration();return m.display==='standalone'&&m.icons.length>0&&!!r}"""))
    ok('Ollama pelo proxy: base /ollama, modelos e poses validadas',pg.evaluate("""async()=>{const N=window.Estudio2D,base=N.ollamaBase();const t=await fetch(base+'/api/tags').then(r=>r.json());const r=await fetch(base+'/api/generate',{method:'POST',body:JSON.stringify({model:t.models[0].name,prompt:'x',stream:false,format:'json'})}).then(r=>r.json());const v=N.validarPassos(JSON.parse(r.response));return base==='/ollama'&&t.models.length==1&&v.length>=1}"""))
    ok('SWF → FFDec: sem arquivo válido, falha com aviso e sem travar',pg.evaluate("""async()=>{const f=window.__estudioFFDec;const u=new Uint8Array([70,87,83,9,8,0,0,0]);return (await f('x',u.buffer,Error('teste')))===false}"""))
    pg.goto('http://127.0.0.1:8738/validar-ollama.html');pg.wait_for_timeout(600);pg.click('#bTestar');pg.wait_for_timeout(800)
    ok('validador Ollama acha o modelo pelo proxy',pg.evaluate("document.getElementById('mod').value")=='qwen2.5:3b',pg.inner_text('#st'))
    pg.click('#bRodar');pg.wait_for_selector('#res h2',timeout=20000);rt=pg.inner_text('#res')
    ok('validador Ollama roda 10 frases e aprova um modelo que acerta',('APROVADO' in rt) and '10/10' in rt and pg.evaluate("document.querySelectorAll('#res tr').length")==11,rt[:200])
    with pg.expect_download() as d:pg.click('#bBaixar')
    rel=json.load(open(d.value.path()));ok('relatório baixável tem modelo, critério e 10 linhas',rel['modelo']=='qwen2.5:3b' and len(rel['linhas'])==10 and rel['aprovado'])
    ok('sem erros no console (celular)',not errs,errs[:3])
    b.close()
  # desktop: layout normal continua com painel lateral e sem botão
  with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);pg=b.new_page(viewport={'width':1280,'height':720});errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)));pg.goto('http://127.0.0.1:8738/index.html');pg.wait_for_timeout(1500)
    ok('desktop/iPad grande: painel lateral visível',pg.evaluate("document.querySelector('aside').getBoundingClientRect().left<innerWidth-100"))
    ok('sem erros no console (desktop)',not errs,errs[:3]);b.close()
  print('\n'.join(R))
finally:
  srv.terminate();oll.terminate()
