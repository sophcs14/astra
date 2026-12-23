"""Episódio completo com puppet REAL de MLP: importa o .fla, anima por texto (poses), faz fala com áudio + sincronia labial, exporta o vídeo
e confere o arquivo com ffprobe/ffmpeg. Uso: TWILIGHT_FLA=/caminho/Twilight.fla python3 teste-episodio-mlp.py   (sem o arquivo, o teste é pulado)"""
import os,sys,base64,subprocess,json,time,glob
from playwright.sync_api import sync_playwright
D=os.path.dirname(os.path.abspath(__file__))
FLA=os.environ.get('TWILIGHT_FLA') or next(iter(glob.glob('/mnt/user-data/uploads/*TwilightSparkle*.fla')+['/tmp/tw/t.fla']),None)
if not FLA or not os.path.exists(FLA):print('PULADO: sem o .fla da Twilight (defina TWILIGHT_FLA)');sys.exit(0)
R=[]
def ok(n,c,x=''):R.append(('ok ' if c else 'FALHOU ')+n+(' '+str(x)[:400] if x and not c else ''))
b64=base64.b64encode(open(FLA,'rb').read()).decode()
srv=subprocess.Popen(['python3','-m','http.server','8766'],cwd=D,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL);time.sleep(1)
JS="""async b64=>{const bin=atob(b64),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);window.prompt=(m,d)=>d;window.confirm=()=>false;
 const N=window.Estudio2D,E=window.__estudio,out={};E.P.largura=640;E.P.altura=360;
 let t0=performance.now();const L=await Fla2D.leitorZip(u.buffer.slice(0));const o=await __estudioFLA('Twilight',u.buffer.slice(0),{leitor:L,todas:false});out.msImport=Math.round(performance.now()-t0);out.partes=o.partes.length;out.mp4=MediaRecorder.isTypeSupported('video/mp4;codecs=avc1');out.aac=MediaRecorder.isTypeSupported('video/mp4;codecs=avc1,mp4a.40.2');
 const cn=E.cena();cn.duracao=96;const fps=24;
 /* áudio de fala sintético: 4 s, sílabas de ~0,2 s com pausas */
 const sr=22050,n=sr*4,pcm=new Int16Array(n);for(let i=0;i<n;i++){const t=i/sr,sil=Math.max(0,Math.sin(2*Math.PI*2.5*t)),pausa=(t>1.6&&t<2.0)?0:1;pcm[i]=Math.round(9000*sil*pausa*Math.sin(2*Math.PI*(180+40*Math.sin(t*3))*t))}
 const h=new DataView(new ArrayBuffer(44));const w=(p,s)=>[...s].forEach((c,i)=>h.setUint8(p+i,c.charCodeAt(0)));w(0,'RIFF');h.setUint32(4,36+n*2,true);w(8,'WAVEfmt ');h.setUint32(16,16,true);h.setUint16(20,1,true);h.setUint16(22,1,true);h.setUint32(24,sr,true);h.setUint32(28,sr*2,true);h.setUint16(32,2,true);h.setUint16(34,16,true);w(36,'data');h.setUint32(40,n*2,true);
 const blob=new Blob([h.buffer,pcm.buffer],{type:'audio/wav'}),url=await new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(blob)}),rid='aud_'+N.uid();E.P.recursos[rid]=url;
 N.novaFaixa(cn,'Fala',rid,0);const vol=await E.analisarAudio(rid);out.volumes=vol.length;out.chavesBoca=N.chavesBoca(o,vol,0);
 const passos=N.entenderPoses('levanta os braços e fica feliz, depois pensa, depois abaixa a cabeça triste');out.passos=passos.length;out.chavesPose=N.aplicarPoses(o,passos,0,fps);
 o.base.x=320;o.base.y=330;N.chave(o,'x',0,200,'linear');N.chave(o,'x',90,440,'quad');
 E.sel=o.id;E.irPara&&E.irPara(0);E.desenhar();out.trilhas=Object.keys(o.trilhas).length;out.chavesTotal=Object.values(o.trilhas).reduce((s,a)=>s+a.length,0);
 /* desempenho: 60 quadros desenhados */
 const m=[];for(let f=0;f<96;f+=2){E.irPara&&E.irPara(f);const a=performance.now();E.desenhar();m.push(performance.now()-a)}m.sort((a,b)=>a-b);out.msQuadroMed=Math.round(m[m.length>>1]);out.msQuadroP95=Math.round(m[Math.floor(m.length*.95)]);return out}"""
try:
  with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--autoplay-policy=no-user-gesture-required']);ctx=b.new_context(accept_downloads=True,viewport={'width':1280,'height':720});pg=ctx.new_page();errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)));pg.on('console',lambda m:m.type=='error' and 'Failed to load resource' not in m.text and errs.append(m.text))
    pg.goto('http://127.0.0.1:8766/index.html');pg.wait_for_timeout(1500)
    r=pg.evaluate(JS,b64);print(json.dumps(r))
    ok('Twilight real importada (vista principal) em tempo útil',r['partes']>=100 and r['msImport']<30000,r)
    ok('poses por texto e fala geraram chaves',r['passos']>=3 and r['chavesBoca']>=8 and r['chavesTotal']>=40,r)
    ok('desenho do quadro com a puppet real é fluido (p95 < 60 ms, mediana < 40 ms sem GPU)',r['msQuadroP95']<60 and r['msQuadroMed']<40,r)
    pg.screenshot(path='/tmp/ep1.png')
    pg.evaluate("window.confirm=()=>false");
    with pg.expect_download(timeout=60000) as d:pg.click('#bExport')
    dl=d.value;dest='/tmp/episodio'+os.path.splitext(dl.suggested_filename)[1];dl.save_as(dest)
    ok('exportação de vídeo gera arquivo',os.path.getsize(dest)>20000,os.path.getsize(dest))
    pr=json.loads(subprocess.run(['ffprobe','-v','error','-show_streams','-show_format','-of','json',dest],capture_output=True,text=True).stdout or '{}')
    v=[s for s in pr.get('streams',[]) if s['codec_type']=='video'];a=[s for s in pr.get('streams',[]) if s['codec_type']=='audio']
    dur=float(pr.get('format',{}).get('duration') or 0)
    print('arquivo',dl.suggested_filename,'| mp4 no Chrome:',r['mp4'],'|',[(s['codec_name'],s.get('width'),s.get('height')) for s in v+a],'| dur',dur)
    ok('vídeo 640x360 com trilha de áudio',len(v)==1 and v[0]['width']==640 and v[0]['height']==360 and len(a)==1,pr.get('streams'))
    ok('duração ≈ 4 s',3.5<=dur<=5.5,dur)
    if r['mp4']:ok('saiu em MP4 (H.264)',dest.endswith('.mp4') and v[0]['codec_name']=='h264',v[0]['codec_name'])
    # o vídeo realmente tem movimento e a boca/pose mudam: compara quadros em 0.3s e 3.0s
    f=[]
    for t in ('0.3','3.0'):
        subprocess.run(['ffmpeg','-v','error','-y','-ss',t,'-i',dest,'-frames:v','1','/tmp/q'+t+'.png'])
        f.append(open('/tmp/q'+t+'.png','rb').read() if os.path.exists('/tmp/q'+t+'.png') else b'')
    ok('quadros do vídeo existem e são diferentes (há animação)',all(len(x)>3000 for x in f) and f[0]!=f[1],[len(x) for x in f])
    au=subprocess.run(['ffmpeg','-v','info','-i',dest,'-af','volumedetect','-vn','-f','null','-'],capture_output=True,text=True).stderr
    mv=[l for l in au.split('\n') if 'max_volume' in l]
    ok('o áudio do vídeo não está mudo',bool(mv) and float(mv[0].split(':')[1].replace('dB','').strip())>-40,au[-200:])
    if r['aac']:ok('MP4 com áudio AAC (toca no iPad/QuickTime)',a[0]['codec_name']=='aac',a[0]['codec_name'])
    else:print('AVISO: este Chrome não codifica AAC; o MP4 saiu com áudio',a[0]['codec_name'],'(Chrome/Edge do Windows e do Mac codificam AAC)')
    ok('sem erros no console',not errs,errs[:3]);b.close()
  print('\n'.join(R))
finally:srv.terminate()
