# Ida e volta (importar → editar → animar → exportar → reimportar), cena com vários personagens e desempenho.
# REAL: arquivo do Twilight. SIMULADO/SUBSTITUTO: os "outros personagens" são cópias recoloridas do Twilight (só há 1 puppet real aqui).
import subprocess,tempfile,os,time,json,sys,base64
from playwright.sync_api import sync_playwright
AQUI=os.path.dirname(os.path.abspath(__file__));SV=os.path.join(AQUI,'..','mac-web','servir.js');n_f=0
def ok(n,c,x=''):
    global n_f
    print('ok   ' if c else 'FALHOU',n,str(x)[:300]);n_f+=0 if c else 1
FLA=os.environ.get('TWILIGHT_FLA') or next((p for p in ['/tmp/tw/t.fla','/mnt/user-data/uploads/3d138c5c-TwilightSparkleDB31.6_1.fla'] if os.path.exists(p)),None)
if not FLA: print('sem FLA');sys.exit(0)
d=tempfile.mkdtemp();srv=subprocess.Popen(['node',SV,'--dados',d,'--porta','8774'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL);time.sleep(1.5)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--enable-precise-memory-info']);pg=b.new_page();er=[];pg.on('pageerror',lambda e:er.append(str(e)))
    pg.goto('http://127.0.0.1:8774/');pg.wait_for_timeout(1200);b64=base64.b64encode(open(FLA,'rb').read()).decode()
    r=pg.evaluate("""async(b64)=>{const u=Uint8Array.from(atob(b64),c=>c.charCodeAt(0)),E=__estudio,N=Estudio2D,F=Fla2D,M=()=>performance.memory?performance.memory.usedJSHeapSize/1048576:0;const m0=M();
      let t=performance.now();const rel=await __conversorIA.converter(u.buffer,'Twilight.fla',{ia:false,salvar:false});const tImp=performance.now()-t,m1=M();if(rel.erro)return{erro:rel.erro};const o=rel.objeto;
      // editar: mover/girar uma parte e trocar cor do corpo é edição de dados; aqui move a cabeça e anima
      const cab=o.partes.find(p=>/head|cabe/i.test(p.id)&&p.id!=='raiz');if(cab){cab.x+=5;cab.rot=(cab.rot||0)+10}
      N.gerar.andar&&N.gerar.andar(o,0,48,{dist:200,fps:E.fps()});
      // exportar → reimportar
      t=performance.now();const ex=F.exportar(o,E.P.recursos,{});const tExp=performance.now()-t,bytes=ex.bytes;
      const o2=await __estudioFLA('Reimport',null,{leitor:await F.leitorZip(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length))});const rel2={erro:o2?null:'sem objeto',objeto:o2};
      const im=x=>x.partes.filter(p=>p.desenho&&p.desenho.tipo==='imagem').length,nPartes=im(o),n2=o2?im(o2):-1,troca=[o.partes.filter(p=>p.desenho&&p.desenho.troca).length,o2?o2.partes.filter(p=>p.desenho&&p.desenho.troca).length:-1],pais=[o.partes.filter(p=>p.pai&&p.pai!=='raiz').length,o2?o2.partes.filter(p=>p.pai&&p.pai!=='raiz').length:-1],mov=[Object.keys(o.trilhas||{}).length,o2?Object.keys(o2.trilhas||{}).length:-1];
      // cena com 5 personagens (substitutos recoloridos)
      const cn=N.cena('multi');cn.duracao=E.fps()*3;const nomes=['Rainbow','Fluttershy','Pinkie','Applejack','Rarity'];nomes.forEach((nm,i)=>{const c=JSON.parse(JSON.stringify(o));c.nome=nm;c.base={...c.base,x:150+i*220,y:520};c.filtroCor=['hue-rotate('+(i*60)+'deg)'];cn.objetos.push(c)});
      const cv=document.createElement('canvas');cv.width=E.P.largura;cv.height=E.P.altura;const ctx=cv.getContext('2d');const tt=[];for(let f=0;f<30;f++){const a=performance.now();E.desenharCena(ctx,cn,f);tt.push(performance.now()-a)}tt.sort((a,b)=>a-b);
      const m2=M();return{tImp:Math.round(tImp),ramImpMB:Math.round(m1-m0),tExp:Math.round(tExp),zipKB:Math.round(bytes.length/1024),nPartes,n2,troca,pais,mov,quadroMs:{mediana:+tt[15].toFixed(1),p95:+tt[28].toFixed(1)},ramFinalMB:Math.round(m2),vetorOriginal:o.partes.filter(p=>p.desenho&&p.desenho.vetor).length}}""",b64)
    print(r)
    ok('importa o Twilight real',not r.get('erro'),r.get('erro'))
    ok('ida e volta: variantes de boca e articulações voltam',r['troca'][1]>=.9*r['troca'][0] and r['pais'][1]>=.9*r['pais'][0],(r['troca'],r['pais']))
    ok('exportado e reimportado mantém ≥ 90% das partes',r['n2']>=.9*r['nPartes'],(r['nPartes'],r['n2']))
    ok('cena com 5 personagens renderiza < 100 ms/quadro (mediana)',r['quadroMs']['mediana']<100,r['quadroMs'])
    ok('sem erros de página',not er,er[:2]);b.close()
finally: srv.kill()
print('FALHAS:',n_f)
