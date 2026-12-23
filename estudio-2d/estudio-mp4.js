/* Exportação MP4 acelerada (sem gravação em tempo real).
   Vídeo: WebCodecs VideoEncoder (H.264). Áudio: mixagem offline (OfflineAudioContext) + AudioEncoder (AAC se o navegador tiver, senão Opus).
   Empacotamento: gravador MP4 próprio (moov antes do mdat, "faststart"). Se algo não for suportado, cai no método em tempo real de estudio.js.
   Shift+clique em "Exportar vídeo" força o modo em tempo real. Nada aqui executa scripts de arquivos importados. */
(function(){'use strict';
const E=window.__estudio;if(!E||!E.desenharCena)return;
const $=id=>document.getElementById(id),el=E.el,botao=E.botao,caixa=E.caixa,aviso=E.aviso;
const enc=new TextEncoder();
/* ---------- caixas MP4 ---------- */
const cat=(...a)=>{a=a.flat(9).filter(Boolean);let n=0;for(const x of a)n+=x.length;const r=new Uint8Array(n);let o=0;for(const x of a){r.set(x,o);o+=x.length}return r};
const u8=(...v)=>Uint8Array.from(v),u16=v=>u8(v>>8&255,v&255),u32=v=>u8(v>>>24&255,v>>>16&255,v>>>8&255,v&255);
const str=s=>enc.encode(s),box=(t,...p)=>{const c=cat(p);return cat(u32(c.length+8),str(t),c)};
const full=(t,v,fl,...p)=>box(t,u8(v,fl>>16&255,fl>>8&255,fl&255),...p);
const Z=n=>new Uint8Array(n);
const MATRIZ=cat(u32(0x10000),u32(0),u32(0),u32(0),u32(0x10000),u32(0),u32(0),u32(0),u32(0x40000000));
function trak(id,tipo,ts,dur,mdur,larg,alt,stsd,t){ /* t: {deltas:[[n,d]],tam:[],off:[],sync:[]|null} */
 const tkhd=full('tkhd',0,3,u32(0),u32(0),u32(id),u32(0),u32(dur),Z(8),u16(0),u16(0),u16(tipo==='soun'?0x100:0),u16(0),MATRIZ,u32(larg<<16),u32(alt<<16));
 const mdhd=full('mdhd',0,0,u32(0),u32(0),u32(ts),u32(mdur),u16(0x55c4),u16(0));
 const hdlr=full('hdlr',0,0,u32(0),str(tipo),Z(12),str(tipo==='vide'?'Video\0':'Audio\0'));
 const mhd=tipo==='vide'?full('vmhd',0,1,Z(8)):full('smhd',0,0,Z(4));
 const dinf=box('dinf',full('dref',0,0,u32(1),full('url ',0,1)));
 const stts=full('stts',0,0,u32(t.deltas.length),t.deltas.map(([n,d])=>cat(u32(n),u32(d))));
 const stss=t.sync?full('stss',0,0,u32(t.sync.length),t.sync.map(u32)):null;
 const stsz=full('stsz',0,0,u32(0),u32(t.tam.length),t.tam.map(u32));
 const stsc=full('stsc',0,0,u32(1),u32(1),u32(1),u32(1));
 const stco=full('stco',0,0,u32(t.off.length),t.off.map(u32));
 return box('trak',tkhd,box('mdia',mdhd,hdlr,box('minf',mhd,dinf,box('stbl',stsd,stts,stss,stsc,stsz,stco))));
}
const avc1=(w,h,avcC)=>box('avc1',Z(6),u16(1),Z(16),u16(w),u16(h),u32(0x480000),u32(0x480000),u32(0),u16(1),Z(32),u16(0x18),u16(0xffff),box('avcC',avcC));
const desc=(tag,...p)=>{const c=cat(p);return cat(u8(tag,c.length),c)};
const mp4a=(canais,asc)=>box('mp4a',Z(6),u16(1),Z(8),u16(canais),u16(16),u16(0),u16(0),u32(48000<<16>>>0),
 full('esds',0,0,desc(3,u16(1),u8(0),desc(4,u8(0x40,0x15),Z(3),u32(0),u32(0),desc(5,asc)),desc(6,u8(2)))));
const opus=(canais,preSkip)=>box('Opus',Z(6),u16(1),Z(8),u16(canais),u16(16),u16(0),u16(0),u32(48000<<16>>>0),
 box('dOps',u8(0,canais),u16(preSkip),u32(48000),u16(0),u8(0)));
const RLE=l=>{const r=[];for(const d of l){const u=r[r.length-1];if(u&&u[1]===d)u[0]++;else r.push([1,d])}return r};
function empacotar({v,a,larg,alt,fps}){
 const TSV=90000,vdelta=[],n=v.itens.length;
 for(let i=0;i<n;i++){const prox=i<n-1?v.itens[i+1].ts:v.itens[i].ts+1e6/fps;vdelta.push(Math.max(1,Math.round((prox-v.itens[i].ts)*TSV/1e6)))}
 const vdur=vdelta.reduce((s,x)=>s+x,0),vms=Math.round(vdur*1000/TSV);
 let adelta=[],adur=0,ams=0;if(a)for(const it of a.itens){adelta.push(it.n);adur+=it.n}ams=Math.round(adur*1000/48000);
 /* ordem das amostras no mdat: por tempo */
 const ord=[];v.itens.forEach((it,i)=>ord.push({t:it.ts,k:0,i}));if(a)a.itens.forEach((it,i)=>ord.push({t:it.ts,k:1,i}));ord.sort((x,y)=>x.t-y.t||x.k-y.k);
 const montar=base=>{let p=base;const offV=[],offA=[];for(const o of ord){const it=(o.k?a.itens:v.itens)[o.i];(o.k?offA:offV).push(p);p+=it.dados.length}
  const sv=trak(1,'vide',TSV,Math.max(vms,ams),vdur,larg,alt,full('stsd',0,0,u32(1),avc1(larg,alt,v.avcC)),{deltas:RLE(vdelta),tam:v.itens.map(x=>x.dados.length),off:offV,sync:v.itens.map((x,i)=>x.key?i+1:0).filter(Boolean)});
  const sa=a?trak(2,'soun',48000,ams*0+Math.round(adur*1000/48000),adur,0,0,full('stsd',0,0,u32(1),a.codec==='opus'?opus(2,a.preSkip):mp4a(2,a.asc)),{deltas:RLE(adelta),tam:a.itens.map(x=>x.dados.length),off:offA,sync:null}):null;
  const mvhd=full('mvhd',0,0,u32(0),u32(0),u32(1000),u32(Math.max(vms,ams)),u32(0x10000),u16(0x100),Z(10),MATRIZ,Z(24),u32(a?3:2));
  return box('moov',mvhd,sv,sa)};
 const ftyp=box('ftyp',str('isom'),u32(512),str('isom'),str('iso2'),str('avc1'),str('mp41'));
 let moov=montar(0);const base=ftyp.length+moov.length+8;moov=montar(base);
 let tot=0;for(const o of ord)tot+=(o.k?a.itens:v.itens)[o.i].dados.length;
 const dados=ord.map(o=>(o.k?a.itens:v.itens)[o.i].dados);
 return new Blob([ftyp,moov,cat(u32(tot+8),str('mdat')),...dados],{type:'video/mp4'});
}
/* ---------- suporte ---------- */
async function sup(){
 if(!window.VideoEncoder||!window.VideoFrame)return null;
 const P=E.P,w=P.largura+(P.largura&1),h=P.altura+(P.altura&1),area=w*h;
 const cods=area<=921600?['avc1.64001f','avc1.4d001f','avc1.42001f']:area<=2088960?['avc1.640028','avc1.4d0028','avc1.420028']:['avc1.640033','avc1.4d0033','avc1.420033'];
 for(const codec of cods){try{const r=await VideoEncoder.isConfigSupported({codec,width:w,height:h,bitrate:4e6,framerate:E.fps(),avc:{format:'avc'}});if(r.supported)return{codec,w,h}}catch(e){}}
 return null}
/* ---------- áudio offline ---------- */
async function mixar(lista,fps){
 const seg=lista.reduce((s,c)=>s+c.duracao,0)/fps,tem=lista.some(c=>(c.audio&&E.P.recursos[c.audio])||(c.faixas||[]).some(x=>E.P.recursos[x.rec]&&!x.mudo&&x.vol>0));
 if(!tem||!window.OfflineAudioContext||!window.AudioEncoder)return null;
 const oc=new OfflineAudioContext(2,Math.max(1,Math.ceil(seg*48000)),48000),bufs={};
 const dec=async k=>{if(!k||bufs[k]!==undefined||!E.P.recursos[k])return;try{bufs[k]=await oc.decodeAudioData(await(await fetch(E.P.recursos[k])).arrayBuffer())}catch(e){bufs[k]=null}};
 for(const c of lista){await dec(c.audio);for(const x of c.faixas||[])await dec(x.rec)}
 let off=0,algum=false;
 for(const c of lista){const dur=c.duracao/fps,fim=off+dur;
  if(bufs[c.audio]){const s=oc.createBufferSource();s.buffer=bufs[c.audio];s.connect(oc.destination);s.start(off);s.stop(fim);algum=true}
  for(const x of c.faixas||[])if(!x.mudo&&x.vol>0&&bufs[x.rec]){const s=oc.createBufferSource(),g=oc.createGain();g.gain.value=x.vol;s.buffer=bufs[x.rec];s.connect(g).connect(oc.destination);const ini=off+Math.max(0,x.ini||0);if(ini<fim){s.start(ini);s.stop(fim);algum=true}}
  off=fim}
 if(!algum)return null;
 return await oc.startRendering()}
async function codificarAudio(buf,cancelado){
 let codec=null;for(const c of['mp4a.40.2','opus']){try{if((await AudioEncoder.isConfigSupported({codec:c,sampleRate:48000,numberOfChannels:2,bitrate:160000})).supported){codec=c;break}}catch(e){}}
 if(!codec)return null;
 const itens=[];let asc=null,preSkip=312,erro=null;
 const ae=new AudioEncoder({output:(ch,meta)=>{const d=new Uint8Array(ch.byteLength);ch.copyTo(d);const dc=meta&&meta.decoderConfig;if(dc&&dc.description&&!asc){const ds=new Uint8Array(dc.description.buffer||dc.description);asc=ds.slice(0)}
  itens.push({ts:ch.timestamp,dados:d,dur:ch.duration||0})},error:e=>{erro=e}});
 ae.configure({codec,sampleRate:48000,numberOfChannels:2,bitrate:160000});
 const L=buf.getChannelData(0),R=buf.numberOfChannels>1?buf.getChannelData(1):L,N=48000/2;
 for(let i=0;i<L.length&&!cancelado();i+=N){const n=Math.min(N,L.length-i),pl=new Float32Array(n*2);pl.set(L.subarray(i,i+n),0);pl.set(R.subarray(i,i+n),n);
  const ad=new AudioData({format:'f32-planar',sampleRate:48000,numberOfFrames:n,numberOfChannels:2,timestamp:Math.round(i*1e6/48000),data:pl});ae.encode(ad);ad.close();
  while(ae.encodeQueueSize>16)await new Promise(r=>setTimeout(r,0));if(erro)throw erro}
 await ae.flush();ae.close();if(erro)throw erro;
 if(codec!=='opus'&&!asc)throw Error('AAC sem configuração de decodificação');
 /* amostras por pacote: calculado da duração; garante ordem crescente */
 let ant=-1;for(const it of itens){if(it.ts<=ant)throw Error('Áudio fora de ordem');ant=it.ts;it.n=Math.max(1,Math.round((it.dur||(codec==='opus'?20000:1024*1e6/48000))*48000/1e6))}
 return{codec:codec==='opus'?'opus':'aac',itens,asc,preSkip}}
/* ---------- exportação ---------- */
async function exportarBlob({cenas,onProg,cancelado}={}){
 cancelado=cancelado||(()=>false);onProg=onProg||(()=>{});
 const P=E.P,fps=E.fps(),s=await sup();if(!s)throw Error('H.264 por WebCodecs indisponível');
 const lista=cenas||[E.cena()],total=lista.reduce((x,c)=>x+c.duracao,0);
 const tela=el('canvas',null,{width:s.w,height:s.h}),c2=tela.getContext('2d',{alpha:false});
 const t0=performance.now();
 onProg({fase:'audio',pct:0});
 let aud=null,audioInfo='sem áudio';
 try{const mix=await mixar(lista,fps);if(mix){aud=await codificarAudio(mix,cancelado);audioInfo=aud?aud.codec.toUpperCase():'áudio indisponível'}}catch(e){aud=null;audioInfo='áudio falhou: '+e.message;console.warn('mp4 audio',e)}
 const itens=[];let avcC=null,erro=null;
 const ve=new VideoEncoder({output:(ch,meta)=>{const d=new Uint8Array(ch.byteLength);ch.copyTo(d);if(meta&&meta.decoderConfig&&meta.decoderConfig.description&&!avcC)avcC=new Uint8Array(meta.decoderConfig.description.buffer||meta.decoderConfig.description).slice(0);itens.push({ts:ch.timestamp,dados:d,key:ch.type==='key'})},error:e=>{erro=e}});
 ve.configure({codec:s.codec,width:s.w,height:s.h,bitrate:Math.round(Math.min(40e6,Math.max(2e6,s.w*s.h*fps*.12))),framerate:fps,latencyMode:'quality',avc:{format:'avc'}});
 let idx=0;const passo=Math.round(1e6/fps);
 for(const c of lista){for(let q=0;q<c.duracao;q++){if(cancelado()){ve.close();throw Error('cancelado')}
  c2.fillStyle='#000';if(s.w!==P.largura||s.h!==P.altura)c2.fillRect(0,0,s.w,s.h);E.desenharCena(c2,c,q);
  const fr=new VideoFrame(tela,{timestamp:idx*passo,duration:passo});ve.encode(fr,{keyFrame:idx%(fps*2)===0});fr.close();idx++;
  while(ve.encodeQueueSize>6)await new Promise(r=>setTimeout(r,0));if(erro)throw erro;
  if(idx%8===0){onProg({fase:'video',pct:idx/total,quadro:idx,total});await new Promise(r=>setTimeout(r,0))}}}
 await ve.flush();ve.close();if(erro)throw erro;if(!avcC)throw Error('H.264 sem avcC');
 let ant=-1;for(const it of itens){if(it.ts<=ant)throw Error('Quadros fora de ordem (B-frames)');ant=it.ts}
 if(itens.length!==total)throw Error('Quadros codificados: '+itens.length+' de '+total);
 onProg({fase:'mp4',pct:1});
 const blob=empacotar({v:{itens,avcC},a:aud,larg:s.w,alt:s.h,fps});
 return{blob,info:{codec:s.codec,largura:s.w,altura:s.h,quadros:total,fps,audio:audioInfo,segundosVideo:total/fps,segundosReais:(performance.now()-t0)/1000}}}
/** áudio Opus -> AAC pelo ffmpeg do servidor local (vídeo H.264 copiado sem recodificar). Devolve {blob,convertido} */
async function converterAAC(blob){try{const st=await fetch('/api/status',{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null);if(!st||!st.ffmpeg)return{blob,convertido:false,motivo:'sem ffmpeg'};
 const r=await fetch('/api/ffmpeg/aac',{method:'POST',body:blob});if(!r.ok){const j=await r.json().catch(()=>({}));return{blob,convertido:false,motivo:j.erro||'falhou'}}return{blob:new Blob([await r.arrayBuffer()],{type:'video/mp4'}),convertido:true}}catch(e){return{blob,convertido:false,motivo:e.message}}}
/* ---------- botão ---------- */
const velho=$('bExport').onclick;
const baixar=(blob,nome)=>{const a=el('a',null,{href:URL.createObjectURL(blob),download:nome});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000)};
const nomeArq=()=>(E.P.nome||'animacao').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\w\- ]+/g,'').trim().replace(/\s+/g,'-')||'animacao';
$('bExport').onclick=async ev=>{
 let forcar=false;try{forcar=!!(ev&&ev.shiftKey)||localStorage.getItem('estudio.mp4.tempoReal')==='1'}catch(e){}
 if(forcar||!window.VideoEncoder||!(await sup()))return velho.call($('bExport'),ev);
 const P=E.P,todas=P.cenas.length>1&&confirm('Exportar todas as '+P.cenas.length+' cenas em sequência? (Cancelar = só a cena atual)'),lista=todas?P.cenas:[E.cena()];
 let cancelar=false;const prog=el('p','Preparando…'),bc=botao('Cancelar',()=>{cancelar=true});
 caixa([el('h3','Exportando MP4 (acelerado)'),prog,el('p','Sem gravação em tempo real. Shift+clique no botão usa o modo em tempo real.',{className:'s'}),bc]);
 try{const r=await exportarBlob({cenas:lista,cancelado:()=>cancelar,onProg:p=>{prog.textContent=p.fase==='video'?`${Math.round(p.pct*100)}% (${p.quadro} de ${p.total} quadros)`:p.fase==='audio'?'Mixando áudio…':'Gravando MP4…'}});
  let fb=r.blob,au=r.info.audio;if(au==='OPUS'){prog.textContent='Convertendo o áudio para AAC (ffmpeg)…';const q=await converterAAC(fb);if(q.convertido){fb=q.blob;au='AAC (convertido)'}else au='OPUS (AAC indisponível: '+q.motivo+'; instale o conversor em 🩺 Diagnóstico)'}
  baixar(fb,nomeArq()+'.mp4');const i=r.info;prog.textContent=`Pronto: ${i.segundosVideo.toFixed(1)} s de vídeo em ${i.segundosReais.toFixed(1)} s (${i.largura}×${i.altura}, H.264, ${au}).`;bc.textContent='Fechar';bc.onclick=()=>$('dlg').close()}
 catch(e){try{$('dlg').close()}catch(x){}if(cancelar||e.message==='cancelado')return aviso('Exportação cancelada.');aviso('Modo acelerado falhou ('+e.message+'); usando gravação em tempo real.',5000);return velho.call($('bExport'),ev)}};
window.__estudioMP4={suportado:sup,exportarBlob,empacotar,converterAAC};
})();
