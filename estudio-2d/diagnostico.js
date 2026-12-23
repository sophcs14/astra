/* 🩺 Diagnóstico do Estúdio 2D: roda os testes reais DENTRO do app (sem comandos), mostra o que falta e oferece correções com botão.
   Não altera o seu projeto: todos os testes usam projetos/cenas temporários. Instalações só com a sua confirmação, pelo instalador oficial do repositório. */
(function(){'use strict';
const E=window.__estudio,N=window.Estudio2D;if(!E||!N)return;
const el=(t,txt,a)=>{const e=document.createElement(t);if(txt!=null)e.textContent=txt;if(a)Object.assign(e,a);return e};
const api=async(u,o)=>{const r=await fetch(u,{cache:'no-store',...o});const j=await r.json().catch(()=>null);if(!r.ok)throw Error((j&&j.erro)||('HTTP '+r.status));return j};
const esp=ms=>new Promise(r=>setTimeout(r,ms));
let srv=null,linhas=new Map(),log=null,rel=null;
const ICO={ok:'✅',aviso:'⚠️',erro:'❌',info:'ℹ️',rodando:'⏳'};
const wav=(s=1)=>{const sr=22050,n=sr*s,b=new ArrayBuffer(44+n*2),v=new DataView(b),w=(o,t)=>[...t].forEach((c,i)=>v.setUint8(o+i,c.charCodeAt(0)));w(0,'RIFF');v.setUint32(4,36+n*2,true);w(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,sr,true);v.setUint32(28,sr*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,n*2,true);for(let i=0;i<n;i++)v.setInt16(44+i*2,Math.sin(i*2*Math.PI*440/sr)*12000,true);let t='';const u=new Uint8Array(b);for(let i=0;i<u.length;i+=8192)t+=String.fromCharCode.apply(null,u.subarray(i,i+8192));return'data:audio/wav;base64,'+btoa(t)};
const tem=(u8,s)=>{const a=new TextEncoder().encode(s);for(let i=0;i<u8.length-a.length;i++){let k=0;while(k<a.length&&u8[i+k]===a[k])k++;if(k===a.length)return true}return false};
/* ---------- instalação guiada (streaming) ---------- */
async function instalar(alvo){const nome=alvo==='ffmpeg'?'o conversor ffmpeg (Gyan.FFmpeg via winget), só para converter o áudio dos seus vídeos em AAC':'Java (Temurin JRE 21 via winget), Node (se faltar) e o JPEXS FFDec (GitHub oficial, SHA-256 conferido)';
 if(!confirm('Instalar '+nome+'?\n\nNada de administrador, antivírus ou Firewall é alterado. Seus projetos e backups não são tocados.'))return false;
 log.textContent='Instalando… (pode levar alguns minutos)\n';log.style.display='block';
 const r=await fetch('/api/instalar?alvo='+alvo,{method:'POST',headers:{'X-Astra-Confirmo':'sim'}});if(!r.ok){const j=await r.json().catch(()=>({}));log.textContent+='ERRO: '+(j.erro||r.status)+'\n';return false}
 const rd=r.body.getReader(),dec=new TextDecoder();let tudo='';for(;;){const{done,value}=await rd.read();if(done)break;const t=dec.decode(value);tudo+=t;log.textContent+=t;log.scrollTop=log.scrollHeight}
 const m=/FIM (\d+)/.exec(tudo);return !!m&&m[1]==='0'}
const instalarFix=(alvo,rot)=>({rotulo:rot,fn:async()=>{const ok=await instalar(alvo);log.textContent+=ok?'\nConcluído. Rodando os testes de novo…\n':'\nA instalação não terminou bem (veja o texto acima).\n';await executar()}});
/* ---------- testes ---------- */
const TESTES=[
['nav','Navegador (WebCodecs, gravação, armazenamento)',async()=>{const f=[];f.push(window.VideoEncoder?'VideoEncoder':'sem VideoEncoder');f.push(window.AudioEncoder?'AudioEncoder':'sem AudioEncoder');f.push(window.MediaRecorder?'MediaRecorder':'sem MediaRecorder');f.push(window.indexedDB?'IndexedDB':'sem IndexedDB');
 const h=window.__estudioMP4?await window.__estudioMP4.suportado():null;if(!h)return{st:'aviso',det:f.join(' · ')+' · H.264 por WebCodecs indisponível: a exportação usará a gravação em tempo real. Use o Edge ou Chrome atualizado do Windows.'};return{st:window.indexedDB?'ok':'erro',det:f.join(' · ')+' · H.264 '+h.codec}}],
['srv','Servidor local da Astra',async()=>{try{srv=await api('/api/diag')}catch(e){srv=null;return{st:'erro',det:'O estúdio não está aberto pelo servidor (precisa dele para FFDec, Ollama e conversões). Feche e abra de novo com "Abrir Estudio Pro.cmd".'}}
 return{st:srv.gravavel?'ok':'erro',det:srv.plataforma+' · Node '+srv.node+' · dados em '+srv.dados+(srv.gravavel?'':' (sem permissão de escrita)')}}],
['java','Java',async()=>{if(!srv)return{st:'info',det:'depende do servidor'};return srv.java?{st:'ok',det:srv.java}:{st:'erro',det:'Java não encontrado (o FFDec precisa).',fix:srv.instalarPermitido?instalarFix('ffdec','Instalar Java + FFDec'):null}}],
['ffdec','JPEXS FFDec instalado',async()=>{if(!srv)return{st:'info',det:'depende do servidor'};return srv.ffdec?{st:'ok',det:srv.ffdec}:{st:'erro',det:'FFDec não instalado (importa SWF/FLA antigos).',fix:srv.instalarPermitido?instalarFix('ffdec','Instalar Java + FFDec'):null}}],
['ffdecSWF','FFDec converte um SWF de teste e o estúdio importa',async()=>{if(!srv||!srv.ffdec||!srv.java)return{st:'info',det:'precisa do FFDec'};const T=window.__swfTeste,F=window.Fla2D;const swf=T.gerarSWF({quadros:12}),v=T.validarSWF(swf);if(!v.ok)return{st:'erro',det:'gerador de SWF de teste inválido: '+v.erro};
 const t0=performance.now(),r=await fetch('/api/ffdec/converter?formato=fla&versao=cs6',{method:'POST',body:swf});if(!r.ok){const j=await r.json().catch(()=>({}));return{st:'erro',det:'FFDec não converteu: '+(j.erro||r.status)+(j.saida?' · '+j.saida.slice(-200):'')+' (atualize o Java/FFDec pelo botão ao lado)',fix:instalarFix('ffdec','Reinstalar/atualizar Java + FFDec')}}
 const buf=await r.arrayBuffer(),X=await F.abrir(buf),tl=X.doc.getElementsByTagName('DOMTimeline')[0],dur=tl?F.duracao(tl):0,formas=X.doc.getElementsByTagName('DOMShape').length+X.doc.getElementsByTagName('DOMSymbolInstance').length;
 return{st:dur>=12&&formas>0?'ok':'aviso',det:'FLA convertido ('+Math.round(buf.byteLength/1024)+' KB) em '+Math.round(performance.now()-t0)+' ms · '+dur+' quadros · '+formas+' elemento(s) de desenho'}}],
['mp4','Exportação MP4 H.264 (acelerada) com áudio',async()=>{const M=window.__estudioMP4;if(!M)return{st:'erro',det:'módulo MP4 ausente'};if(!(await M.suportado()))return{st:'aviso',det:'H.264 por WebCodecs indisponível neste navegador; será usada a gravação em tempo real.'};
 const P=E.P,c=N.cena('diag'),o=N.pessoa('d');o.base.x=300;o.base.y=300;N.gerar.andar(o,0,E.fps()*2,{dist:150,fps:E.fps()});c.objetos.push(o);c.duracao=E.fps()*2;c.audio='__diag_audio';P.recursos.__diag_audio=wav(2);
 try{const r=await M.exportarBlob({cenas:[c]}),u=new Uint8Array(await r.blob.arrayBuffer()),h264=tem(u.subarray(0,Math.min(u.length,4096)),'ftyp')&&tem(u,'avc1'),opus=tem(u,'Opus'),aac=tem(u,'mp4a');
  window.__diagMP4={nativo:aac?'aac':opus?'opus':'nenhum',blob:r.blob};
  return{st:h264&&(aac||opus)?'ok':'erro',det:r.info.largura+'×'+r.info.altura+' · '+r.info.segundosVideo.toFixed(1)+' s de vídeo em '+r.info.segundosReais.toFixed(2)+' s · áudio nativo: '+(aac?'AAC':opus?'Opus':'nenhum')}}
 finally{delete P.recursos.__diag_audio}}],
['aac','MP4 final com AAC (nativo ou convertido)',async()=>{const d=window.__diagMP4;if(!d)return{st:'info',det:'depende do teste de MP4'};if(d.nativo==='aac')return{st:'ok',det:'o navegador já codifica AAC'};
 if(!srv||!srv.ffmpeg||!srv.ffmpeg.aac)return{st:'aviso',det:'Este navegador só gera Opus no MP4 (toca no Windows 10/11 e na maioria dos players, mas não em todos). Para AAC garantido, instale o conversor.',fix:srv&&srv.instalarPermitido?instalarFix('ffmpeg','Instalar conversor AAC (ffmpeg)'):null}
 const q=await window.__estudioMP4.converterAAC(d.blob);if(!q.convertido)return{st:'erro',det:'conversão falhou: '+q.motivo};const u=new Uint8Array(await q.blob.arrayBuffer());return{st:tem(u,'mp4a')&&tem(u,'avc1')?'ok':'erro',det:'ffmpeg converteu o áudio para AAC e copiou o vídeo H.264 sem recodificar'}}],
['antigo','Detector de FLA antigo (binário CS4)',async()=>{const A=window.__flaAntigo;if(!A)return{st:'erro',det:'módulo ausente'};const cv=el('canvas',null,{width:8,height:8});cv.getContext('2d').fillRect(0,0,8,8);const png=Uint8Array.from(atob(cv.toDataURL('image/png').split(',')[1]),c=>c.charCodeAt(0));
 const f=new Uint8Array(4096+png.length);f.set([0xD0,0xCF,0x11,0xE0,0xA1,0xB1,0x1A,0xE1]);f.set(png,2000);const ok=A.ehBinario(f.buffer)&&A.extrairImagens(f.buffer).length===1&&!A.ehBinario(new Uint8Array([0x50,0x4B,3,4,0,0,0,0]).buffer);
 return{st:ok?'ok':'erro',det:ok?'reconhece o formato antigo, extrai imagens embutidas e oferece o script do Animate (JSFL)':'detector falhou'}}],
['ollama','Ollama: modelo, frases e animação editável',async()=>{const r=await testeOllama();return r}],
['qwen','IA do conversor FLA: validação do Qwen (hierarquia com ids neutros + JSON)',async()=>{const C=window.__conversorIA;if(!C||!C.validarIA)return{st:'erro',det:'conversor não carregado'};const r=await C.validarIA();if(r.ok===false&&r.motivo)return{st:'erro',det:r.motivo};const det=r.modelo+' ('+r.versaoOllama+'): hierarquia '+r.hierarquia.certas+'/'+r.hierarquia.total+' ('+r.hierarquia.pct+'%), JSON válido '+r.json.validos+'/'+r.json.total+', '+r.json.latenciaMediaMs+' ms por resposta. '+r.veredito;return{st:r.simulado?'aviso':r.ok?'ok':'aviso',det}}],
['amostras','Compatibilidade real: seus FLA/SWF da pasta "amostras"',async()=>{if(!srv)return{st:'info',det:'depende do servidor'};const l=await api('/amostras/lista.json');if(!l.arquivos.length)return{st:'info',det:'Coloque seus .swf/.fla/.zip em '+l.pasta+' e rode de novo (sem copiar nada em outro lugar). Pasta ainda vazia.'};
 const F=window.Fla2D,T=[];let ruim=0;for(const a of l.arquivos){const t0=performance.now();let res;try{const buf=await(await fetch('/amostras/'+encodeURIComponent(a.nome))).arrayBuffer();res=await analisar(a.nome,buf,F)}catch(e){res={st:'erro',det:e.message}}if(res.st==='erro')ruim++;T.push((ICO[res.st]||'')+' '+a.nome+': '+res.det+' ('+Math.round(performance.now()-t0)+' ms)')}
 return{st:ruim?'aviso':'ok',det:l.arquivos.length-ruim+' de '+l.arquivos.length+' compatíveis',lista:T}}],
];
async function analisar(nome,buf,F){const A=window.__flaAntigo,u=new Uint8Array(buf,0,4),sig=String.fromCharCode(u[0],u[1],u[2]);
 if(A.ehBinario(buf))return{st:'aviso',det:'FLA binário antigo (CS4 ou anterior): use o JSFL do Animate ou importe o SWF publicado; '+A.analisarBinario(buf).imagens.length+' imagem(ns) e '+A.analisarBinario(buf).sons.length+' som(ns) extraível(is)'};
 if(/^[FCZ]WS$/.test(sig)){try{const I=await F.swf(buf);return{st:'ok',det:'SWF lido pelo leitor próprio (v'+u[3]+')'}}catch(e){if(!srv||!srv.ffdec)return{st:'erro',det:'leitor próprio não leu ('+e.message+') e o FFDec não está instalado'};
  const r=await fetch('/api/ffdec/converter?formato=fla&versao=cs6',{method:'POST',body:buf});if(!r.ok)return{st:'erro',det:'FFDec também falhou: '+((await r.json().catch(()=>({}))).erro||r.status)};const X=await F.abrir(await r.arrayBuffer());return{st:'ok',det:'SWF antigo convertido pelo FFDec e lido ('+X.doc.getElementsByTagName('DOMTimeline').length+' linha(s) do tempo)'}}}
 const C=window.__conversorIA;if(C&&C.converter){/* validação real: converte pelo conversor, compara com o original e verifica as articulações */const rel=await C.converter(buf,nome,{ia:false,salvar:false});try{if(rel.erro)return{st:'erro',det:'conversão falhou: '+rel.erro};const s=rel.similaridade,ar=rel.articulacoes,r=rel.recuperado||{};
   const ok=s&&s.pct>=85&&ar&&ar.ok===ar.testadas;return{st:ok?'ok':'aviso',det:'convertido ('+rel.metodo+'): '+r.partes+' parte(s), '+r.articuladas+' articulada(s), semelhança '+(s&&s.pct!=null?s.pct+'%':'n/a ('+(s&&s.motivo)+')')+(ar?', articulações '+ar.ok+'/'+ar.testadas:'')+(r.sons?', '+r.sons+' som(ns)':'')+(rel.perdas.length?' · perdas: '+rel.perdas.length:'')}}finally{C.limparTemp(rel)}}
 const X=await F.abrir(buf);let v='';try{const vs=F.vistas(X);v=' · puppet "'+vs.nome+'" com '+vs.lista.length+' quadro(s)-chave'}catch(e){v=' · sem puppet principal reconhecido (importa como animação)'}return{st:'ok',det:'FLA/XFL lido ('+X.doc.getElementsByTagName('DOMTimeline').length+' linha(s) do tempo)'+v}}
/* ---------- Ollama: valida e cria uma animação editável (em projeto temporário; o seu só muda se você clicar) ---------- */
let ultimaIA=null;
async function testeOllama(){const base=N.ollamaBase();let tags;try{tags=await fetch(base+'/api/tags',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json()})}catch(e){return{st:'erro',det:'Ollama não respondeu em '+base+'. Abra o app Ollama no Ally e rode de novo.'}}
 const nomes=(tags.models||[]).map(x=>x.name),m=N.modeloOllama(nomes);if(!m)return{st:'erro',det:'Ollama está rodando, mas sem modelo. Instale um (ex.: no app Ollama, baixe "qwen2.5:3b").'};
 const casos=[['levanta os dois braços e fica feliz','bracosCima'],['pensa um pouco sobre o problema','pensar'],['abaixa a cabeça, triste','abaixarCabeca']];let validos=0,certos=0,msPrim=null,melhor=null;
 for(const[txt,pose]of casos){const r=await N.pedirPosesIA(txt,{base,modelo:m}).catch(e=>({erro:e.message,passos:[],ms:0}));if(msPrim==null)msPrim=r.ms;if(!r.erro&&r.passos.length){validos++;if(r.passos.some(p=>p.pose===pose))certos++;if(!melhor)melhor={txt,passos:r.passos}}}
 if(!melhor)return{st:'erro',det:'modelo '+m+' não devolveu passos válidos em '+casos.length+' tentativas. Tente um modelo maior (qwen2.5:7b) ou use "Entender" (regras offline).'};
 const P2=N.projeto(),c=P2.cenas[0],o=N.pessoa('IA');c.objetos.push(o);const r=N.aplicarPoses(o,melhor.passos,0,P2.fps),n=Object.keys(o.trilhas||{}).length;
 const volta=N.abrir(N.salvar(P2)),n2=Object.keys(volta.cenas[0].objetos[0].trilhas||{}).length,editavel=n>0&&n===n2&&r.chaves>0;
 ultimaIA=editavel?melhor:null;
 return{st:editavel&&validos>=2?'ok':'aviso',det:m+' · respostas válidas '+validos+'/'+casos.length+' · pose esperada '+certos+'/'+casos.length+' · 1ª resposta '+msPrim+' ms · animação de "'+melhor.txt+'": '+r.chaves+' chave(s), '+n+' trilha(s), salva e reaberta sem perda ('+(editavel?'editável':'NÃO editável')+')',
  fix:editavel?{rotulo:'Criar essa animação no meu projeto (nova cena)',fn:()=>{E.guardar();const P=E.P,c=N.cena('IA: '+melhor.txt.slice(0,24)),o=N.pessoa('IA');o.base.x=P.largura/2;o.base.y=P.altura*.7;c.objetos.push(o);c.duracao=P.fps*8;N.aplicarPoses(o,melhor.passos,0,P.fps);P.cenas.push(c);E.painel();E.aviso('Cena criada. Tudo editável; Ctrl+Z desfaz.',5000)}}:null}}
/* ---------- interface ---------- */
let painel=null;
function linha(id,nome){const tr=el('div');tr.style.cssText='border-bottom:1px solid #1e3a52;padding:7px 2px';const t=el('div');t.style.cssText='display:flex;gap:8px;align-items:center';const i=el('span','⏳'),n=el('b',nome),d=el('div');d.style.cssText='font-size:12.5px;color:#9fc;margin:3px 0 0 26px;white-space:pre-wrap';const bx=el('span');bx.style.marginLeft='auto';t.append(i,n,bx);tr.append(t,d);linhas.set(id,{tr,i,d,bx,res:null});return tr}
function mostrar(id,r){const l=linhas.get(id);l.res=r;l.i.textContent=ICO[r.st]||'•';l.d.textContent=r.det+(r.lista?'\n'+r.lista.join('\n'):'');l.bx.replaceChildren();if(r.fix){const b=el('button',r.fix.rotulo);b.style.cssText='padding:4px 8px';b.onclick=async()=>{b.disabled=true;try{await r.fix.fn()}catch(e){log.style.display='block';log.textContent+='\nERRO: '+e.message}b.disabled=false};l.bx.append(b)}}
let rodando=false;
async function executar(){if(rodando)return;rodando=true;try{for(const[id,,]of TESTES){const l=linhas.get(id);if(l){l.i.textContent='⏳';l.d.textContent='testando…'}}
 const res=[];for(const[id,nome,fn]of TESTES){let r;try{r=await fn()}catch(e){r={st:'erro',det:'exceção: '+e.message}}mostrar(id,r);res.push({id,nome,st:r.st,det:r.det,lista:r.lista||undefined});await esp(10)}
 rel={quando:new Date().toISOString(),navegador:navigator.userAgent,servidor:srv,resultados:res};const ruins=res.filter(x=>x.st==='erro').length,av=res.filter(x=>x.st==='aviso').length;
 if(painel)painel.querySelector('#diagResumo').textContent=ruins?ruins+' problema(s) a corrigir. Use os botões ao lado de cada item.':av?'Tudo funciona; '+av+' aviso(s) opcional(is).':'Tudo certo.';return rel}finally{rodando=false}}
function abrir(){if(painel){painel.style.display='flex';return}
 painel=el('div');painel.id='diagnostico';painel.style.cssText='position:fixed;inset:0;z-index:99997;background:#000c;display:flex;align-items:center;justify-content:center;font:14px system-ui';
 const c=el('div');c.style.cssText='background:#0d1b2a;color:#dfe;border:1px solid #2bd;border-radius:12px;padding:14px;width:min(760px,96vw);max-height:92vh;display:flex;flex-direction:column';
 const h=el('h3','🩺 Diagnóstico do Estúdio 2D');h.style.margin='0 0 4px';const rs=el('div','Rodando os testes…');rs.id='diagResumo';rs.style.cssText='margin:0 0 8px;color:#8fe';
 const corpo=el('div');corpo.style.cssText='overflow:auto;flex:1;min-height:120px';TESTES.forEach(([id,n])=>corpo.append(linha(id,n)));
 log=el('pre');log.style.cssText='display:none;max-height:150px;overflow:auto;background:#06101a;padding:6px;font-size:12px;margin:8px 0 0;white-space:pre-wrap';
 const bar=el('div');bar.style.cssText='display:flex;gap:6px;flex-wrap:wrap;margin-top:10px';const b=(t,f)=>{const x=el('button',t);x.onclick=f;bar.append(x);return x};
 b('▶ Rodar de novo',()=>executar());
 b('📋 Copiar relatório',async()=>{const t=JSON.stringify(rel||{},null,1);try{await navigator.clipboard.writeText(t);E.aviso('Relatório copiado.',3000)}catch(e){window.prompt('Copie o relatório:',t)}});
 b('💾 Salvar relatório',async()=>{if(!rel)return;const a=el('a',null,{href:URL.createObjectURL(new Blob([JSON.stringify(rel,null,1)],{type:'application/json'})),download:'diagnostico-estudio2d.json'});document.body.append(a);a.click();a.remove();try{const j=await api('/api/relatorio',{method:'POST',body:JSON.stringify(rel)});E.aviso('Salvo também em '+j.salvo,6000)}catch(e){}});
 b('Fechar',()=>{painel.style.display='none'});
 c.append(h,rs,corpo,log,bar);painel.append(c);document.body.append(painel);executar()}
const bt=el('button','🩺 Diagnóstico');bt.id='bDiag';bt.title='Testa FFDec, MP4/AAC, Ollama e seus FLA/SWF, e ajuda a corrigir';bt.onclick=abrir;const ref=document.getElementById('bDesemp');if(ref)ref.parentNode.insertBefore(bt,ref);else document.body.append(bt);
if(location.hash==='#diagnostico')setTimeout(abrir,600);
window.__diagnostico={abrir,executar,TESTES,get relatorio(){return rel},get ultimaIA(){return ultimaIA}};
})();
