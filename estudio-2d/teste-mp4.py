# Teste da exportação MP4 acelerada: gera vídeo+áudio, valida com ffprobe/ffmpeg e mede velocidade.
import subprocess,time,json,sys,base64,os
from playwright.sync_api import sync_playwright
PORTA=8768;ok=0;fal=0
def chk(n,c,x=''):
    global ok,fal
    if c: ok+=1;print('ok   ',n,x)
    else: fal+=1;print('FALHOU',n,x)
s=subprocess.Popen(['python3','-m','http.server',str(PORTA)],cwd=os.path.dirname(os.path.abspath(__file__)),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL);time.sleep(1)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--autoplay-policy=no-user-gesture-required']);pg=b.new_page()
    erros=[];pg.on('pageerror',lambda e:erros.append(str(e)))
    pg.goto(f'http://127.0.0.1:{PORTA}/index.html');pg.wait_for_timeout(1200)
    chk('módulo carregado',pg.evaluate('!!window.__estudioMP4'))
    chk('H.264 suportado',pg.evaluate('window.__estudioMP4.suportado().then(x=>!!x)'))
    r=pg.evaluate('''async()=>{const E=window.__estudio,N=window.Estudio2D,P=E.P;
      const o=N.pessoa('a');o.base.x=300;o.base.y=300;const c=E.cena();c.duracao=E.fps()*3;N.gerar.andar(o,0,c.duracao,{dist:200,fps:E.fps()});c.objetos.push(o);
      // áudio sintético: tom 440 Hz 3 s em WAV
      const sr=22050,n=sr*3,buf=new ArrayBuffer(44+n*2),v=new DataView(buf);const w=(o,s)=>[...s].forEach((ch,i)=>v.setUint8(o+i,ch.charCodeAt(0)));
      w(0,'RIFF');v.setUint32(4,36+n*2,true);w(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,sr,true);v.setUint32(28,sr*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,n*2,true);
      for(let i=0;i<n;i++)v.setInt16(44+i*2,Math.sin(i*2*Math.PI*440/sr)*12000,true);
      let bs='';const u8=new Uint8Array(buf);for(let i=0;i<u8.length;i+=8192)bs+=String.fromCharCode.apply(null,u8.subarray(i,i+8192));const url='data:audio/wav;base64,'+btoa(bs);P.recursos['som1']=url;c.audio='som1';
      const t=performance.now();const R=await window.__estudioMP4.exportarBlob({cenas:[c]});
      const ab=new Uint8Array(await R.blob.arrayBuffer());let b64='';for(let i=0;i<ab.length;i+=32768)b64+=String.fromCharCode.apply(null,ab.subarray(i,i+32768));
      return{info:R.info,b64:btoa(b64),ms:performance.now()-t}}''')
    open('/tmp/t.mp4','wb').write(base64.b64decode(r['b64']))
    i=r['info'];print(i)
    chk('mais rápido que tempo real',i['segundosReais']<i['segundosVideo'],f"{i['segundosReais']:.2f}s p/ {i['segundosVideo']:.1f}s")
    chk('sem erros de página',not erros,erros)
finally: s.terminate()
pr=json.loads(subprocess.run(['ffprobe','-v','error','-show_streams','-show_format','-of','json','/tmp/t.mp4'],capture_output=True,text=True).stdout or '{}')
st={x['codec_type']:x for x in pr.get('streams',[])}
chk('stream de vídeo h264','video' in st and st['video']['codec_name']=='h264',st.get('video',{}).get('codec_name'))
chk('stream de áudio','audio' in st,st.get('audio',{}).get('codec_name'))
chk('duração ~3 s',abs(float(pr['format']['duration'])-3)<.25,pr.get('format',{}).get('duration'))
chk('dimensões pares',int(st['video']['width'])%2==0)
d=subprocess.run(['ffmpeg','-v','error','-i','/tmp/t.mp4','-f','null','-'],capture_output=True,text=True)
chk('decodifica sem erros',d.stderr.strip()=='',d.stderr[:200])
subprocess.run(['ffmpeg','-v','error','-y','-ss','0.2','-i','/tmp/t.mp4','-frames:v','1','/tmp/a.png']);subprocess.run(['ffmpeg','-v','error','-y','-ss','2.5','-i','/tmp/t.mp4','-frames:v','1','/tmp/b.png'])
chk('quadros diferentes',open('/tmp/a.png','rb').read()!=open('/tmp/b.png','rb').read())
v=subprocess.run(['ffmpeg','-v','info','-i','/tmp/t.mp4','-af','volumedetect','-vn','-f','null','-'],capture_output=True,text=True).stderr
import re;m=re.search(r'mean_volume: (-?[\d.]+)',v);chk('áudio audível',bool(m) and float(m.group(1))>-50,m.group(1) if m else '')
print('FALHAS:',fal);sys.exit(1 if fal else 0)
