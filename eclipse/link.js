/* Eclipse Link 1 (lado Mac). Protocolo compartilhado com o Astral 1.3:
   descoberta GET /hello -> pareamento ECDH P-256 com aprovação nos dois aparelhos ->
   sessão (HMAC) -> RPC criptografado (POST /rpc) + eventos criptografados (SSE /events). */
(()=>{
const PORT=8765,MDNS='eclipse-link.local',enc=new TextEncoder(),dec=new TextDecoder(),S=crypto.subtle;
const WORDS=['Lua','Sol','Cometa','Estrela','Nebulosa','Orbita','Aurora','Eclipse','Raposa','Lobo','Coruja','Falcao','Golfinho','Tigre','Panda','Lince','Cristal','Rubi','Safira','Jade','Ambar','Perola','Opala','Topazio','Trovao','Chuva','Vento','Neve','Brisa','Onda','Rio','Vulcao','Bussola','Mapa','Ancora','Farol','Ponte','Torre','Castelo','Portal','Violino','Piano','Tambor','Flauta','Harpa','Sino','Eco','Ritmo','Maca','Uva','Limao','Kiwi','Manga','Cereja','Coco','Figo','Pixel','Robo','Foguete','Satelite','Radar','Codigo','Chave','Escudo'];
const ICON_ALLY='<svg viewBox="0 0 24 24"><rect x="2" y="7" width="20" height="10" rx="5"/><path d="M7 10v4M5 12h4"/><circle cx="16" cy="11" r=".8"/><circle cx="18" cy="13" r=".8"/></svg>';
const ICON_PC='<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>';
const b64=buf=>{const a=new Uint8Array(buf);let s='';for(let i=0;i<a.length;i+=32768)s+=String.fromCharCode.apply(null,a.subarray(i,i+32768));return btoa(s)};
const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const hex=buf=>[...new Uint8Array(buf)].map(x=>x.toString(16).padStart(2,'0')).join('');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const tmo=ms=>{const c=new AbortController();setTimeout(()=>c.abort(),ms);return c.signal};
async function hmacRaw(keyBytes,msg){const k=await S.importKey('raw',keyBytes,{name:'HMAC',hash:'SHA-256'},false,['sign']);return S.sign('HMAC',k,enc.encode(msg))}
async function hmac(keyBytes,msg){return b64(await hmacRaw(keyBytes,msg))}
function same(a,b){if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0}

/* ---------- registro e estado ---------- */
const logLines=[];
function log(m){const l=new Date().toLocaleTimeString()+'  '+m;logLines.push(l);if(logLines.length>80)logLines.shift();const el=$('elkLog');if(el){el.textContent=logLines.slice(-30).join('\n');el.scrollTop=1e9}console.info('[Eclipse Link]',m)}
const status=(t,chip,cls)=>{$('elkStatus').textContent=t;if(chip){const c=$('elkChip');c.textContent=chip;c.className='elk-chip'+(cls?' '+cls:'')}};
const store={get devices(){try{return JSON.parse(localStorage.getItem('eclipse.link.devices')||'[]')}catch{return[]}},set devices(v){localStorage.setItem('eclipse.link.devices',JSON.stringify(v))},
 get name(){return localStorage.getItem('eclipse.link.name')||'MacBook (Eclipse)'},set name(v){localStorage.setItem('eclipse.link.name',v)},
 get auto(){return localStorage.getItem('eclipse.link.auto')!=='0'},set auto(v){localStorage.setItem('eclipse.link.auto',v?'1':'0')}};
const found=new Map(); // id -> {hello, addr}
let me=null,active=null,scanning=false;

/* ---------- identidade deste Mac (gerada e guardada internamente) ---------- */
function idb(){return new Promise((res,rej)=>{const r=indexedDB.open('eclipse-link',1);r.onupgradeneeded=()=>r.result.createObjectStore('keys');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
async function idbGet(k){const db=await idb();return new Promise((res,rej)=>{const q=db.transaction('keys').objectStore('keys').get(k);q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)})}
async function idbPut(k,v){const db=await idb();return new Promise((res,rej)=>{const t=db.transaction('keys','readwrite');t.objectStore('keys').put(v,k);t.oncomplete=()=>res();t.onerror=()=>rej(t.error)})}
async function identity(){
 if(me)return me;
 let rec=null;try{rec=await idbGet('me')}catch(e){log('IndexedDB indisponível: '+e.message)}
 if(!rec){
  const kp=await S.generateKey({name:'ECDH',namedCurve:'P-256'},false,['deriveBits']);
  rec={id:hex(crypto.getRandomValues(new Uint8Array(16))),priv:kp.privateKey,pub:b64(await S.exportKey('raw',kp.publicKey))};
  try{await idbPut('me',rec);log('Identidade deste Mac criada (chave privada não exportável).')}catch(e){log('Não foi possível guardar a identidade: '+e.message)}
 }
 return me=rec;
}
async function sharedKey(peerPub){
 const id=await identity();const pk=await S.importKey('raw',unb64(peerPub),{name:'ECDH',namedCurve:'P-256'},false,[]);
 return new Uint8Array(await S.digest('SHA-256',await S.deriveBits({name:'ECDH',public:pk},id.priv,256)));
}
// palavras = HMAC(K, sorteio do Mac | sorteio do Ally). O Mac entrega antes só o hash do sorteio dele, para um intermediário não poder testar chaves.
async function verifyWords(k,nE,nA){const h=new Uint8Array(await hmacRaw(k,'sas|'+nE+'|'+nA));return WORDS[h[0]%64]+' · '+WORDS[h[1]%64]+' · '+WORDS[h[2]%64]}

/* ---------- descoberta ---------- */
async function probe(addr,ms=1500){
 try{const n=hex(crypto.getRandomValues(new Uint8Array(16))),r=await fetch('http://'+addr+':'+PORT+'/hello?n='+n,{cache:'no-store',signal:tmo(ms)});if(!r.ok)return null;let h=await r.json();
  if(h.app!=='Astral'||h.proto!==1)return null;const at=/^\d+(\.\d+){3}$/.test(h.ip||'')?h.ip:addr;
  // o Ally só diz quem é a quem já foi pareado, por uma marca que muda a cada consulta
  if(Array.isArray(h.tags))for(const d of store.devices)if(h.tags.includes(await hmac(await keyOf(d.pub),'astral-hello|'+n))){h={...h,id:d.id,pub:d.pub,name:d.name,type:d.type,host:d.host,known:true};hiddenAt.delete(at);return{hello:h,addr:at,via:addr}}
  if(!h.id||!h.pub){hiddenAt.add(at);return null}hiddenAt.delete(at);return{hello:h,addr:at,via:addr}}catch{return null}
}
const hiddenAt=new Set(),keys=new Map();async function keyOf(pub){if(!keys.has(pub))keys.set(pub,await sharedKey(pub));return keys.get(pub)}
function remember(hit){if(!hit)return;const old=found.get(hit.hello.id);found.set(hit.hello.id,hit);
 const devs=store.devices,d=devs.find(x=>x.id===hit.hello.id);
 if(d&&/^\d/.test(hit.addr)&&d.lastAddr!==hit.addr){if(d.lastAddr)log('Novo endereço detectado para '+d.name+': '+hit.addr);d.lastAddr=hit.addr;d.addrs=[hit.addr,...(d.addrs||[]).filter(a=>a!==hit.addr)].slice(0,4);d.host=hit.hello.host;store.devices=devs}
 if(!old)render()}
function knownAddrs(){const s=new Set([MDNS]);for(const d of store.devices){if(d.lastAddr)s.add(d.lastAddr);for(const a of d.addrs||[])s.add(a);if(d.host)s.add(d.host)}return[...s]}
async function scan(deep){
 if(scanning)return;scanning=true;$('elkRadar').classList.add('on');$('elkRadarText').textContent=deep?'Busca completa na rede local…':'Procurando na rede local';
 try{
  await Promise.all(knownAddrs().map(a=>probe(a).then(remember)));
  if(deep||found.size===0){
   const subnets=new Set();for(const d of store.devices){const m=/^(\d+\.\d+\.\d+)\.\d+$/.exec(d.lastAddr||'');if(m)subnets.add(m[1])}
   if(deep||subnets.size===0)['192.168.15','192.168.0','192.168.1','192.168.2','192.168.100','10.0.0','10.0.1','172.16.0'].forEach(x=>subnets.add(x));
   const targets=[];for(const n of subnets)for(let i=1;i<255;i++)targets.push(n+'.'+i);
   let done=0;const worker=async()=>{while(targets.length){const a=targets.shift();remember(await probe(a,900));done++;if(done%40===0)$('elkRadarText').textContent='Busca completa: '+done+' endereços verificados'}};
   await Promise.all(Array.from({length:48},worker));
  }
 }finally{scanning=false;$('elkRadar').classList.toggle('on',false);$('elkRadarText').textContent=found.size?found.size+' dispositivo(s) encontrado(s)':'Nenhum Astral encontrado';render();
  if(found.size&&!active&&$('elkSheet').hidden)status('Escolha um dispositivo e toque em Conectar.','PRONTO','off');
  if(!found.size&&!active&&hiddenAt.size)status('Há um Astral em '+[...hiddenAt].join(', ')+', mas ele não aceita novos dispositivos agora. No Ally, marque “Aceitar novos dispositivos” e procure de novo.','PAREAMENTO DESLIGADO','off');
  else if(!found.size&&!active)status('Nenhum Astral encontrado. Abra o Astral 1.3 no Ally (mesma rede Wi-Fi) e toque em Procurar de novo. Se o macOS perguntar, permita o acesso à Rede Local.','NADA ENCONTRADO','off')}
}

/* ---------- interface ---------- */
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function render(){
 const box=$('elkDevices'),trusted=store.devices,ids=new Set([...found.keys(),...trusted.map(d=>d.id)]);box.replaceChildren();
 for(const id of ids){const hit=found.get(id),t=trusted.find(d=>d.id===id),h=hit?hit.hello:t;const live=active&&active.id===id&&active.ready;
  const el=document.createElement('div');el.className='elk-dev'+(live?' live':'');
  const state=live?'<span class="elk-chip">CONECTADO</span>':t?'<span class="elk-chip'+(hit?'':' off')+'">'+(hit?'CONFIÁVEL':'FORA DE ALCANCE')+'</span>':'<span class="elk-chip off">NOVO</span>';
  el.innerHTML='<header><div class="elk-ico">'+(/ally/i.test(h.type||'')?ICON_ALLY:ICON_PC)+'</div><div><strong>'+esc(h.name)+'</strong><small>'+esc(h.type||'')+'</small></div></header>'+state+'<small>'+(hit?esc(hit.addr===MDNS?MDNS:hit.addr):'Último endereço: '+esc(t.lastAddr||'—'))+'</small>';
  const b=document.createElement('button');b.className=live?'':'primary';b.textContent=live?'Desconectar':active&&active.id===id?'Conectando…':t?'Conectar':'Parear e conectar';b.disabled=!live&&!!active&&active.id===id;
  b.onclick=()=>live?disconnect(true):connect(id,true);el.append(b);box.append(el)}
 const ul=$('elkTrusted');ul.replaceChildren();
 if(!trusted.length)ul.innerHTML='<li><small>Nenhum dispositivo confiável ainda.</small></li>';
 for(const d of trusted){const li=document.createElement('li');li.innerHTML='<span>'+esc(d.name)+' <small>· '+esc(d.type)+' · desde '+esc((d.since||'').slice(0,10))+'</small></span>';const x=document.createElement('button');x.textContent='Esquecer';x.style.flex='none';x.onclick=()=>forget(d.id);li.append(x);ul.append(li)}
}
function sheet(html){const s=$('elkSheet');if(!html){s.hidden=true;s.replaceChildren();return s}s.innerHTML=html;s.hidden=false;return s}

/* ---------- pareamento (aprovação nos dois aparelhos, sem códigos) ---------- */
async function pair(hit){
 const h=hit.hello,id=await identity(),k=await sharedKey(h.pub),nE=b64(crypto.getRandomValues(new Uint8Array(16)));
 const why=(j,r)=>Error({denied:'Pareamento recusado no Ally.',pairing_off:'O Astral não está aceitando novos dispositivos. No Ally, marque “Aceitar novos dispositivos” e tente de novo.',pausado_no_ally:'As conexões estão interrompidas no Ally. No Astral, toque em “Retomar conexões”.',ocupado:'Já há um pedido aberto no Ally.',muitas_recusas:'Muitas recusas seguidas. Aguarde 5 minutos.',muitas_tentativas:'Muitas tentativas seguidas. Aguarde 1 minuto.',compromisso_invalido:'A verificação expirou. Tente parear de novo.',not_found:'Atualize o Astral no Ally para a versão 1.3.'}[j.error]||('Erro no pareamento (HTTP '+r.status+').'));
 const post=(path,body,ms)=>fetch('http://'+hit.addr+':'+PORT+path,{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify(body),signal:tmo(ms)}).catch(e=>{throw Error(e.name==='AbortError'||e.name==='TimeoutError'?'O Ally não respondeu a tempo.':'Falha de rede durante o pareamento.')});
 const g=await post('/pair/begin',{id:id.id,pub:id.pub,commit:b64(await S.digest('SHA-256',enc.encode('eclipse-pair|'+nE+'|'+id.pub)))},8000),gj=await g.json().catch(()=>({}));
 if(!g.ok||!gj.n)throw why(gj,g);const words=await verifyWords(k,nE,gj.n);
 sheet('<strong>Aprove no '+esc(h.name)+'</strong><p>Uma janela do Astral apareceu no Ally. Confira se ela mostra estas mesmas palavras e toque em <b>Permitir</b>:</p><div class="elk-words">'+esc(words)+'</div><small>Aguardando aprovação (até 60 s)…</small>');
 status('Aguardando aprovação no '+h.name+'…','PAREANDO');log('Pedido de pareamento enviado a '+h.name+'.');
 const r=await post('/pair',{id:id.id,name:store.name,type:'Mac',pub:id.pub,n:nE},75000);
 const j=await r.json().catch(()=>({}));
 if(!r.ok)throw why(j,r);
 if(!same(j.proof,await hmac(k,'astral-pair|'+id.id)))throw Error('O Ally não comprovou a identidade. Pareamento cancelado por segurança.');
 const ok=await new Promise(res=>{const s=sheet('<strong>O '+esc(h.name)+' aprovou</strong><p>As palavras eram <b>'+esc(words)+'</b>? Confirme neste Mac para concluir.</p><div class="row"><button class="primary" id="elkPairYes">Confirmar pareamento</button><button id="elkPairNo">Cancelar</button></div>');
  $('elkPairYes').onclick=()=>res(true);$('elkPairNo').onclick=()=>res(false)});
 sheet(null);if(!ok)throw Error('Pareamento cancelado neste Mac.');
 const c=await fetch('http://'+hit.addr+':'+PORT+'/pair/confirm',{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify({id:id.id,mac:await hmac(k,'eclipse-confirm|'+h.id)}),signal:tmo(8000)});
 if(!c.ok)throw Error('O Ally não registrou a confirmação (HTTP '+c.status+').');
 const devs=store.devices.filter(d=>d.id!==h.id);devs.push({id:h.id,name:h.name,type:h.type,pub:h.pub,host:h.host,lastAddr:hit.addr===MDNS?'':hit.addr,since:new Date().toISOString()});store.devices=devs;
 log('Pareado com '+h.name+'.');render();
}

/* ---------- sessão segura ---------- */
class LinkSession{
 constructor(dev,addr){this.dev=dev;this.id=dev.id;this.addr=addr;this.out=0;this.inLast=0;this.ready=false;this.queue=Promise.resolve();this.closed=false;this.frameN=0;this.evN=0;this.errors=0;this.seen=Date.now()}
 base(){return'http://'+this.addr+':'+PORT}
 async open(){
  let k=await sharedKey(this.dev.pub);const eph=await S.generateKey({name:'ECDH',namedCurve:'P-256'},false,['deriveBits']),nE=b64(crypto.getRandomValues(new Uint8Array(16)));
  // a prova da chave vai no próprio pedido: quem só conhece a identificação deste Mac não abre nada no Ally
  const id=(await identity()).id,e=b64(await S.exportKey('raw',eph.publicKey)),r=await fetch(this.base()+'/session',{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify({id,n:nE,e,a:await hmac(k,'eclipse-session|'+id+'|'+nE+'|'+e)}),signal:tmo(6000)});
  if(r.status===403)throw Object.assign(Error('O Ally não reconhece mais este Mac. Toque em Conectar para parear de novo.'),{unpaired:true});
  if(r.status===400)throw Error('Versões diferentes: use o Eclipse 0.11 com o Astral 1.3.');
  if(r.status===423)throw Object.assign(Error('As conexões foram interrompidas no Ally. O Eclipse volta sozinho quando você liberar no Astral.'),{held:true});
  if(!r.ok)throw Error('Sessão recusada (HTTP '+r.status+').');
  const j=await r.json();if(!j.e)throw Error('Atualize o Astral para a versão 1.3.');
  // chaves novas a cada conexão: K = SHA-256(chave de pareamento || ECDH efêmero)
  const pk=await S.importKey('raw',unb64(j.e),{name:'ECDH',namedCurve:'P-256'},false,[]),z=new Uint8Array(await S.digest('SHA-256',await S.deriveBits({name:'ECDH',public:pk},eph.privateKey,256))),mix=new Uint8Array(64);mix.set(k);mix.set(z,32);k=new Uint8Array(await S.digest('SHA-256',mix));
  this.encKey=await S.importKey('raw',await hmacRaw(k,'enc|'+nE+'|'+j.n),{name:'AES-CBC'},false,['encrypt','decrypt']);
  this.macBytes=new Uint8Array(await hmacRaw(k,'mac|'+nE+'|'+j.n));
  this.macKey=await S.importKey('raw',this.macBytes,{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
  if(!same(j.proof,await this.mac('astral|'+j.sid)))throw Error('O Ally não comprovou a identidade da sessão.');
  this.sid=j.sid;
  await this.listen();
  this.seen=Date.now();this.ready=true;this.pinger=setInterval(()=>this.rpc('ping').catch(e=>this.fail('sem resposta ('+e.message+')')),20000);
 }
 /** Cada abertura do canal leva um número novo: um pedido copiado da rede não serve de novo. */
 async listen(){
  const n=++this.evN,p=await this.mac('events|'+this.sid+'|'+n);if(this.closed)throw Error('sessão encerrada');
  const es=this.es=new EventSource(this.base()+'/events?sid='+this.sid+'&k='+n+'&p='+encodeURIComponent(p));
  return new Promise((res,rej)=>{let opened=false;const t=setTimeout(()=>{if(!opened){es.close();rej(Error('Canal de eventos não abriu.'))}},6000);
   es.onopen=()=>{opened=true;clearTimeout(t);res()};es.onmessage=e=>{this.errors=0;this.onEvent(e.data)};
   es.onerror=()=>{es.close();clearTimeout(t);if(!opened)rej(Error('Canal de eventos indisponível.'));else if(!this.closed&&this.es===es)this.relisten()}})
 }
 async relisten(){while(!this.closed){if(++this.errors>3){this.fail('canal de eventos caiu');return}await wait(400*this.errors);try{await this.listen();return}catch{}}}
 async mac(m){return b64(await S.sign('HMAC',this.macKey,enc.encode(m)))}
 async seal(dir,c,obj){const iv=crypto.getRandomValues(new Uint8Array(16));const d=b64(await S.encrypt({name:'AES-CBC',iv},this.encKey,enc.encode(JSON.stringify(obj))));const ivB=b64(iv);return JSON.stringify({c,iv:ivB,d,m:await this.mac(dir+'|'+c+'|'+ivB+'|'+d)})}
 async unseal(dir,env){if(!same(env.m,await this.mac(dir+'|'+env.c+'|'+env.iv+'|'+env.d)))throw Error('Mensagem com autenticação inválida descartada.');return JSON.parse(dec.decode(await S.decrypt({name:'AES-CBC',iv:unb64(env.iv)},this.encKey,unb64(env.d))))}
 async unsealBin(label,buf){const a=new Uint8Array(buf),n=a.length-32,l=enc.encode(label+'|'),m=new Uint8Array(l.length+n);m.set(l);m.set(a.subarray(0,n),l.length);
  if(!await S.verify('HMAC',this.macKey,a.subarray(n),m))throw Error('Quadro com autenticação inválida descartado.');return new Uint8Array(await S.decrypt({name:'AES-CBC',iv:a.subarray(0,16)},this.encKey,a.subarray(16,n)))}
 async blob(id){const p=await this.mac('blob|'+this.sid+'|'+id),r=await fetch(this.base()+'/blob?sid='+this.sid+'&id='+id+'&p='+encodeURIComponent(p),{cache:'no-store',signal:tmo(60000)});if(!r.ok)throw Error('HTTP '+r.status);return this.unsealBin('B|'+id,await r.arrayBuffer())}
 rpc(t,data={},ms=15000){ // fila: o contador anti-replay exige ordem
  const run=async()=>{if(this.closed)throw Error('sessão encerrada');const c=++this.out;
   const r=await fetch(this.base()+'/rpc?sid='+this.sid,{method:'POST',headers:{'Content-Type':'text/plain'},body:await this.seal('E',c,{...data,t}),signal:tmo(ms)});
   if(r.status===401){this.fail('sessão expirou');throw Error('sessão expirou')}
   if(!r.ok)throw Error('HTTP '+r.status);const env=await r.json();if(env.c!==c)throw Error('resposta fora de ordem');return this.unseal('R'+c,env)};
  const p=this.queue.then(run,run);this.queue=p.catch(()=>{});return p}
 async onEvent(raw){try{const env=JSON.parse(raw);if(!(env.c>this.inLast))return;const m=await this.unseal('A',env);this.inLast=env.c;handleEvent(this,m)}catch(e){log(e.message)}}
 close(){this.closed=true;this.ready=false;clearInterval(this.pinger);if(this.es)this.es.close()}
 fail(why){if(this.closed)return;log('Conexão com '+this.dev.name+' perdida: '+why+'.');const screen=!!viewing;this.close();if(active===this){active=null;lost={id:this.id,since,at:Date.now(),screen};onDisconnected(this.dev,true)}}
}

/* ---------- conectar, reconectar, desconectar ---------- */
let pendingDev=null,reconnectTimer=null,reconnectTry=0,manualStop=new Set();
async function locate(dev){
 const cands=[...new Set([found.get(dev.id)?.addr,dev.lastAddr,...(dev.addrs||[]),dev.host,MDNS].filter(Boolean))];
 const ok=x=>x&&x.hello.id===dev.id?x:Promise.reject();
 try{const hit=await Promise.any(cands.map(a=>probe(a,2500).then(ok)));remember(hit);return hit}catch{}
 const m=/^(\d+\.\d+\.\d+)\.\d+$/.exec(dev.lastAddr||'');
 if(m){const list=[];for(let i=1;i<255;i++)list.push(m[1]+'.'+i);let hit=null;
  const w=async()=>{while(list.length&&!hit){const h=await probe(list.shift(),900);if(h&&h.hello.id===dev.id)hit=h}};await Promise.all(Array.from({length:32},w));if(hit){remember(hit);return hit}}
 return null;
}
let lost=null; // guarda o que retomar depois de uma queda
async function connect(id,manual){
 if(active&&active.id===id)return;if(active)await disconnect(true);pendingDev=null;
 manualStop.delete(id);clearTimeout(reconnectTimer);
 let dev=store.devices.find(d=>d.id===id);let hit=found.get(id);
 try{
  if(dev&&dev.revoked){if(!manual){status(dev.name+' pede novo pareamento. Toque em Conectar.','PAREAR DE NOVO','off');return}
   // só depois de um toque seu, e com as palavras de novo, este Mac volta a confiar no aparelho
   const h=await locate(dev)||hit;if(!h||!h.hello.pub)throw Error(dev.name+' não foi encontrado. No Ally, marque “Aceitar novos dispositivos” e tente de novo.');
   if(h.hello.known){const l=store.devices;delete l.find(d=>d.id===id).revoked;store.devices=l}else await pair(h); // o Ally provou agora que ainda conhece este Mac: a recusa anterior não veio dele ou já passou
   dev=store.devices.find(d=>d.id===id)}
  if(!dev){if(!hit)throw Error('Dispositivo fora de alcance.');await pair(hit);dev=store.devices.find(d=>d.id===id)}
  status('Conectando a '+dev.name+'…','CONECTANDO');
  hit=await locate(dev);if(!hit)throw Error(dev.name+' não foi encontrado na rede. O Astral está aberto?');
  if(hit.hello.pub!==dev.pub)throw Error('A identidade de '+dev.name+' mudou (Astral reinstalado?). Esqueça o dispositivo e pareie de novo.');
  const s=new LinkSession(dev,hit.addr);active=s;render();
  await s.open();reconnectTry=0;since=lost&&lost.id===id&&Date.now()-lost.at<600000?lost.since:Date.now();
  const resume=lost&&lost.id===id&&lost.screen;lost=null;{const l=store.devices,x=l.find(d=>d.id===id);if(x){x.used=Date.now();store.devices=l}}
  status('Conectado a '+dev.name+' por canal criptografado.','CONECTADO');log('Sessão segura aberta com '+dev.name+' ('+hit.addr+').');
  $('elkPanel').hidden=false;$('elkPanelTitle').textContent=dev.name+' · '+dev.type;render();
  await s.rpc('metrics.sub',{on:true});if(resume)s.rpc('screen.request',{resume:true}).then(r=>{if(!r.ok)status('A autorização da tela expirou. Peça de novo quando quiser.','CONECTADO')}).catch(()=>{});
 }catch(e){
  if(active&&active.id===id){active.close();active=null}
  sheet(null);log(e.message);status(e.message,'ERRO','warn');render();
  if(e.unpaired){const l=store.devices,x=l.find(d=>d.id===id);if(x){x.revoked=true;store.devices=l}render()} // a resposta não é autenticada: guarda o pareamento e espera a sua decisão
  else if(dev&&e.held){status(e.message,'PAUSADO NO ALLY','off');if(store.auto){clearTimeout(reconnectTimer);pendingDev=dev;reconnectTimer=setTimeout(()=>connect(dev.id,false),10000)}}
  else if(dev&&!manual)scheduleReconnect(dev);
 }
}
function scheduleReconnect(dev){
 if(!store.auto||manualStop.has(dev.id))return;clearTimeout(reconnectTimer);pendingDev=dev;
 const delay=Math.min(15000,1000*2**Math.min(reconnectTry++,4));status('Reconectando a '+dev.name+' em '+Math.round(delay/1000)+' s…','RECONECTANDO','off');
 reconnectTimer=setTimeout(()=>connect(dev.id,false),delay);
}
function onDisconnected(dev,unexpected){window.eclipseHistory?.flush();$('elkPanel').hidden=true;stopScreenUi();render();if(unexpected)scheduleReconnect(dev);else status('Desconectado de '+dev.name+'.','DESCONECTADO','off')}
async function disconnect(manual){const s=active;if(!s)return;if(manual)manualStop.add(s.id);clearTimeout(reconnectTimer);try{await s.rpc('session.close',{},3000)}catch{}s.close();active=null;onDisconnected(s.dev,false)}
async function forget(id){const d=store.devices.find(x=>x.id===id);if(!d)return;
 if(!confirmInline('forget:'+id,'Clique em Esquecer de novo para remover '+d.name+' dos dispositivos confiáveis.',$('elkStatus')))return;
 if(active&&active.id===id){try{await active.rpc('device.forget',{},3000)}catch{}active.close();active=null;onDisconnected(d,false)}
 store.devices=store.devices.filter(x=>x.id!==id);log(d.name+' removido dos confiáveis.');render()}

/* ---------- eventos vindos do Ally ---------- */
const n1=(v,s='')=>v==null?'–':v.toFixed(v>=100?0:1)+s;
let since=0;
const dur=ms=>{const s=Math.floor(ms/1000),h=Math.floor(s/3600),m=Math.floor(s/60)%60;return h?h+' h '+m+' min':m?m+' min':s+' s'};
setInterval(()=>{if(active&&active.ready){$('elkSince').textContent='Monitorando há '+dur(Date.now()-since)+', sem limite de duração.';
 if(Date.now()-active.seen>45000)active.fail('canal de eventos parado')}},5000);
// o Mac dormiu: confere a conexão na hora em vez de esperar o tempo esgotar
let tick=Date.now();setInterval(()=>{const gap=Date.now()-tick;tick=Date.now();if(gap<20000)return;log('Este Mac ficou parado por '+Math.round(gap/1000)+' s. Conferindo a conexão.');
 if(active&&active.ready){const s=active;s.rpc('ping',{},4000).catch(()=>s.fail('o Mac estava suspenso'))}else wake()},3000);
function handleEvent(s,m){
 s.seen=Date.now();
 switch(m.t){
  case'hello':{const l=store.devices,x=l.find(d=>d.id===s.id);if(x&&m.host){x.name=m.name;x.type=m.type;x.host=m.host;store.devices=l}}log('Canal de eventos ativo ('+m.name+', Astral '+m.ver+').');break;
  case'session.bye':if(m.reason!=='encerrada pelo Mac'&&m.reason!=='substituida')s.fail(m.reason);break;
  case'permissions':s.aiOk=false;s.aiWait?.(false);if(sending)sending.cancel=true;for(const f of pendingOffers.values())f(false);pendingOffers.clear();stopScreenUi();log('Permissões revogadas no Ally.');status('As permissões de tela, imagem e arquivos foram revogadas no Ally.','CONECTADO');break;
  case'metrics':{
   const g=m.game,k=g?m.meter:null;
   $('elkCpu').textContent=n1(m.cpu,'%');$('elkRam').textContent=n1(m.ram,'%');$('elkRamTotal').textContent=m.ram_total_gb?'de '+m.ram_total_gb+' GB':'';
   $('elkGpu').textContent=n1(m.gpu,'%');$('elkTemp').textContent=n1(m.temp,' °C');$('elkTempNote').textContent=m.temp_note||'';
   $('elkBat').textContent=m.bat==null?'–':m.bat+'%'+(m.charging?' ⚡':'');
   $('elkGame').textContent=g?(g.hung?'Travado':'Aberto'):'Fechado';$('elkGameNote').textContent=g?'CPU '+g.cpu+'% · '+g.ram_mb+' MB':'';
   $('elkFps').textContent=k?n1(k.fps):'–';$('elkFpsNote').textContent=k?[k.fps_low1!=null?'1% piores: '+n1(k.fps_low1):'',k.shader==='desligado'?'shader desligado':k.shader].filter(Boolean).join(' · '):g?'instale o medidor pelo Astral':'';
   $('elkFt').textContent=k?n1(k.frame_p50,' ms'):'–';$('elkFtNote').textContent=k&&k.frame_p99!=null?'1% pior: '+n1(k.frame_p99,' ms'):'';
   $('elkVram').textContent=m.vram==null?'–':(m.vram/1024).toFixed(1)+' GB';$('elkVramNote').textContent=m.vram_total?'de '+(m.vram_total/1024).toFixed(0)+' GB'+(g?.vram_mb?' · jogo '+(g.vram_mb/1024).toFixed(1):''):'';
   $('elkSelf').textContent=m.self?n1(m.self.cpu,'%'):'–';$('elkSelfNote').textContent=m.self?'CPU · '+m.self.ram_mb+' MB'+(m.self.screen?' · com tela':''):'';
   $('elkTps').textContent=k?n1(k.tps):'–';$('elkTpsNote').textContent=k?(k.tps==null?'sem mundo local ou pausado':k.mspt!=null?n1(k.mspt,' ms por tick'):''):'';
   $('elkMode').textContent=(m.mode==='jogo'?'Modo jogo: leituras':'Leituras')+' a cada '+m.interval/1000+' s.';
   const sample={time:new Date().toISOString(),cpu:m.cpu,ram:m.ram,gpu:m.gpu,temp:m.temp,battery:m.bat,source:'eclipse-link',device:s.dev.name,behind:m.behind,vram:m.vram,vram_total:m.vram_total,charging:m.charging,self:m.self,meter:k,game:g?{pid:g.pid,ram_mb:g.ram_mb,cpu_percent:g.cpu,gpu:g.gpu,vram_mb:g.vram_mb,hung:g.hung}:null};
   $('liveCpu').textContent=n1(m.cpu,'%');$('liveRam').textContent=n1(m.ram,'%');bridgeSamples.push(sample);if(bridgeSamples.length>3600)bridgeSamples.shift();$('liveCount').textContent=bridgeSamples.length;
   $('gameMetrics').textContent=g?'Minecraft '+(g.hung?'TRAVADO':'detectado')+' • PID '+g.pid+' • RAM '+g.ram_mb+' MB • CPU '+g.cpu+'%':'Minecraft não detectado no Ally';drawPerf();
   window.eclipseHistory?.add(sample);break}
  case'game':{const t={started:'Minecraft aberto no Ally. Modo jogo ativado.',stopped:'Minecraft fechado no Ally.',hung:'O Minecraft parou de responder no Ally.',recovered:'O Minecraft voltou a responder.'}[m.state];if(t){log(t);status(t,'CONECTADO')}break}
  case'screen.state':
   if(m.state==='granted')startScreen(s);
   else{stopScreenUi();const t=m.state==='denied'?'Transmissão recusada no Ally.':'Transmissão encerrada'+(m.reason?' ('+m.reason+')':'')+'.';log(t);status(t,'CONECTADO')}break;
  case'screen.ai':s.aiOk=m.state==='granted';s.aiWait?.(s.aiOk);break;
  case'file.answer':{const p=pendingOffers.get(m.batch);if(p){pendingOffers.delete(m.batch);p(m.ok)}break}
  case'image.done':window.eclipseImages?.done(s,m);break;
  case'work.result':case'work.out':case'work.job':case'work.asking':case'ai.done':case'proc':case'proc.state':window.eclipseRemote?.(s,m);break;
 }
}

/* ---------- tela: o Mac pede cada quadro, então a rede e o jogo ditam o ritmo ---------- */
let viewing=null;const canvas=$('elkScreen'),ctx2d=canvas.getContext('2d',{alpha:false});
async function drawJpeg(bytes,w,h){
 let img;
 if(window.createImageBitmap)try{img=await createImageBitmap(new Blob([bytes],{type:'image/jpeg'}))}catch{}
 if(!img){img=new Image();img.src='data:image/jpeg;base64,'+b64(bytes);await img.decode()}
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
 ctx2d.drawImage(img,0,0);img.close?.();canvas.dataset.live='1';
}
async function startScreen(s){
 if(viewing)return;const run=viewing={s};
 $('elkScreenBox').hidden=false;$('elkScreenBtn').textContent='Parar transmissão';log('Transmissão de tela autorizada.');document.body.dataset.watching='1';
 let net=-1,count=0,mark=performance.now(),fps=0,lag=0,bytes=0,kbs=0,errors=0;
 await s.rpc('screen.config',{preset:$('elkQuality').value}).catch(()=>{});
 while(viewing===run&&!s.closed){
  if(document.hidden)await wait(5000);
  const n=++s.frameN,t0=performance.now(),r=Math.round(net);
  try{
   const p=await s.mac('frame|'+s.sid+'|'+n+'|'+r);
   const res=await fetch(s.base()+'/frame?sid='+s.sid+'&n='+n+'&r='+r+'&p='+encodeURIComponent(p),{cache:'no-store',signal:tmo(8000)});
   if(res.status===403)break;if(!res.ok)throw Error('HTTP '+res.status);
   const raw=await res.arrayBuffer(),total=performance.now()-t0;
   const d=await s.unsealBin('F|'+n,raw),len=new DataView(d.buffer,d.byteOffset).getUint32(0),m=JSON.parse(dec.decode(d.subarray(4,4+len)));errors=0;
   if(viewing!==run)break;
   if(!m.same){net=Math.max(0,total-m.srv);await drawJpeg(d.subarray(4+len),m.w,m.h);count++;bytes+=raw.byteLength;lag=m.cap+(performance.now()-t0-m.srv)}
   const now=performance.now();if(now-mark>=1000){fps=count*1000/(now-mark);kbs=bytes/1024/((now-mark)/1000);count=0;bytes=0;mark=now}
   $('elkScreenInfo').textContent=m.locked?'A tela do Ally está bloqueada. Desbloqueie para continuar.':m.black?'A imagem chegou toda preta. Se o jogo estiver em tela cheia exclusiva, use “tela cheia sem bordas”.':
    (m.same&&fps<.5?'Tela parada: nada a reenviar. ':'')+m.w+'×'+m.h+' · '+fps.toFixed(0)+' quadros/s · atraso ~'+Math.round(lag)+' ms · '+(kbs/1024*8).toFixed(1)+' Mbit/s'+(m.busy?' · reduzida: o jogo está usando muita CPU':m.game?' · modo jogo':'');
  }catch(e){if(s.closed||viewing!==run)break;if(++errors>=5){log('Transmissão interrompida: '+e.message);break}await wait(300*errors)}
 }
 if(viewing===run){s.resumeScreen=s.closed;stopScreenUi()}
}
function stopScreenUi(){viewing=null;delete canvas.dataset.live;delete document.body.dataset.watching;$('elkScreenBox').hidden=true;canvas.width=canvas.width;$('elkScreenBtn').textContent='Ver a tela do Ally'}
$('elkQuality').onchange=e=>{localStorage.setItem('eclipse.link.quality',e.target.value);if(active&&viewing)active.rpc('screen.config',{preset:e.target.value}).catch(()=>{})};
{const q=localStorage.getItem('eclipse.link.quality');if(q)$('elkQuality').value=q;if(!$('elkQuality').value)$('elkQuality').value='auto'}
$('elkScreenFull').onclick=()=>{const b=$('elkScreenBox');b.classList.toggle('wide');$('elkScreenFull').textContent=b.classList.contains('wide')?'Reduzir':'Ampliar'};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('elkScreenBox').classList.contains('wide'))$('elkScreenFull').click()});
$('elkScreenBtn').onclick=async()=>{const s=active;if(!s)return;
 if(viewing){stopScreenUi();s.rpc('screen.stop').catch(()=>{});return}
 try{const r=await s.rpc('screen.request');if(r.state==='asking')status('Aprove o pedido na janela do Astral, no Ally.','CONECTADO');else if(!r.ok)status('Não foi possível pedir a tela: '+r.error,'CONECTADO')}catch(e){status('Falha ao pedir a tela: '+e.message,'ERRO','warn')}};
/** Autorização própria, dada no Ally, para a Astra analisar imagens. */
async function authorizeAi(){
 const s=active;if(!s||!viewing)throw Error('Comece a transmissão da tela em Dispositivos. Ela é necessária para autorizar a análise.');
 if(!s.aiOk){const r=await s.rpc('screen.ai');if(!r.ok)throw Error('Já há um pedido aberto no Ally.');
  if(r.state==='granted')s.aiOk=true;else{status('Autorize a análise na janela do Astral, no Ally.','CONECTADO');
   const ok=await new Promise(res=>{s.aiWait=res;setTimeout(()=>res(false),50000)});s.aiWait=null;if(!ok)throw Error('A análise de imagens não foi autorizada no Ally.')}}
}
/** Quadro atual (JPEG em data URI), ou null sem transmissão. Fica neste Mac. */
function frame(){
 if(!viewing||canvas.width<32||!canvas.dataset.live)return null;
 const c=document.createElement('canvas'),k=Math.min(1,1280/canvas.width);c.width=canvas.width*k;c.height=canvas.height*k;c.getContext('2d').drawImage(canvas,0,0,c.width,c.height);
 return c.toDataURL('image/jpeg',.85);
}

/* ---------- diagnóstico e arquivos ---------- */
$('elkDiag').onclick=async()=>{if(!active)return;try{const r=await active.rpc('diag.get');
 $('elkReport').hidden=false;$('elkReportText').value=JSON.stringify({gerado:new Date().toISOString(),mac:{eclipse:'0.11.0',nome:store.name,registro:logLines.slice(-40)},ally:r.report,historico:await window.eclipseHistory?.summary()},null,2);log('Relatório recebido do Ally.')}catch(e){log('Relatório falhou: '+e.message)}};
$('elkReportCopy').onclick=async()=>{const t=$('elkReportText');try{await navigator.clipboard.writeText(t.value);$('elkReportCopy').textContent='Copiado'}catch{t.select();$('elkReportCopy').textContent='Selecionado: use ⌘C'}setTimeout(()=>$('elkReportCopy').textContent='Copiar relatório',2500)};
$('elkDisconnect').onclick=()=>disconnect(true);
const pendingOffers=new Map();let sending=null;
/** Repete a chamada depois de uma queda, na nova sessão do mesmo dispositivo. */
async function resilient(id,t,data,ms,job){
 for(const end=Date.now()+540000;;){
  if(job.cancel)throw Error('cancelado');
  if(active&&active.id===id&&active.ready)try{return await active.rpc(t,data,ms)}catch(e){log('Envio aguardando a conexão voltar ('+e.message+').')}
  if(Date.now()>end)throw Error('a conexão não voltou a tempo');
  $('elkFileStatus').textContent='Conexão interrompida. O envio continua quando ela voltar.';await wait(1000);
 }
}
async function sendFiles(list){
 const files=[...list].filter(f=>f&&f.size>=0),s=active,st=$('elkFileStatus'),bar=$('elkBar');
 if(!files.length)return;if(!s||!s.ready){st.textContent='Conecte-se a um dispositivo primeiro.';return}
 if(sending){st.textContent='Espere o envio atual terminar.';return}
 if(files.length>20){st.textContent='Envie no máximo 20 arquivos por vez.';return}
 const job=sending={},total=files.reduce((a,f)=>a+f.size,0);let sent=0,left=[];
 try{
  for(const f of files)try{await f.slice(0,1).arrayBuffer()}catch{throw Error('não foi possível ler “'+f.name+'”. Pastas precisam ser compactadas antes')}
  const o=await s.rpc('file.offer',{files:files.map(f=>({name:f.name,size:f.size}))});
  if(!o.ok)throw Error({sem_espaco_no_ally:'não há espaço suficiente no Ally',envio_em_andamento:'já há um envio aberto no Ally',tamanho_invalido:'cada arquivo pode ter até 4 GB'}[o.error]||o.error);left=o.fids.slice();
  st.textContent='Aguardando aprovação no Ally…';
  if(!await new Promise(res=>{pendingOffers.set(o.batch,res);setTimeout(()=>{if(pendingOffers.delete(o.batch))res(false)},65000)}))throw Error('recusado ou sem resposta no Ally');
  $('elkBarWrap').hidden=false;$('elkFileCancel').hidden=false;const CH=1048576,t0=performance.now();
  for(let k=0;k<files.length;k++){
   const f=files[k],fid=o.fids[k],hashes=[];
   for(let i=0;i*CH<f.size;i++){
    const part=await f.slice(i*CH,(i+1)*CH).arrayBuffer();hashes.push(new Uint8Array(await S.digest('SHA-256',part)));
    const r=await resilient(s.id,'file.chunk',{fid,i,data:b64(part)},40000,job);if(!r.ok)throw Error(r.error);
    sent+=part.byteLength;bar.style.width=sent/total*100+'%';const v=sent/((performance.now()-t0)/1000);
    st.textContent=f.name+(files.length>1?' ('+(k+1)+' de '+files.length+')':'')+' · '+Math.floor(sent/total*100)+'% · '+(v/1048576).toFixed(1)+' MB/s';
   }
   const all=new Uint8Array(hashes.length*32);hashes.forEach((h,i)=>all.set(h,i*32));
   const d=await resilient(s.id,'file.done',{fid,tree:hex(await S.digest('SHA-256',all))},60000,job);if(!d.ok)throw Error(d.error);left.shift();log('Arquivo enviado e verificado: '+d.saved);
  }
  st.textContent='✓ '+(files.length>1?files.length+' arquivos enviados e verificados':files[0].name+' enviado e verificado')+'. Estão em Downloads\\Eclipse Link, no Ally.';
 }catch(e){st.textContent='Envio não concluído: '+e.message+'.';log('Envio falhou: '+e.message);for(const fid of left)if(active)active.rpc('file.cancel',{fid}).catch(()=>{})}
 finally{sending=null;$('elkFileCancel').hidden=true;$('elkBarWrap').hidden=true;bar.style.width='0'}
}
$('elkFileCancel').onclick=()=>{if(sending)sending.cancel=true};
$('elkFile').onchange=async e=>{const f=[...e.target.files];await sendFiles(f);e.target.value=''};
const drop=$('elkDrop');['dragenter','dragover'].forEach(ev=>drop.addEventListener(ev,e=>{e.preventDefault();drop.classList.add('over')}));
['dragleave','drop'].forEach(ev=>drop.addEventListener(ev,e=>{e.preventDefault();drop.classList.remove('over')}));
drop.addEventListener('drop',e=>sendFiles(e.dataTransfer?.files||[]));
window.addEventListener('dragover',e=>e.preventDefault());window.addEventListener('drop',e=>e.preventDefault()); // evita abrir o arquivo no lugar do app

/* ---------- início ---------- */
$('elkScan').onclick=()=>scan(false);$('elkDeep').onclick=()=>scan(true);
$('elkMyName').value=store.name;$('elkMyName').onchange=e=>{store.name=e.target.value.trim().slice(0,40)||'MacBook (Eclipse)'};
$('elkAuto').checked=store.auto;$('elkAuto').onchange=e=>{store.auto=e.target.checked};
function wake(){if(pendingDev&&!active&&!document.hidden){reconnectTry=0;clearTimeout(reconnectTimer);connect(pendingDev.id,false)}}
window.addEventListener('online',wake);document.addEventListener('visibilitychange',wake);
window.eclipseLink={scan,connect,disconnect,authorizeAi,frame,sendFiles,get active(){return active},get viewing(){return!!viewing},log:()=>logLines.slice(),unb64,b64};
render();
(async()=>{
 if(!window.isSecureContext||!S){status('Criptografia indisponível nesta janela; o Eclipse Link não pode iniciar.','ERRO','warn');return}
 await identity().catch(e=>log('Falha na identidade: '+e.message));
 const last=store.devices.slice().sort((a,b)=>(b.used||0)-(a.used||0))[0];
 if(last&&store.auto){$('elkRadar').classList.remove('on');$('elkRadarText').textContent='';await connect(last.id,false)}
 else{await scan(false);if(!active&&found.size)status('Escolha um dispositivo para conectar.','PRONTO','off')}
})();
})();
