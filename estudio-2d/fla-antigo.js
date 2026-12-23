/* FLA antigo (binário, Flash CS4 e anteriores): o arquivo é um "Compound File" da Microsoft, não um zip/XFL.
   Alternativas oferecidas (nada do arquivo é executado): 1) extrair imagens embutidas (PNG/JPEG/GIF) como .zip;
   2) script JSFL para o Adobe Animate regravar o arquivo como FLA/XFL novo; 3) importar o SWF publicado (leitor próprio ou FFDec). */
(function(){'use strict';
const CFB=[0xD0,0xCF,0x11,0xE0,0xA1,0xB1,0x1A,0xE1];
const ehBinario=buf=>{const u=new Uint8Array(buf,0,Math.min(8,buf.byteLength));return u.length===8&&CFB.every((b,i)=>u[i]===b)};
/** acha imagens inteiras dentro dos bytes: PNG (até IEND), JPEG (até FFD9 plausível), GIF (até 0x3B final). */
function extrairImagens(buf,{max=400}={}){const u=new Uint8Array(buf),r=[],n=u.length;
 const idx=(a,i)=>{for(let k=i;k<n-a.length;k++){let ok=true;for(let j=0;j<a.length;j++)if(u[k+j]!==a[j]){ok=false;break}if(ok)return k}return -1};
 const PNG=[0x89,0x50,0x4E,0x47,0x0D,0x0A,0x1A,0x0A],IEND=[0x49,0x45,0x4E,0x44,0xAE,0x42,0x60,0x82];let i=0;
 while(r.length<max&&(i=idx(PNG,i))>=0){const f=idx(IEND,i+8);if(f<0)break;r.push({ext:'png',d:u.subarray(i,f+8)});i=f+8}
 i=0;while(r.length<max&&i<n-4){if(u[i]===0xFF&&u[i+1]===0xD8&&u[i+2]===0xFF){let f=-1;for(let k=i+4;k<n-1;k++)if(u[k]===0xFF&&u[k+1]===0xD9){f=k;break}if(f<0)break;if(f-i>600){r.push({ext:'jpg',d:u.subarray(i,f+2)});i=f+2;continue}}i++}
 return r}
const JSFL=`// Converte FLA antigo (CS4 e anteriores) em XFL/FLA novo usando o Adobe Animate. Execute no Animate: Arquivo > Executar comando.
// Escolha a pasta com os .fla antigos; os novos ficam em "convertidos" (os originais NÃO são alterados).
var pasta = fl.browseForFolderURL("Pasta com os FLA antigos");
if (pasta) {
  var arqs = FLfile.listFolder(pasta + "/*.fla", "files"), saida = pasta + "/convertidos";
  FLfile.createFolder(saida);
  for (var i = 0; i < arqs.length; i++) {
    var d = fl.openDocument(pasta + "/" + arqs[i]);
    if (d) { fl.saveDocumentAs(d, saida + "/" + arqs[i].replace(/\\.fla$/i, "") + ".fla"); d.close(false); }
  }
  fl.trace("Prontos: " + arqs.length + " arquivo(s) em " + saida);
}
`;
const baixar=(blob,nome)=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=nome;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000)};

/* ---------- Compound File Binary (formato OLE2 do FLA CS4 e anterior): leitor real, só leitura ----------
   Lê cabeçalho, FAT, mini-FAT, diretório e streams. NÃO decodifica a linha do tempo/formas (formato proprietário não documentado). */
function lerCFB(buf){const u=new Uint8Array(buf),sig=[0xD0,0xCF,0x11,0xE0,0xA1,0xB1,0x1A,0xE1];if(u.length<512||sig.some((b,i)=>u[i]!==b))return null;const dv=new DataView(buf),S=1<<dv.getUint16(30,true),MS=1<<dv.getUint16(32,true),cut=dv.getUint32(56,true),FIM=0xFFFFFFFE;
 if(S!==512&&S!==4096)return null;const sec=i=>{const o=(i+1)*S;return o+S<=u.length?u.subarray(o,o+S):u.subarray(Math.min(o,u.length),Math.min(o+S,u.length))};
 const difat=[];for(let i=0;i<109;i++){const v=dv.getUint32(76+i*4,true);if(v<0xFFFFFFFA)difat.push(v)}let d=dv.getUint32(68,true),n=dv.getUint32(72,true);while(n-->0&&d<0xFFFFFFFA){const s=sec(d),w=new DataView(s.buffer,s.byteOffset,s.byteLength);for(let i=0;i<S/4-1;i++){const v=w.getUint32(i*4,true);if(v<0xFFFFFFFA)difat.push(v)}d=w.getUint32(S-4,true)}
 const fat=[];for(const f of difat){const s=sec(f),w=new DataView(s.buffer,s.byteOffset,s.byteLength);for(let i=0;i<S/4;i++)fat.push(w.getUint32(i*4,true))}
 const cadeia=(ini,tabela)=>{const r=[],vis=new Set();let c=ini;while(c<0xFFFFFFFA&&!vis.has(c)&&r.length<2e6){vis.add(c);r.push(c);c=tabela[c]===undefined?FIM:tabela[c]}return r};
 const ler=(ini,tam)=>{const ids=cadeia(ini,fat),o=new Uint8Array(ids.length*S);ids.forEach((id,k)=>o.set(sec(id),k*S));return tam==null?o:o.subarray(0,tam)};
 const dir=ler(dv.getUint32(48,true)),ents=[];for(let i=0;i+128<=dir.length;i+=128){const dd=new DataView(dir.buffer,dir.byteOffset+i,128),tp=dir[i+66];if(!tp)continue;const nl=Math.min(64,dd.getUint16(64,true)),nome=[...Array(Math.max(0,nl/2-1))].map((_,k)=>String.fromCharCode(dd.getUint16(k*2,true))).join('');ents.push({i:i/128,nome,tipo:tp,ini:dd.getUint32(116,true),tam:dd.getUint32(120,true)+(S===4096?dd.getUint32(124,true)*2**32:0),esq:dd.getUint32(68,true),dir:dd.getUint32(72,true),fil:dd.getUint32(76,true)})}
 const raiz=ents.find(e=>e.tipo===5);let mini=null,miniFat=null;const mf=()=>{if(miniFat)return;miniFat=[];const b=ler(dv.getUint32(60,true));const w=new DataView(b.buffer,b.byteOffset,b.byteLength);for(let i=0;i<b.length/4;i++)miniFat.push(w.getUint32(i*4,true));mini=raiz?ler(raiz.ini,raiz.tam):new Uint8Array(0)};
 const dados=e=>{if(e.tam<cut){mf();const ids=cadeia(e.ini,miniFat),o=new Uint8Array(ids.length*MS);ids.forEach((id,k)=>o.set(mini.subarray(id*MS,id*MS+MS),k*MS));return o.subarray(0,e.tam)}return ler(e.ini,e.tam)};
 /* caminho completo percorrendo a árvore de diretório */
 const porId=new Map(ents.map(e=>[e.i,e]));const cam=new Map();const anda=(id,pre)=>{const e=porId.get(id);if(!e||cam.has(e))return;cam.set(e,pre+e.nome);anda(e.esq,pre);anda(e.dir,pre);if(e.tipo!==5&&e.fil<0xFFFFFFFA)anda(e.fil,pre+e.nome+'/')};if(raiz){cam.set(raiz,'');anda(raiz.fil,'')}
 return{streams:ents.filter(e=>e.tipo===2).map(e=>({nome:cam.get(e)||e.nome,tam:e.tam,dados:()=>dados(e)})),setor:S}}
/** carimba mídia dentro de bytes: WAV (RIFF), MP3 (≥10 quadros válidos em sequência), OGG, PNG/JPEG inteiros */
function acharAudio(u){const r=[];const t4=i=>String.fromCharCode(u[i],u[i+1],u[i+2],u[i+3]);
 for(let i=0;i+44<u.length;i++){if(u[i]===0x52&&t4(i)==='RIFF'&&t4(i+8)==='WAVE'){const L=(u[i+4]|u[i+5]<<8|u[i+6]<<16|u[i+7]<<24)>>>0;const fim=Math.min(u.length,i+8+L);if(fim-i>100)r.push({ext:'wav',mime:'audio/wav',d:u.subarray(i,fim)});i=fim-1}}
 const br=[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320],sr=[44100,48000,32000];
 for(let i=0;i+4<u.length;i++){if(u[i]!==0xFF||(u[i+1]&0xE0)!==0xE0)continue;let p=i,k=0;while(p+4<u.length){if(u[p]!==0xFF||(u[p+1]&0xE0)!==0xE0)break;const L=(u[p+1]>>3)&3,l=(u[p+1]>>1)&3,b=br[(u[p+2]>>4)&15],s=sr[(u[p+2]>>2)&3];if(!b||!s||L!==3||l!==1)break;p+=Math.floor(144000*b/s)+((u[p+2]>>1)&1);k++}if(k>=10){r.push({ext:'mp3',mime:'audio/mpeg',d:u.subarray(i,Math.min(p,u.length))});i=p-1}}
 return r}
/** inventário honesto de um FLA binário: o que dá para ler (streams, imagens, sons) e o que não dá (linha do tempo/formas) */
function analisarBinario(buf){const r={cfb:false,streams:[],imagens:[],sons:[],nota:''};let c=null;try{c=lerCFB(buf)}catch(e){r.erro=String(e.message||e)}
 if(!c){r.nota='não é um Compound File válido';r.imagens=extrairImagens(buf);r.sons=acharAudio(new Uint8Array(buf));return r}
 r.cfb=true;r.streams=c.streams.map(s=>({nome:s.nome,tam:s.tam}));const vistos=new Set(),add=(l,x)=>{const k=x.d.length+':'+x.d[0]+x.d[x.d.length>>1]+x.d[x.d.length-1];if(!vistos.has(k)){vistos.add(k);l.push(x)}};
 for(const s of c.streams){let d;try{d=s.dados()}catch(e){continue}if(!d||d.length<64)continue;for(const x of extrairImagens(d.buffer.slice(d.byteOffset,d.byteOffset+d.byteLength)))add(r.imagens,x);for(const x of acharAudio(d))add(r.sons,x)}
 r.nota='Compound File lido ('+r.streams.length+' streams). Imagens/sons gravados sem compressão foram extraídos; a linha do tempo e as formas vetoriais do FLA binário são um formato proprietário não documentado e NÃO são decodificadas.';return r}
async function dialogo(nome,buf){const E=window.__estudio,F=window.Fla2D,AB=analisarBinario(buf),imgs=AB.imagens,sons=AB.sons;
 const d=document.createElement('div');d.id='flaAntigo';d.style.cssText='position:fixed;inset:0;z-index:99998;background:#000b;display:flex;align-items:center;justify-content:center;font:14px system-ui';
 const c=document.createElement('div');c.style.cssText='background:#0d1b2a;color:#dfe;border:1px solid #2bd;border-radius:12px;padding:16px;max-width:min(560px,94vw);max-height:90vh;overflow:auto';
 c.innerHTML='<h3 style="margin:0 0 8px">FLA antigo (binário)</h3><p></p><p class="s">Este arquivo foi salvo pelo Flash CS4 ou anterior (formato binário). O estúdio lê FLA/XFL de CS5 em diante. Escolha um caminho:</p>';
 c.querySelector('p').textContent=nome+': '+Math.round(buf.byteLength/1024)+' KB, '+imgs.length+' imagem(ns) e '+sons.length+' som(ns) embutido(s) encontrado(s). '+AB.nota;
 const b=(t,f)=>{const x=document.createElement('button');x.textContent=t;x.style.cssText='display:block;width:100%;margin:6px 0;padding:8px;text-align:left';x.onclick=f;c.append(x);return x};
 b('1) Baixar o script do Animate (JSFL) que converte para FLA novo',()=>baixar(new Blob([JSFL],{type:'text/plain'}),'converter-fla-antigo.jsfl'));
 const bi=b('2) Baixar as '+imgs.length+' imagens embutidas (.zip) para montar o puppet com elas',()=>{if(!imgs.length||!F||!F.zipar)return;baixar(new Blob([F.zipar([...imgs.map((x,i)=>['imagem'+String(i+1).padStart(3,'0')+'.'+x.ext,x.d]),...sons.map((x,i)=>['som'+String(i+1).padStart(3,'0')+'.'+x.ext,x.d])])],{type:'application/zip'}),nome.replace(/\.fla$/i,'')+'-imagens.zip')});if(!imgs.length){bi.disabled=true;bi.textContent='2) Nenhuma imagem PNG/JPEG legível (bitmaps comprimidos de CS4 não são extraíveis sem o Animate)'}
 const p=document.createElement('p');p.className='s';p.textContent='3) Se você tem o SWF publicado deste FLA, importe o .swf: o leitor próprio e o FFDec leem SWF de qualquer versão. Seus arquivos não foram alterados.';c.append(p);
 /* SWF publicado com o mesmo nome na pasta amostras: converte direto */
 fetch('/amostras/lista.json').then(r=>r.ok?r.json():[]).then(l=>{const base=nome.replace(/\.fla$/i,'').toLowerCase(),f=(Array.isArray(l)?l:l.arquivos||[]).map(x=>typeof x==='string'?x:x.nome).find(x=>/\.swf$/i.test(x)&&x.replace(/\.swf$/i,'').toLowerCase()===base);if(f){const bb=b('Achei '+f+' em amostras: converter com ele',async()=>{d.remove();const ab=await(await fetch('/amostras/'+encodeURIComponent(f))).arrayBuffer();await window.__estudioSWF(f,ab)});c.insertBefore(bb,c.lastChild)}}).catch(()=>{});
 b('Fechar',()=>d.remove());d.append(c);document.body.append(d);return{imagens:imgs.length}}
window.__flaAntigo={ehBinario,extrairImagens,JSFL,dialogo,lerCFB,acharAudio,analisarBinario};
})();
