// Roda no console da pagina do Eclipse. Imita o Ally em memoria, com chaves ECDH reais: prova o lado do Mac, nao o Astral nem a rede.
// Nenhuma conexao sai do navegador: fetch fica substituido enquanto o teste roda.
window.testePareamento=async()=>{
 const S=crypto.subtle,E=new TextEncoder(),b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))),un=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)),real=window.fetch,out=[];
 const T=(n,ok,x)=>out.push((ok?'PASSOU ':'FALHOU ')+n+(ok||x==null?'':' -> '+x)),$=i=>document.getElementById(i),wait=async(f,ms=8000)=>{const t=Date.now();while(Date.now()-t<ms){const v=f();if(v)return v;await new Promise(r=>setTimeout(r,20))}return null};
 const hm=async(k,m)=>S.sign('HMAC',await S.importKey('raw',k,{name:'HMAC',hash:'SHA-256'},false,['sign']),E.encode(m));
 let n=0;
 const run=async(name,o={})=>{
  const kp=await S.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']),pub=b64(await S.exportKey('raw',kp.publicKey)),id='falso'+(++n)+Date.now(),dev='Ally falso '+n,L={calls:[]};let tr=null,K=null;
  const R=(c,j)=>new Response(JSON.stringify(j),{status:c}),words=async(nE,nA)=>{const h=new Uint8Array(await hm(K,'sas|'+nE+'|'+nA));return h};
  window.fetch=async(u,q={})=>{const url=new URL(u),b=q.body?JSON.parse(q.body):null;
   if(url.pathname==='/hello'){if(!url.hostname.startsWith('eclipse-link'))throw TypeError('sem rede');if(o.oculto)return R(200,{app:'Astral',proto:1,ip:null,tags:[1,2,3,4].map(()=>b64(crypto.getRandomValues(new Uint8Array(32))))});if(L.confirm){L.anon=true;return R(200,{app:'Astral',proto:1,ip:null,tags:[b64(crypto.getRandomValues(new Uint8Array(32))),b64(await hm(K,'astral-hello|'+url.searchParams.get('n')))]})}return R(200,{app:'Astral',proto:1,ver:'teste',id,name:dev,type:'ROG Ally falso',pub,ip:null,pairing:true})}
   L.calls.push(url.pathname);
   if(url.pathname==='/pair/begin'){if(o.velho)return R(404,{error:'not_found'});if(o.fechado)return R(403,{error:'pairing_off'});tr={c:b.commit,n:b64(crypto.getRandomValues(new Uint8Array(16)))};L.vazou='n'in b;return R(200,{ok:true,n:o.troca?b64(new Uint8Array(16)):tr.n})}
   if(url.pathname==='/pair'){K=new Uint8Array(await S.digest('SHA-256',await S.deriveBits({name:'ECDH',public:await S.importKey('raw',un(b.pub),{name:'ECDH',namedCurve:'P-256'},false,[])},kp.privateKey,256)));
    L.commit=b64(await S.digest('SHA-256',E.encode('eclipse-pair|'+b.n+'|'+b.pub)))===tr.c;L.h=await words(b.n,tr.n);L.tela=document.querySelector('.elk-words')?.textContent;return R(200,{ok:true,proof:b64(await hm(K,'astral-pair|'+b.id))})}
   if(url.pathname==='/pair/confirm'){L.confirm=b.mac===b64(await hm(K,'eclipse-confirm|'+id));return R(200,{ok:true})}
   return R(500,{error:'fim_do_teste'})};
  if(o.oculto){await wait(()=>{$('elkScan').click();return/aceita novos/.test($('elkStatus').textContent)},20000);L.status=$('elkStatus').textContent;return L}
  await wait(()=>{if([...document.querySelectorAll('.elk-dev')].some(d=>d.textContent.includes(dev)))return true;$('elkScan').click()},15000);
  const card=[...document.querySelectorAll('.elk-dev')].find(d=>d.textContent.includes(dev));if(!card){T(name+': aparelho falso encontrado',false);return L}
  $('elkStatus').textContent='';card.querySelector('button').click();L.ok=await wait(()=>$('elkPairYes')||(/Atualize|marque/.test($('elkStatus')?.textContent)?'msg':null));L.status=$('elkStatus')?.textContent;
  if($('elkPairYes')){if(o.nega){$('elkPairNo').click()}else{$('elkPairYes').click();await wait(()=>L.confirm!=null)}await wait(()=>L.nega=/cancelado|HTTP|recusada/.test($('elkStatus')?.textContent))}
  return L};
 try{
  const W="Lua,Sol,Cometa,Estrela,Nebulosa,Orbita,Aurora,Eclipse,Raposa,Lobo,Coruja,Falcao,Golfinho,Tigre,Panda,Lince,Cristal,Rubi,Safira,Jade,Ambar,Perola,Opala,Topazio,Trovao,Chuva,Vento,Neve,Brisa,Onda,Rio,Vulcao,Bussola,Mapa,Ancora,Farol,Ponte,Torre,Castelo,Portal,Violino,Piano,Tambor,Flauta,Harpa,Sino,Eco,Ritmo,Maca,Uva,Limao,Kiwi,Manga,Cereja,Coco,Figo,Pixel,Robo,Foguete,Satelite,Radar,Codigo,Chave,Escudo".split(','),say=h=>[0,1,2].map(i=>W[h[i]%64]).join(' · ');
  let L=await run('oculto',{oculto:true});T('Ally com pareamento desligado aparece sem identidade',/aceita novos/.test(L.status)&&!/Ally falso/.test(document.getElementById('elkDevices').textContent),L.status);
  L=await run('normal');await wait(()=>L.calls.includes('/session'),20000);T('Mac pareado reconhece o Ally so pela marca',L.anon&&L.calls.includes('/session'),L.calls.join());T('sorteio do Mac nao vai no primeiro passo',L.vazou===false);T('compromisso confere com o sorteio revelado',L.commit===true);T('palavras iguais nos dois lados',L.h&&L.tela===say(L.h),L.tela+' x '+(L.h&&say(L.h)));T('confirmacao do Mac autenticada',L.confirm===true);
  L=await run('intermediario',{troca:true});T('sorteio trocado no caminho muda as palavras',L.h&&L.tela!==say(L.h),L.tela);
  L=await run('cancelar',{nega:true});T('cancelar no Mac nao confirma',!L.calls.includes('/pair/confirm'),L.calls.join());
  L=await run('astral antigo',{velho:true});T('Astral antigo: pede atualizacao e nao envia o pedido',/Atualize o Astral/.test(L.status)&&!L.calls.includes('/pair'),L.status);
  L=await run('fechado',{fechado:true});T('pareamento desligado: explica onde ligar',/marque/.test(L.status)&&!L.calls.includes('/pair'),L.status);
 }catch(e){T('execucao do teste',false,e.stack)}finally{window.fetch=real}
 return out};
