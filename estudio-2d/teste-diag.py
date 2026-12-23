# Testa o Diagnóstico dentro do app, com servidor Node real, Ollama simulado, FFDec simulado (jar falso) e ffmpeg real.
import subprocess,tempfile,os,time,json,sys,zipfile,urllib.request
from playwright.sync_api import sync_playwright
AQUI=os.path.dirname(os.path.abspath(__file__));SV=os.path.join(AQUI,'..','mac-web','servir.js');ok_n=0;fal=0
def ok(n,c,x=''):
    global ok_n,fal
    if c: ok_n+=1;print('ok   ',n,str(x)[:150])
    else: fal+=1;print('FALHOU',n,str(x)[:300])
dados=tempfile.mkdtemp();os.makedirs(dados+'/ferramentas/ffdec_0.0.0');os.makedirs(dados+'/amostras')
XML='<DOMDocument xmlns="http://ns.adobe.com/xfl/2008/" width="200" height="120" frameRate="12"><timelines><DOMTimeline name="Cena 1"><layers><DOMLayer name="L"><frames><DOMFrame index="0" duration="12"><elements><DOMShape><fills><FillStyle index="1"><SolidColor color="#FF0000"/></FillStyle></fills><edges><Edge fillStyle1="1" edges="!0 0|1200 0|1200 800|0 800|0 0"/></edges></DOMShape></elements></DOMFrame></frames></DOMLayer></layers></DOMTimeline></timelines></DOMDocument>'
with zipfile.ZipFile(dados+'/amostras/boneco-novo.fla','w') as z:z.writestr('DOMDocument.xml',XML)
open(dados+'/ferramentas/ffdec_0.0.0/fake.fla','wb').write(open(dados+'/amostras/boneco-novo.fla','rb').read())
open(dados+'/amostras/antigo-cs4.fla','wb').write(bytes([0xD0,0xCF,0x11,0xE0,0xA1,0xB1,0x1A,0xE1])+b'\0'*5000)
fk=tempfile.mkdtemp();open(fk+'/Main.java','w').write('import java.io.*;import java.nio.file.*;public class Main{public static void main(String[] a)throws Exception{String o=null,f="fla";for(int i=0;i<a.length;i++)if(a[i].equals("-export")){f=a[i+1];o=a[i+2];}new File(o).mkdirs();String j=Main.class.getProtectionDomain().getCodeSource().getLocation().getPath();Files.copy(Paths.get(new File(j).getParent(),"fake.fla"),Paths.get(o,"e."+f));}}')
open(fk+'/m.txt','w').write('Main-Class: Main\n');subprocess.run(['javac','Main.java'],cwd=fk,capture_output=True);subprocess.run(['jar','cfm',dados+'/ferramentas/ffdec_0.0.0/ffdec.jar','m.txt','Main.class'],cwd=fk,capture_output=True)
subprocess.run(['node','-e',"global.window={};require('%s/swf-teste.js');require('fs').writeFileSync('%s/amostras/anim.swf',window.__swfTeste.gerarSWF())"%(AQUI,dados)])
OLL="""const M=[['braços','bracosCima','feliz'],['pensa','pensar',null],['abaixa a cabeça','abaixarCabeca','triste']];
require('http').createServer((q,s)=>{let b='';q.on('data',c=>b+=c);q.on('end',()=>{s.setHeader('Content-Type','application/json');if(q.url==='/api/version')return s.end('{"version":"0.0-fake"}');if(q.url==='/api/tags')return s.end(JSON.stringify({models:[{name:'qwen2.5:3b'}]}));
if(q.url==='/api/generate'){const p=(JSON.parse(b).prompt||'').split('Pedido: ')[1]||'';const m=M.find(x=>p.includes(x[0]))||['','repouso',null];return s.end(JSON.stringify({response:JSON.stringify([{pose:m[1],expressao:m[2],dur:2}])}))}s.statusCode=404;s.end('{}')})}).listen(11999,'127.0.0.1')"""
oll=subprocess.Popen(['node','-e',OLL]);env=dict(os.environ,ASTRA_OLLAMA='http://127.0.0.1:11999')
srv=subprocess.Popen(['node',SV,'--dados',dados,'--porta','8772'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,env=env);time.sleep(1.5)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);pg=b.new_page();erros=[]
    pg.on('pageerror',lambda e:erros.append(str(e)))
    pg.add_init_script("try{localStorage.setItem('astra.ollama','/ollama')}catch(e){}")
    pg.goto('http://127.0.0.1:8772/');pg.wait_for_timeout(1200)
    antes=pg.evaluate("JSON.stringify(__estudio.P.cenas.map(c=>c.id))")
    ok('botão Diagnóstico existe',pg.evaluate("!!document.getElementById('bDiag')"))
    pg.click('#bDiag');
    for _ in range(240):
        if pg.evaluate("!!__diagnostico.relatorio"):break
        pg.wait_for_timeout(500)
    r={x['id']:x for x in pg.evaluate("__diagnostico.relatorio.resultados")}
    for k,v in r.items():print('   ',k,v['st'],v['det'][:140])
    ok('servidor responde',r['srv']['st']=='ok',r['srv']['det'])
    ok('Java e FFDec (simulado) detectados',r['java']['st']=='ok' and r['ffdec']['st']=='ok')
    ok('FFDec converte SWF de teste e o app lê o FLA',r['ffdecSWF']['st']=='ok',r['ffdecSWF']['det'])
    ok('MP4 H.264 acelerado',r['mp4']['st']=='ok',r['mp4']['det'])
    ok('AAC garantido (nativo ou via ffmpeg)',r['aac']['st']=='ok',r['aac']['det'])
    ok('detector de FLA antigo',r['antigo']['st']=='ok')
    ok('Ollama: animação editável criada e salva/aberta sem perda',r['ollama']['st']=='ok' and 'editável' in r['ollama']['det'],r['ollama']['det'])
    ok('amostras reais analisadas (swf, fla novo, fla CS4)',r['amostras']['st'] in('ok','aviso') and len(r['amostras'].get('lista',[]))==3,r['amostras'].get('lista'))
    li=' '.join(r['amostras'].get('lista',[]))
    ok('CS4 binário reconhecido com orientação',('antigo-cs4.fla: FLA binário' in li),li)
    ok('projeto do usuário intacto (nenhuma cena criada/alterada)',pg.evaluate("JSON.stringify(__estudio.P.cenas.map(c=>c.id))")==antes and 'diag' not in pg.evaluate("JSON.stringify(__estudio.P.recursos).slice(0,2000)"))
    # botão "Criar essa animação" só altera o projeto ao clicar
    pg.evaluate("[...document.querySelectorAll('#diagnostico button')].find(b=>/Criar essa animação/.test(b.textContent)).click()")
    ok('clique cria cena editável no projeto',pg.evaluate("__estudio.P.cenas.length")==len(json.loads(antes))+1)
    # relatório salvo no servidor
    pg.evaluate("fetch('/api/relatorio',{method:'POST',body:JSON.stringify(__diagnostico.relatorio)})");pg.wait_for_timeout(500)
    ok('relatório gravado na pasta de dados',len(os.listdir(dados+'/relatorios'))==1 if os.path.isdir(dados+'/relatorios') else False)
    # instalação: sem confirmação é recusada; em Linux sem --permitir-instalar é negada
    try:urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8772/api/instalar?alvo=ffdec',method='POST',data=b''));c=200
    except urllib.error.HTTPError as e:c=e.code
    ok('instalação pelo app é negada fora do Windows sem autorização',c==403,c)
    # importar FLA binário antigo abre o diálogo (não quebra)
    pg.evaluate("__estudioFLA('velho.fla',new Uint8Array([0xD0,0xCF,0x11,0xE0,0xA1,0xB1,0x1A,0xE1,0,0,0,0]).buffer,{todas:true})");pg.wait_for_timeout(400)
    ok('FLA CS4 mostra diálogo com alternativas',pg.evaluate("!!document.getElementById('flaAntigo')&&/JSFL/.test(document.getElementById('flaAntigo').textContent)"))
    ok('sem erros de página',not erros,erros)
    b.close()
finally:
  srv.terminate();oll.terminate()
print('FALHAS:',fal);sys.exit(1 if fal else 0)
