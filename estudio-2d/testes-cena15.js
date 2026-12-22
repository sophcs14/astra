/* Cena de validação (15 s): expressões, fala, levitação, magias, câmera, luz, sombras, paralaxe e teletransporte.
   Uso no console do Estúdio: montarCena15('desenho') ou montarCena15('simples'). Cria uma cena nova; não mexe nas outras. */
window.montarCena15=(estilo='desenho')=>{const E=window.__estudio,N=window.Estudio2D,P=E.P;E.guardar();
 const cn=N.cena('Magia 15s');cn.duracao=360;cn.fundo='#1d2448';cn.chao=600;P.cenas.push(cn);
 const forma=(nome,tipo,w,h,cor,x,y,prof,extra={})=>{const o=N.objeto('forma',nome,{forma:{tipo,w,h,cor,...extra}});o.base.x=x;o.base.y=y;if(prof)o.prof=prof;o.vida=false;cn.objetos.push(o);return o};
 forma('Céu','ret',2400,1400,'#2b3570',640,300,6);forma('Lua','elipse',120,120,'#fff3c8',1020,140,5);
 forma('Montanha 1','elipse',900,420,'#3b3f86',250,620,3);forma('Montanha 2','elipse',1000,480,'#46408f',1050,640,3);
 forma('Colina','elipse',1700,360,'#2f6b5e',640,700,1.6);forma('Chão','ret',2600,300,'#3f8f6a',640,750,1);
 forma('Árvore tronco','ret',36,180,'#5b3b2a',90,520,1.2);forma('Árvore copa','elipse',200,170,'#2e7d55',90,420,1.2);
 const cr=forma('Cristal','elipse',46,74,'#9fe9ff',780,563,1,{borda:3,corBorda:'#e8fbff'});cr.vida=true;cr.levitavel=true;
 const cores={pelo:'#bfe9ff',sombra:'#93c9e6',crina:'#ff7f9e',crina2:'#ffd166',olho:'#5a3fa8',aura:'#ffb347',contorno:'#3d4f8f',marca:'#ffd166'};
 const L=estilo==='desenho'?N.poneiDesenho('Lumi',cores):N.alicornio('Lumi');L.auraCor='#5fe6dc';L.base.x=-160;L.base.esc=.9;L.base.y=600-N.alturaPata*.9;cn.objetos.push(L);
 forma('Arbusto frente','elipse',420,160,'#1f5a43',1180,740,.7);
 const sel=document.getElementById('cenaSel');sel.add(new Option('Magia 15s',P.cenas.length-1));sel.value=P.cenas.length-1;sel.dispatchEvent(new Event('change'));
 const r=N.roteiro(`0s Cena luz magica
0s Cena sombras
0s Cena fade
0s Lumi entra 430 por 2.5s
2.6s Lumi surpresa
3.1s Lumi fala "Um cristal mágico!"
4.6s Lumi feliz
5s Lumi levita Cristal 150 por 3s
5s Câmera zoom 1.3 em Cristal por 2s
8.3s Lumi brilho em Cristal por 1.5s
9.2s Lumi escudo por 1.6s
10.3s Lumi orbe em Cristal por 1s
11.2s Lumi explosao em Cristal por 1.2s
11.6s Lumi solta Cristal
12.2s Lumi teleporta 280 por 1.2s
13.4s Lumi feliz
13.4s Câmera zoom 1 por 1s
14.2s Lumi pisca`,cn,{fps:24});E.desenhar();return r};
/** Folha de contato com quadros da cena atual (para conferir sem tocar o vídeo inteiro). */
window.folhaCena=(qs,esc=.36,rec=null)=>{const E=window.__estudio,cn=E.cena(),W=E.P.largura,H=E.P.altura,cols=3,rows=Math.ceil(qs.length/cols),fl=document.createElement('canvas');fl.width=W*esc*cols;fl.height=H*esc*rows;const g=fl.getContext('2d'),t=document.createElement('canvas');t.width=W;t.height=H;const c=t.getContext('2d');
 qs.forEach((q,i)=>{c.setTransform(1,0,0,1,0,0);E.desenharCena(c,cn,q);const x=(i%cols)*W*esc,y=Math.floor(i/cols)*H*esc;if(rec)g.drawImage(t,rec[0],rec[1],rec[2],rec[3],x,y,W*esc,H*esc);else g.drawImage(t,x,y,W*esc,H*esc);g.fillStyle='#fff';g.font='16px sans-serif';g.fillText((q/24).toFixed(1)+'s',x+6,y+18)});
 let im=document.getElementById('folha');if(!im){im=document.createElement('img');im.id='folha';im.style.cssText='position:fixed;left:0;top:0;z-index:9999;width:100vw;background:#000';im.onclick=()=>im.remove();document.body.appendChild(im)}im.src=fl.toDataURL();return'ok'};
