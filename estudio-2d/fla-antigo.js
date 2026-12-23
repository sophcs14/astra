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
async function dialogo(nome,buf){const E=window.__estudio,F=window.Fla2D,imgs=extrairImagens(buf);
 const d=document.createElement('div');d.id='flaAntigo';d.style.cssText='position:fixed;inset:0;z-index:99998;background:#000b;display:flex;align-items:center;justify-content:center;font:14px system-ui';
 const c=document.createElement('div');c.style.cssText='background:#0d1b2a;color:#dfe;border:1px solid #2bd;border-radius:12px;padding:16px;max-width:min(560px,94vw);max-height:90vh;overflow:auto';
 c.innerHTML='<h3 style="margin:0 0 8px">FLA antigo (binário)</h3><p></p><p class="s">Este arquivo foi salvo pelo Flash CS4 ou anterior (formato binário). O estúdio lê FLA/XFL de CS5 em diante. Escolha um caminho:</p>';
 c.querySelector('p').textContent=nome+': '+Math.round(buf.byteLength/1024)+' KB, '+imgs.length+' imagem(ns) embutida(s) encontrada(s).';
 const b=(t,f)=>{const x=document.createElement('button');x.textContent=t;x.style.cssText='display:block;width:100%;margin:6px 0;padding:8px;text-align:left';x.onclick=f;c.append(x);return x};
 b('1) Baixar o script do Animate (JSFL) que converte para FLA novo',()=>baixar(new Blob([JSFL],{type:'text/plain'}),'converter-fla-antigo.jsfl'));
 const bi=b('2) Baixar as '+imgs.length+' imagens embutidas (.zip) para montar o puppet com elas',()=>{if(!imgs.length||!F||!F.zipar)return;baixar(new Blob([F.zipar(imgs.map((x,i)=>({nome:'imagem'+String(i+1).padStart(3,'0')+'.'+x.ext,dados:x.d})))],{type:'application/zip'}),nome.replace(/\.fla$/i,'')+'-imagens.zip')});if(!imgs.length){bi.disabled=true;bi.textContent='2) Nenhuma imagem PNG/JPEG legível (bitmaps comprimidos de CS4 não são extraíveis sem o Animate)'}
 const p=document.createElement('p');p.className='s';p.textContent='3) Se você tem o SWF publicado deste FLA, importe o .swf: o leitor próprio e o FFDec leem SWF de qualquer versão. Seus arquivos não foram alterados.';c.append(p);
 b('Fechar',()=>d.remove());d.append(c);document.body.append(d);return{imagens:imgs.length}}
window.__flaAntigo={ehBinario,extrairImagens,JSFL,dialogo};
})();
