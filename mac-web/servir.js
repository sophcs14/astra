#!/usr/bin/env node
/* Astra Estúdio 2D para Mac, iPad e celular. Sem dependências (só o Node). Uso:
     node servir.js                 só este aparelho (127.0.0.1:8738)
     node servir.js --lan           libera iPad/celular na mesma rede Wi-Fi, COM senha (token) impresso aqui
   Pasta de dados exclusiva: ~/Downloads/astra-mac (Mac) ou %LOCALAPPDATA%\\Astra (Windows/Ally) (nada fora dela é lido ou escrito, além do próprio estudio-2d, só leitura). */
'use strict';
const http=require('http'),fs=require('fs'),path=require('path'),os=require('os'),crypto=require('crypto'),{spawn,spawnSync}=require('child_process');
const arg=n=>{const i=process.argv.indexOf('--'+n);return i<0?null:(process.argv[i+1]&&!process.argv[i+1].startsWith('--')?process.argv[i+1]:true)};
const PORTA=+(arg('porta')||8738),LAN=!!arg('lan'),RAIZ=path.resolve(__dirname,'..','estudio-2d');
const DADOS=path.resolve(arg('dados')&&arg('dados')!==true?arg('dados'):(process.platform==='win32'?path.join(process.env.LOCALAPPDATA||path.join(os.homedir(),'AppData','Local'),'Astra'):path.join(os.homedir(),'Downloads','astra-mac'))),TMP=path.join(DADOS,'tmp'),FERR=path.join(DADOS,'ferramentas');
const OLLAMA=process.env.ASTRA_OLLAMA||'http://127.0.0.1:11434',MAX=200*1024*1024;
const TOKEN=LAN?crypto.randomBytes(18).toString('base64url'):null;
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon','.webmanifest':'application/manifest+json','.wasm':'application/wasm'};
const cab=(extra={})=>({'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cross-Origin-Opener-Policy':'same-origin','Content-Security-Policy':"default-src 'self' blob: data: 'unsafe-inline'; connect-src 'self' blob: data:; img-src 'self' blob: data:; media-src 'self' blob: data:; frame-ancestors 'none'",...extra});
const ipLocal=a=>a==='127.0.0.1'||a==='::1'||a==='::ffff:127.0.0.1';
const ipPrivado=a=>{a=a.replace('::ffff:','');return/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/.test(a)||ipLocal(a)};
const cookie=r=>Object.fromEntries((r.headers.cookie||'').split(/;\s*/).filter(Boolean).map(c=>{const i=c.indexOf('=');return[c.slice(0,i),c.slice(i+1)]}));
const igual=(a,b)=>{const x=Buffer.from(String(a)),y=Buffer.from(String(b));return x.length===y.length&&crypto.timingSafeEqual(x,y)};
function autorizado(rq,rs,url){const a=rq.socket.remoteAddress;if(!LAN)return ipLocal(a);if(!ipPrivado(a))return false;if(ipLocal(a))return true;
 if(igual(cookie(rq).astra||'',TOKEN))return true;const t=url.searchParams.get('t');if(t&&igual(t,TOKEN)){rs.setHeader('Set-Cookie','astra='+TOKEN+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800');return true}return false}
const json=(rs,c,o)=>{rs.writeHead(c,cab({'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}));rs.end(JSON.stringify(o))};
const corpo=(rq,max=MAX)=>new Promise((ok,no)=>{const p=[];let n=0;rq.on('data',c=>{n+=c.length;if(n>max){no(Object.assign(Error('arquivo grande demais'),{c:413}));rq.destroy();return}p.push(c)});rq.on('end',()=>ok(Buffer.concat(p)));rq.on('error',no)});
/* ---------- FFDec (JPEXS): só roda se o usuário instalou com ferramentas/instalar-ffdec.sh ---------- */
const jar=()=>{try{const d=fs.readdirSync(FERR).filter(n=>/^ffdec/i.test(n)).sort().pop();if(!d)return null;const j=path.join(FERR,d,'ffdec.jar');return fs.existsSync(j)?j:null}catch(e){return null}};
const JAVAS=()=>{const c=['java'];if(process.platform==='win32'){for(const b of[process.env.LOCALAPPDATA&&path.join(process.env.LOCALAPPDATA,'Programs','Eclipse Adoptium'),process.env.ProgramFiles&&path.join(process.env.ProgramFiles,'Eclipse Adoptium')].filter(Boolean)){try{for(const n of fs.readdirSync(b))c.push(path.join(b,n,'bin','java.exe'))}catch(e){}}}return c};
let javaCache=null;const javaBin=()=>{if(javaCache)return javaCache;for(const c of JAVAS()){try{if(spawnSync(c,['-version'],{timeout:8000}).status===0){javaCache=c;return c}}catch(e){}}return null};
const javaOk=()=>{try{const b=javaBin();if(!b)return null;const r=spawnSync(b,['-version'],{encoding:'utf8',timeout:8000});return r.status===0?((r.stderr||'').split('\n').find(l=>/version/.test(l))||'java').trim():null}catch(e){return null}};
async function converter(rq,rs,url){const J=jar();if(!J||!javaBin())return json(rs,501,{erro:'FFDec não instalado. Rode ffdec/instalar-ffdec.sh (pede sua autorização).'});
 const fmt=url.searchParams.get('formato')==='xfl'?'xfl':'fla',ver=/^(f5|mx|mx2004|f8|cs3|cs4|cs5|cs5\.5|cs6|cc)$/.test(url.searchParams.get('versao')||'')?url.searchParams.get('versao'):'cs6';
 const dados=await corpo(rq);if(!/^(FWS|CWS|ZWS)/.test(dados.slice(0,3).toString('latin1')))return json(rs,400,{erro:'não é um SWF'});
 fs.mkdirSync(TMP,{recursive:true,mode:0o700});const d=fs.mkdtempSync(path.join(TMP,'cv-')),ent=path.join(d,'entrada.swf'),sai=path.join(d,'saida');fs.writeFileSync(ent,dados);
 const lim=()=>fs.rmSync(d,{recursive:true,force:true});
 /* o FFDec só lê o SWF e escreve arquivos; nada do arquivo é executado. Sem shell, argumentos fixos. */
 const p=spawn(javaBin(),['-Djava.awt.headless=true','-jar',J,'-cli','-format',fmt+':'+ver,'-export',fmt,sai,ent],{stdio:['ignore','pipe','pipe'],cwd:d});let log='';p.stdout.on('data',c=>log+=c);p.stderr.on('data',c=>log+=c);
 const t=setTimeout(()=>p.kill('SIGKILL'),180000);
 p.on('close',c=>{clearTimeout(t);try{const f=fs.existsSync(sai)?fs.readdirSync(sai).map(n=>path.join(sai,n)):[];const arq=f.find(x=>x.endsWith('.'+fmt))||(fmt==='xfl'&&f.find(x=>fs.statSync(x).isDirectory()));
  if(c!==0||!arq){lim();return json(rs,500,{erro:'o FFDec não converteu este SWF',saida:log.slice(-600)})}
  if(fmt==='xfl'){/* XFL vira pasta: empacota num zip mínimo via "zip" do sistema */const z=path.join(d,'x.zip');const r=process.platform==='win32'?spawnSync('tar',['-a','-c','-f',z,'-C',arq,'.']):spawnSync('zip',['-qr',z,'.'],{cwd:arq});if(r.status!==0){lim();return json(rs,500,{erro:'faltou o utilitário zip'})}const b=fs.readFileSync(z);lim();rs.writeHead(200,cab({'Content-Type':'application/zip'}));return rs.end(b)}
  const b=fs.readFileSync(arq);lim();rs.writeHead(200,cab({'Content-Type':'application/octet-stream','X-Ffdec':ver}));rs.end(b)}catch(e){lim();json(rs,500,{erro:String(e.message)})}})}
/* ---------- proxy do Ollama: só 127.0.0.1, só estes caminhos ---------- */
function ollama(rq,rs,url){const alvo=new URL(OLLAMA);if(!['127.0.0.1','localhost','::1'].includes(alvo.hostname)&&!process.env.ASTRA_OLLAMA_REMOTO)return json(rs,403,{erro:'Ollama só local (use ASTRA_OLLAMA_REMOTO=1 para outro aparelho da sua rede)'});
 const sub=url.pathname.slice('/ollama'.length);if(!['/api/tags','/api/generate','/api/chat','/api/version'].includes(sub))return json(rs,404,{erro:'caminho não permitido'});
 const o=http.request({host:alvo.hostname,port:alvo.port||11434,path:sub,method:rq.method==='POST'?'POST':'GET',headers:{'Content-Type':'application/json'}},r=>{rs.writeHead(r.statusCode,cab({'Content-Type':r.headers['content-type']||'application/json','Cache-Control':'no-store'}));r.pipe(rs)});
 o.on('error',()=>json(rs,502,{erro:'Ollama não respondeu em '+OLLAMA}));if(rq.method==='POST')corpo(rq,2*1024*1024).then(b=>o.end(b)).catch(e=>json(rs,e.c||400,{erro:e.message}));else o.end()}
/* ---------- diagnóstico, instalação guiada (Ally), conversão AAC e amostras ---------- */
const FFMPEGS=()=>{const c=['ffmpeg'];try{const wl=path.join(process.env.LOCALAPPDATA||'','Microsoft','WinGet','Links','ffmpeg.exe');if(process.env.LOCALAPPDATA)c.push(wl);const d=path.join(FERR,'ffmpeg');for(const n of fs.readdirSync(d)){c.push(path.join(d,n,'bin','ffmpeg'+(process.platform==='win32'?'.exe':'')))}}catch(e){}return c};
const ffmpegBin=()=>{for(const c of FFMPEGS()){try{const r=spawnSync(c,['-hide_banner','-encoders'],{encoding:'utf8',timeout:10000});if(r.status===0)return{bin:c,aac:/\baac\b/.test(r.stdout),h264:/libx264|h264_/.test(r.stdout)}}catch(e){}}return null};
const ffdecVersao=()=>{const J=jar();return J?path.basename(path.dirname(J)):null};
const pingOllama=()=>new Promise(ok=>{try{const a=new URL(OLLAMA),q=http.get({host:a.hostname,port:a.port||11434,path:'/api/version',timeout:2500},r=>{let b='';r.on('data',c=>b+=c);r.on('end',()=>{try{ok(JSON.parse(b).version||true)}catch(e){ok(true)}})});q.on('error',()=>ok(null));q.on('timeout',()=>{q.destroy();ok(null)})}catch(e){ok(null)}});
const PERMITIR=!!arg('permitir-instalar');
async function diag(rs){const fm=ffmpegBin();let gravavel=false;try{fs.mkdirSync(DADOS,{recursive:true});const t=path.join(DADOS,'.teste');fs.writeFileSync(t,'1');fs.unlinkSync(t);gravavel=true}catch(e){}
 let amostras=0;try{amostras=fs.readdirSync(path.join(DADOS,'amostras')).filter(n=>/\.(swf|fla|xfl|zip)$/i.test(n)).length}catch(e){}
 json(rs,200,{astra:'estudio-2d',plataforma:process.platform,node:process.version,dados:DADOS,gravavel,java:javaOk(),ffdec:ffdecVersao(),ffmpeg:fm?{aac:fm.aac,h264:fm.h264}:null,ollama:await pingOllama(),amostras,instalarPermitido:process.platform==='win32'||PERMITIR,lan:LAN})}
/** instalação guiada: só o instalador oficial do repositório, com -Sim (autorizado pelo dono do Ally). Saída em texto, linha a linha. */
function instalar(rq,rs,url){if(!(process.platform==='win32'||PERMITIR))return json(rs,403,{erro:'Instalação pelo app só no Windows do Ally (ou com --permitir-instalar, depois da autorização do dono do aparelho).'});
 if(rq.headers['x-astra-confirmo']!=='sim')return json(rs,400,{erro:'falta a confirmação do usuário'});
 const alvo=url.searchParams.get('alvo')==='ffmpeg'?'ffmpeg':'ffdec',ps=path.resolve(__dirname,'..','ffdec','instalar-ffdec.ps1'),sh=path.resolve(__dirname,'..','ffdec','instalar-ffdec.sh');
 const [cmd,args]=process.platform==='win32'?['powershell',['-NoProfile','-ExecutionPolicy','Bypass','-File',ps,'-Sim'].concat(alvo==='ffmpeg'?['-SoFfmpeg']:[])]:['sh',[sh,'--sim'].concat(alvo==='ffmpeg'?['--so-ffmpeg']:[])];
 rs.writeHead(200,cab({'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}));const p=spawn(cmd,args,{stdio:['ignore','pipe','pipe']});const t=setTimeout(()=>p.kill(),20*60*1000);
 p.stdout.on('data',c=>rs.write(c));p.stderr.on('data',c=>rs.write(c));p.on('error',e=>{rs.end('\nERRO: '+e.message+'\nFIM 127\n')});p.on('close',c=>{clearTimeout(t);rs.end('\nFIM '+c+'\n')})}
/** converte o áudio do MP4 (Opus) em AAC com o ffmpeg, copiando o vídeo sem recodificar */
async function aac(rq,rs){const fm=ffmpegBin();if(!fm||!fm.aac)return json(rs,501,{erro:'ffmpeg com AAC não encontrado. Use o botão "Instalar conversor" no Diagnóstico.'});
 const dados=await corpo(rq);if(dados.slice(4,8).toString('latin1')!=='ftyp')return json(rs,400,{erro:'não é um MP4'});
 fs.mkdirSync(TMP,{recursive:true,mode:0o700});const d=fs.mkdtempSync(path.join(TMP,'aac-')),ent=path.join(d,'e.mp4'),sai=path.join(d,'s.mp4'),lim=()=>fs.rmSync(d,{recursive:true,force:true});fs.writeFileSync(ent,dados);
 const p=spawn(fm.bin,['-hide_banner','-loglevel','error','-y','-i',ent,'-map','0:v','-map','0:a?','-c:v','copy','-c:a','aac','-b:a','192k','-ar','48000','-movflags','+faststart',sai],{stdio:['ignore','ignore','pipe']});let log='';p.stderr.on('data',c=>log+=c);const t=setTimeout(()=>p.kill('SIGKILL'),300000);
 p.on('close',c=>{clearTimeout(t);try{if(c!==0||!fs.existsSync(sai)){lim();return json(rs,500,{erro:'ffmpeg falhou',saida:log.slice(-400)})}const b=fs.readFileSync(sai);lim();rs.writeHead(200,cab({'Content-Type':'video/mp4','Content-Length':b.length}));rs.end(b)}catch(e){lim();json(rs,500,{erro:String(e.message)})}})}
const AMOSTRA=/^[\w .()+-]+\.(swf|fla|xfl|zip)$/i;
function amostras(rs,url){const pa=path.join(DADOS,'amostras');if(url.pathname==='/amostras/lista.json'){let l=[];try{l=fs.readdirSync(pa,{withFileTypes:true}).filter(f=>f.isFile()&&AMOSTRA.test(f.name)).map(f=>({nome:f.name,bytes:fs.statSync(path.join(pa,f.name)).size}))}catch(e){}return json(rs,200,{pasta:pa,arquivos:l})}
 const n=decodeURIComponent(url.pathname.slice('/amostras/'.length)),f=path.resolve(pa,n);if(!AMOSTRA.test(n)||!f.startsWith(pa+path.sep)||!fs.existsSync(f))return json(rs,404,{erro:'não encontrado'});rs.writeHead(200,cab({'Content-Type':'application/octet-stream'}));fs.createReadStream(f).pipe(rs)}
async function relatorio(rq,rs){const b=await corpo(rq,2*1024*1024);let j;try{j=JSON.parse(b.toString())}catch(e){return json(rs,400,{erro:'JSON inválido'})}const dir=path.join(DADOS,'relatorios');fs.mkdirSync(dir,{recursive:true,mode:0o700});const n='diagnostico-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json';fs.writeFileSync(path.join(dir,n),JSON.stringify(j,null,1));
 try{const todos=fs.readdirSync(dir).sort();for(const x of todos.slice(0,Math.max(0,todos.length-30)))fs.unlinkSync(path.join(dir,x))}catch(e){}json(rs,200,{salvo:path.join(dir,n)})}
/* ---------- servidor ---------- */
const srv=http.createServer(async(rq,rs)=>{try{const url=new URL(rq.url,'http://x');
 if(!autorizado(rq,rs,url)){rs.writeHead(403,cab({'Content-Type':'text/plain; charset=utf-8'}));return rs.end('Acesso negado. Abra o endereço completo com ?t=<token> mostrado no Terminal do Mac.')}
 if(rq.method==='POST'){const og=rq.headers.origin;if(og&&new URL(og).host!==rq.headers.host)return json(rs,403,{erro:'origem recusada'})}
 if(url.pathname==='/api/status')return json(rs,200,{astra:'estudio-2d',dados:DADOS,java:javaOk(),ffdec:!!jar(),ffmpeg:!!ffmpegBin(),lan:LAN});
 if(url.pathname==='/api/ffdec/converter'&&rq.method==='POST')return await converter(rq,rs,url);
 if(url.pathname==='/api/diag')return await diag(rs);
 if(url.pathname==='/api/instalar'&&rq.method==='POST')return instalar(rq,rs,url);
 if(url.pathname==='/api/ffmpeg/aac'&&rq.method==='POST')return await aac(rq,rs);
 if(url.pathname==='/api/relatorio'&&rq.method==='POST')return await relatorio(rq,rs);
 if(url.pathname.startsWith('/amostras/'))return amostras(rs,url);
 if(url.pathname.startsWith('/ollama/'))return ollama(rq,rs,url);
 /* puppets já baixados: DADOS/puppets-baixados/<personagem>/*.fla|png|svg (só leitura) */
 if(url.pathname==='/puppets-baixados/lista.json'){const pb=path.join(DADOS,'puppets-baixados');let pastas=[];try{pastas=fs.readdirSync(pb,{withFileTypes:true}).filter(d=>d.isDirectory()).map(d=>({pasta:d.name,arquivos:fs.readdirSync(path.join(pb,d.name),{withFileTypes:true}).filter(f=>f.isFile()&&/\.(fla|png|svg)$/i.test(f.name)).map(f=>({nome:f.name,bytes:fs.statSync(path.join(pb,d.name,f.name)).size}))}))}catch(e){}return json(rs,200,{pastas})}
 {const m=/^\/puppets-baixados\/([\w.-]+)\/([\w .()+-]+\.(fla|png|svg))$/.exec(decodeURIComponent(url.pathname));if(m){const pb=path.join(DADOS,'puppets-baixados'),f=path.resolve(pb,m[1],m[2]);if(!f.startsWith(pb+path.sep)||!fs.existsSync(f))return json(rs,404,{erro:'não encontrado'});rs.writeHead(200,cab({'Content-Type':m[3]==='png'?'image/png':m[3]==='svg'?'image/svg+xml':'application/octet-stream'}));return fs.createReadStream(f).pipe(rs)}}
 if(rq.method!=='GET'&&rq.method!=='HEAD')return json(rs,405,{erro:'método não permitido'});
 let p=decodeURIComponent(url.pathname);if(p.endsWith('/'))p+='index.html';const f=path.resolve(RAIZ,'.'+p);
 if(f!==RAIZ&&!f.startsWith(RAIZ+path.sep))return json(rs,403,{erro:'fora da pasta'});
 if(/\.(py|ps1|cmd|md)$/i.test(f)||path.basename(f).startsWith('.')){return json(rs,404,{erro:'não encontrado'})}
 fs.stat(f,(e,st)=>{if(e||!st.isFile())return json(rs,404,{erro:'não encontrado'});rs.writeHead(200,cab({'Content-Type':MIME[path.extname(f).toLowerCase()]||'application/octet-stream','Content-Length':st.size,'Cache-Control':'no-cache'}));if(rq.method==='HEAD')return rs.end();fs.createReadStream(f).pipe(rs)})
}catch(e){try{json(rs,e.c||500,{erro:String(e.message||e)})}catch(_){}}});
srv.listen(PORTA,LAN?'0.0.0.0':'127.0.0.1',()=>{fs.mkdirSync(DADOS,{recursive:true,mode:0o700});
 console.log('\nAstra Estúdio 2D rodando.\n  Neste aparelho:  http://127.0.0.1:'+PORTA+'/');
 if(LAN){const ips=Object.values(os.networkInterfaces()).flat().filter(i=>i&&i.family==='IPv4'&&!i.internal).map(i=>i.address);console.log('  iPad / celular (mesmo Wi-Fi, rede de casa):');for(const ip of ips)console.log('    http://'+ip+':'+PORTA+'/?t='+TOKEN);console.log('  O token vale só enquanto este Terminal estiver aberto. Ctrl+C encerra tudo.')}
 console.log('  Pasta de dados: '+DADOS+'\n  FFDec: '+(jar()&&javaOk()?'pronto':'não instalado (opcional)')+'\n')});
process.on('SIGINT',()=>{srv.close();process.exit(0)});
if(require.main!==module)module.exports=srv;
