/* Pele por pesos de esqueleto: node teste-malha-pele.js */
global.window=global;global.document=undefined;
require('./nucleo2d.js');require('./estudio-pro.js');const N=window.Estudio2D;let falhas=0;
const ok=(n,c,x)=>{console.log((c?'ok ':'FALHOU ')+n+(c?'':' '+JSON.stringify(x)));if(!c)falhas++};
/* perna de 2 ossos: coxa (raiz→joelho, 100 px) e canela (joelho→pé, 100 px) apontando para baixo; imagem da coxa cobre os dois (200 px) para ver a dobra */
const im=(w,h)=>({tipo:'imagem',rec:'r',w:30,ix:0,iy:-15,iw:w,ih:h});
const o=N.objeto('boneco','perna',{partes:[{id:'raiz',pai:null,x:0,y:0,rot:90,comp:1,z:0,desenho:{tipo:'linha',w:1}},{id:'coxa',pai:'raiz',x:0,y:0,rot:0,comp:100,z:1,desenho:im(200,30)},{id:'canela',pai:'coxa',x:100,y:0,rot:0,comp:100,z:2,desenho:im(100,30)}]});
const coxa=N.parte(o,'coxa');coxa.desenho.malha=N.novaMalha(8,2);
const P=N.pesosAuto(o,coxa,{dureza:3});
ok('pesos criados: ossos = própria parte, pai e filho',P.ossos[0]==='coxa'&&P.ossos.includes('raiz')&&P.ossos.includes('canela'),P.ossos);
ok('cada vértice soma 1',P.w.every(w=>Math.abs(w.reduce((a,b)=>a+b,0)-1)<.01));
const ic=P.ossos.indexOf('canela'),k=(i,j)=>j*9+i;
ok('perto do ombro domina a coxa; na ponta (joelho em diante) domina a canela',P.w[k(0,1)][0]>.7&&P.w[k(8,1)][ic]>.6,[P.w[k(0,1)],P.w[k(8,1)]]);
ok('o peso da canela cresce de forma contínua ao longo da imagem',[...Array(9).keys()].map(i=>P.w[k(i,1)][ic]).every((v,i,a)=>i===0||v>=a[i-1]-.001));
/* dobra o joelho 60° */
N.chave(o,'p:canela',0,0,'linear');N.chave(o,'p:canela',10,60,'linear');const e=N.estado(o,10),e0=N.estado(o,0);
const sk=N.pele(coxa,coxa.desenho.malha,e,0,-15),sk0=N.pele(coxa,coxa.desenho.malha,e0,0,-15);
const V=(i,j,f)=>{const v=N.vertice(coxa.desenho.malha,i,j,200,30,0,0,0);return f?f(v,j*9+i):v};
const p0=V(8,1,sk0),r=V(8,1);
ok('em repouso a pele não muda nada (pose de repouso = identidade)',Math.hypot(p0[0]-r[0],p0[1]-r[1])<1e-6,[p0,r]);
const pf=V(8,1,sk),pm=V(4,1,sk);
ok('com o joelho dobrado a ponta da imagem acompanha a canela (sai da reta)',Math.abs(pf[1]-r[1])>20,[pf,r]);
ok('o meio da imagem (perto do joelho) dobra menos que a ponta: dobra suave',Math.abs(pm[1]-V(4,1)[1])<Math.abs(pf[1]-r[1]),[pm,pf]);
ok('a base da imagem (ombro) não se mexe',Math.hypot(V(0,1,sk)[0]-V(0,1)[0],V(0,1,sk)[1]-V(0,1)[1])<1,[V(0,1,sk),V(0,1)]);
/* pintura de pesos */
const m=coxa.desenho.malha;N.pintarPeso(m,ic,0,1,1,1);ok('pintar peso 1 da canela no ombro',Math.abs(m.pesos.w[k(0,1)][ic]-1)<.001&&Math.abs(m.pesos.w[k(0,1)].reduce((a,b)=>a+b,0)-1)<.01,m.pesos.w[k(0,1)]);
N.pintarPeso(m,ic,0,1,0,1);ok('pintar peso 0 devolve o peso aos outros ossos e soma continua 1',m.pesos.w[k(0,1)][ic]===0&&Math.abs(m.pesos.w[k(0,1)].reduce((a,b)=>a+b,0)-1)<.01,m.pesos.w[k(0,1)]);
/* serialização e remoção */
const c=JSON.parse(JSON.stringify(o)),sk2=N.pele(N.parte(c,'coxa'),N.parte(c,'coxa').desenho.malha,N.estado(c,10),0,-15);ok('pesos sobrevivem a salvar/abrir',typeof sk2==='function');
N.removerPesos(m);ok('remover pesos volta ao desenho normal',N.pele(coxa,m,e,0,-15)===null);
/* a pele respeita escala do osso filho e flexão da malha juntas */
N.pesosAuto(o,coxa);N.chave(o,'ps:canela',10,1.5,'linear');N.chave(o,'ps:canela',0,1,'linear');const e3=N.estado(o,10),s3=N.pele(coxa,m,e3,0,-15);const q=V(8,1,s3);ok('escala do osso filho entra na pele sem NaN',isFinite(q[0])&&isFinite(q[1]),q);
process.exit(falhas?1:0);
