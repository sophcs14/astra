/* Gera um SWF mínimo e válido (versão 10, sem compressão): fundo + retângulo vermelho que anda. Usado pelo Diagnóstico para testar o FFDec. */
(function(){'use strict';
function BW(){const b=[];let cur=0,n=0;return{bits(v,k){for(let i=k-1;i>=0;i--){cur=cur<<1|(v>>>i&1);if(++n===8){b.push(cur);cur=0;n=0}}},sb(v,k){this.bits(v<0?(v+(1<<k))>>>0:v,k)},al(){while(n)this.bits(0,1)},bytes(){this.al();return b}}}
const nb=a=>{let m=1;for(const v of a)m=Math.max(m,Math.abs(v));return Math.ceil(Math.log2(m+1))+1};
const u16=v=>[v&255,v>>8&255],u32=v=>[v&255,v>>8&255,v>>16&255,v>>>24&255];
const tag=(cod,d)=>d.length<63?[...u16(cod<<6|d.length),...d]:[...u16(cod<<6|63),...u32(d.length),...d];
const rect=(x0,x1,y0,y1)=>{const w=BW(),k=nb([x0,x1,y0,y1]);w.bits(k,5);[x0,x1,y0,y1].forEach(v=>w.sb(v,k));return w.bytes()};
function gerarSWF({quadros=12,fps=12,w=200,h=120,som=false}={}){const T=20,dados=[];
 dados.push(...tag(9,[255,255,255]));                                  // SetBackgroundColor branco
 const L=60*T,A=40*T,sw=BW(),k=nb([L,A]);sw.bits(1,4);sw.bits(0,4);    // 1 bit de preenchimento, 0 de linha (depois dos arrays)
 sw.bits(0,1);sw.bits(0,1);sw.bits(0,1);sw.bits(1,1);sw.bits(0,1);sw.bits(1,1);sw.bits(1,5);sw.sb(0,1);sw.sb(0,1);sw.bits(1,1);   // style change: fillstyle1=1, moveto (0,0)
 const aresta=(dx,dy)=>{sw.bits(1,1);sw.bits(1,1);sw.bits(k-2,4);sw.bits(1,1);sw.sb(dx,k);sw.sb(dy,k)};aresta(L,0);aresta(0,A);aresta(-L,0);aresta(0,-A);
 sw.bits(0,6);const forma=sw.bytes();
 dados.push(...tag(2,[...u16(1),...rect(0,L,0,A),1,0,255,0,0,0,...forma]));       // DefineShape: 1 estilo sólido vermelho, 0 linhas
 if(som){const n=11025,pcm=[];for(let i=0;i<n;i++){const v=Math.round(12000*Math.sin(i*2*Math.PI*440/22050));pcm.push(v&255,(v>>8)&255)}dados.push(...tag(14,[...u16(2),0x3A,n&255,(n>>8)&255,0,0,...pcm]))}   // DefineSound: PCM little-endian (3), 22 kHz, 16 bits, mono
 const mat=(x,y)=>{const m=BW(),q=nb([x,y]);m.bits(0,1);m.bits(0,1);m.bits(q,5);m.sb(x,q);m.sb(y,q);return m.bytes()};
 for(let i=0;i<quadros;i++){const x=Math.round((w-60)*20*i/Math.max(1,quadros-1)),y=30*T;
  if(som&&i===3)dados.push(...tag(15,[...u16(2),0]));dados.push(...tag(26,i===0?[0x06,...u16(1),...u16(1),...mat(x,y)]:[0x05,...u16(1),...mat(x,y)]));dados.push(...tag(1,[]))}
 dados.push(...tag(0,[]));
 const cab=[...rect(0,w*T,0,h*T),...u16(fps*256),...u16(quadros)],total=8+cab.length+dados.length;
 return new Uint8Array([0x46,0x57,0x53,10,...u32(total),...cab,...dados])}
/** percorre as tags e confere o tamanho; devolve {ok,tags,quadros} */
function validarSWF(u){if(u[0]!==0x46||u[1]!==0x57||u[2]!==0x53)return{ok:false,erro:'assinatura'};const dv=new DataView(u.buffer,u.byteOffset,u.byteLength);if(dv.getUint32(4,true)!==u.length)return{ok:false,erro:'tamanho'};
 const nbits=u[8]>>3;let p=8+Math.ceil((5+4*nbits)/8)+4,tags=0,quadros=0;while(p<u.length){const h=dv.getUint16(p,true),c=h>>6;let l=h&63;p+=2;if(l===63){l=dv.getUint32(p,true);p+=4}p+=l;tags++;if(c===1)quadros++;if(c===0)break}
 return{ok:p===u.length,tags,quadros,erro:p===u.length?null:'tags não fecham'}}
window.__swfTeste={gerarSWF,validarSWF};
})();
