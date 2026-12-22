/* Estúdio 2D — aba fixa "MLP": acesso direto à biblioteca de puppets (a mesma da 🗂), sem janela por cima do palco.
   Personagem > tipo (puppets, bocas, olhos, expressões, corpo, acessórios, cenários, objetos, poses) > ângulo, com pesquisa,
   miniaturas, arrastar para o palco (mouse ou alça ✥ no toque), importar/guardar sem perguntas soltas e atalhos de movimento,
   magia, teletransporte e voo. Só acrescenta interface: não muda o formato dos projetos nem da biblioteca (IndexedDB astra-biblioteca2d).
   Painel lateral ajustável (arraste a borda; duplo clique volta ao padrão). */
(()=>{'use strict';
const N=window.Estudio2D,E=()=>window.__estudio,$=i=>document.getElementById(i);if(!N||!N.biblioteca2||!E())return;
const B=N.biblioteca2,el=(t,txt,a={})=>{const e=document.createElement(t);if(txt!=null)e.textContent=txt;Object.assign(e,a);return e};
const aviso=(t,ms)=>E().aviso(t,ms);
const CATS={puppet:'Puppets',boca:'Bocas',olho:'Olhos',expr:'Expressões',cabeca:'Cabeças',crina:'Crinas',cauda:'Caudas',pata:'Patas',asa:'Asas',acessorio:'Acessórios',fundo:'Cenários',objeto:'Objetos'};
const ANG={frente:'Frente',perfil:'Perfil',costas:'Costas',tres:'3/4'};
const TIPOS=[['puppet','Puppets'],['boca','Bocas'],['olho','Olhos'],['expr','Expressões'],['corpo','Partes do corpo'],['acessorio','Acessórios'],['fundo','Cenários'],['objeto','Objetos'],['pose','Poses']];
const CORPO=['cabeca','crina','cauda','pata','asa'];
const LS=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);v===null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch(e){return null}};
let F={pasta:'',tipo:'',ang:'',q:''};try{F={...F,...JSON.parse(LS('estudio.mlp')||'{}')}}catch(e){}
const gF=()=>LS('estudio.mlp',JSON.stringify(F));

/* ---------- estilo ---------- */
document.head.append(Object.assign(el('style'),{textContent:`
body{grid-template-columns:52px minmax(0,1fr) var(--lado,clamp(230px,22vw,320px))!important}
@media (max-width:1100px){body{grid-template-columns:46px minmax(0,1fr) var(--lado,230px)!important}}
#abas{position:sticky;top:-10px;z-index:6;display:flex;gap:6px;margin:-10px -10px 0;padding:8px 10px;background:var(--c);border-bottom:1px solid var(--l)}
#abas button{flex:1;min-height:38px;font-size:14px;font-weight:700}#abas button.on{background:var(--a2);border-color:var(--a2);color:#04201c}
#bMLP{background:var(--a2);border-color:var(--a2);color:#04201c;font-weight:700}
#mlp{display:none;flex-direction:column;gap:8px}aside.modoMLP #mlp{display:flex}aside.modoMLP>:not(#abas):not(#mlp){display:none!important}
#mlp h3{margin:2px 0;font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--s)}
#mlp .chips{display:flex;gap:4px;flex-wrap:wrap}#mlp .chips button{padding:2px 8px;min-height:28px;font-size:12px;border-radius:14px}#mlp .chips button.on{background:var(--a2);border-color:var(--a2);color:#04201c;font-weight:600}
#mlpGrade{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:6px;max-height:44vh;overflow:auto;padding:2px;align-content:start;border:1px solid var(--l);border-radius:8px;background:var(--f)}
#mlpGrade .vazio{grid-column:1/-1;padding:12px;color:var(--s)}
.mlpCard{position:relative;border:1px solid var(--l);border-radius:8px;padding:4px;background:var(--c2);cursor:pointer;touch-action:pan-y;user-select:none}
.mlpCard:hover{border-color:var(--a2)}.mlpCard img{width:100%;height:78px;object-fit:contain;background:repeating-conic-gradient(#0002 0 25%,#0000 0 50%) 0/14px 14px;border-radius:4px;pointer-events:none}
.mlpCard b{display:block;font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mlpCard small{display:block;font-size:10px;color:var(--s);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mlpCard .mlpAlca{position:absolute;right:2px;top:2px;min-height:26px;min-width:26px;padding:0;font-size:14px;touch-action:none;cursor:grab;background:#000a}
.mlpCard .mlpMenu{position:absolute;left:2px;top:2px;min-height:26px;min-width:26px;padding:0;background:#000a}
#mlp details{border:1px solid var(--l);border-radius:8px;padding:6px 8px;background:var(--c2)}#mlp summary{cursor:pointer;font-weight:700;padding:4px 0;min-height:28px}
#mlp .bts{display:flex;gap:4px;flex-wrap:wrap;margin:4px 0}#mlp .bts button{flex:1 1 auto;min-width:74px;padding:3px 6px}
#mlp .par{display:grid;grid-template-columns:auto 1fr;gap:4px 8px;align-items:center;margin:4px 0}#mlp .par input,#mlp .par select{width:100%}
#mlpFant{position:fixed;z-index:99;width:84px;opacity:.85;pointer-events:none;border:2px solid var(--a2);border-radius:8px;background:#000a}
#asRes{position:fixed;z-index:40;width:10px;cursor:ew-resize;touch-action:none;background:linear-gradient(var(--l),var(--l)) center/3px 46px no-repeat}#asRes:hover{background-color:#fff2}
@media (any-pointer:coarse){#asRes{width:18px}#mlp .chips button{min-height:36px;font-size:14px;padding:4px 12px}.mlpCard .mlpAlca,.mlpCard .mlpMenu{min-height:34px;min-width:34px}#abas button{min-height:46px}}`}));

/* ---------- abas fixas Painel | MLP ---------- */
const aside=document.querySelector('aside');
const abas=el('div',null,{id:'abas'}),bP=el('button','⚙ Painel',{title:'Projeto, objeto, boneco, chaves'}),bM=el('button','🦄 MLP',{title:'Puppets, partes, poses e atalhos'});abas.append(bP,bM);
const mlp=el('div',null,{id:'mlp'});aside.prepend(abas);aside.append(mlp);
const hb=el('button','🦄 MLP',{id:'bMLP',title:'Abrir a aba MLP (puppets, atalhos de magia e voo)'});document.querySelector('header').insertBefore(hb,$('bDesemp'));
let modo=LS('estudio.aba')||'mlp';
const larg=m=>+LS('estudio.lado.'+m)||(m==='mlp'?Math.min(420,Math.round(innerWidth*.36)):0);
const aplicarLado=()=>{const w=larg(modo);if(w)document.documentElement.style.setProperty('--lado',w+'px');else document.documentElement.style.removeProperty('--lado');posRes();requestAnimationFrame(()=>dispatchEvent(new Event('resize')))};
const abrirAba=m=>{modo=m;LS('estudio.aba',m);aside.classList.toggle('modoMLP',m==='mlp');bM.classList.toggle('on',m==='mlp');bP.classList.toggle('on',m!=='mlp');aplicarLado();if(m==='mlp')render(true)};
bP.onclick=()=>abrirAba('painel');bM.onclick=()=>abrirAba('mlp');hb.onclick=()=>abrirAba('mlp');
/* borda ajustável */
const res=el('div',null,{id:'asRes',title:'Arraste para ajustar a largura do painel (duplo clique: padrão)'});document.body.append(res);
function posRes(){const b=aside.getBoundingClientRect();res.style.left=Math.round(b.left-5)+'px';res.style.top=Math.round(b.top)+'px';res.style.height=Math.round(b.height)+'px'}
res.addEventListener('pointerdown',e=>{res.setPointerCapture(e.pointerId);const mv=ev=>{const w=Math.max(220,Math.min(Math.round(innerWidth*.62),760,innerWidth-ev.clientX));LS('estudio.lado.'+modo,w);aplicarLado()},up=()=>{res.removeEventListener('pointermove',mv);res.removeEventListener('pointerup',up)};res.addEventListener('pointermove',mv);res.addEventListener('pointerup',up)});
res.ondblclick=()=>{LS('estudio.lado.'+modo,null);aplicarLado()};
addEventListener('resize',posRes);new ResizeObserver(posRes).observe(aside);

/* ---------- estrutura do painel MLP ---------- */
const busca=el('input',null,{type:'search',placeholder:'🔍 Pesquisar personagem, parte, pose…',value:F.q,style:'width:100%'});
const cP=el('div',null,{className:'chips'}),cT=el('div',null,{className:'chips'}),cA=el('div',null,{className:'chips'}),grade=el('div',null,{id:'mlpGrade'});
const imp=el('details'),atl=el('details');atl.open=true;
mlp.append(busca,el('h3','Personagem'),cP,el('h3','Tipo'),cT,el('h3','Ângulo'),cA,grade,imp,atl);
let itens=[],sig='';
const chip=(box,txt,on,fn,n)=>{const b=el('button',n!=null?txt+' '+n:txt,{className:on?'on':''});b.onclick=fn;box.append(b)};
const tipoDe=x=>CORPO.includes(x.cat)?'corpo':x.cat;
const filtrados=(ign={})=>{const q=F.q.trim().toLowerCase();return itens.filter(x=>(ign.pasta||!F.pasta||x.pasta===F.pasta)&&(ign.tipo||!F.tipo||tipoDe(x)===F.tipo)&&(ign.ang||!F.ang||x.angulo===F.ang)&&(!q||(x.nome+' '+x.pasta+' '+CATS[x.cat]).toLowerCase().includes(q)))};
busca.oninput=()=>{F.q=busca.value;gF();clearTimeout(busca.t);busca.t=setTimeout(()=>render(true),200)};

async function render(forca){if(modo!=='mlp')return;const todos=(await B.todos()).filter(x=>!x.lixeira),s=todos.length+':'+todos.reduce((a,x)=>Math.max(a,x.criado||0),0)+':'+todos.map(x=>x.pasta+x.nome+x.cat+x.angulo).join('|').length;if(!forca&&s===sig)return;sig=s;itens=todos;
 const pastas=[...new Set(itens.map(x=>x.pasta))].sort((a,b)=>a.localeCompare(b));cP.replaceChildren();chip(cP,'Todos',!F.pasta,()=>{F.pasta='';gF();render(true)},itens.length);for(const p of pastas)chip(cP,p,F.pasta===p,()=>{F.pasta=p;gF();render(true)},itens.filter(x=>x.pasta===p).length);
 cT.replaceChildren();chip(cT,'Tudo',!F.tipo,()=>{F.tipo='';gF();render(true)});for(const[k,t]of TIPOS)chip(cT,t,F.tipo===k,()=>{F.tipo=k;gF();render(true)},k==='pose'?(E().P.poses||[]).length:filtrados({tipo:1}).filter(x=>tipoDe(x)===k).length);
 cA.replaceChildren();chip(cA,'Todos',!F.ang,()=>{F.ang='';gF();render(true)});for(const[k,t]of Object.entries(ANG))chip(cA,t,F.ang===k,()=>{F.ang=k;gF();render(true)});
 listaPastas();desenharGrade()}
function desenharGrade(){grade.replaceChildren();if(F.tipo==='pose')return desenharPoses();const v=filtrados().sort((a,b)=>a.pasta.localeCompare(b.pasta)||a.cat.localeCompare(b.cat)||a.nome.localeCompare(b.nome));
 if(!v.length)grade.append(el('div',itens.length?'Nada com esses filtros.':'A biblioteca está vazia. Use "Importar e guardar" abaixo, ou "Puppets baixados".',{className:'vazio'}));
 for(const x of v){const c=el('div',null,{className:'mlpCard',title:x.nome+' — toque/clique para usar; arraste para o palco'});c.dataset.id=x.id;
  c.append(el('img',null,{src:x.mini||'',alt:'',loading:'lazy'}),el('b',x.nome),el('small',CATS[x.cat]+(x.angulo?' · '+ANG[x.angulo]:'')+' · '+x.pasta),el('button','✥',{className:'mlpAlca',title:'Segure e arraste para o palco'}),el('button','⋯',{className:'mlpMenu',title:'Renomear, mover, adicionar como ângulo, lixeira'}));
  c.querySelector('.mlpMenu').onclick=e=>{e.stopPropagation();menu(x)};c.onclick=()=>{if(moveu)return;usar(x)};grade.append(c)}}
async function usar(x,pos){try{const r=await N.usarItem(x.id,pos);if(r?.variante)aviso('Virou o desenho '+r.variante+' de '+r.grupo+': escolha em Painel › Boneco › Trocas.',6000);else if(x.tipo==='parte')aviso('Parte aplicada ao boneco selecionado.',3000);else aviso(x.nome+' no palco.',2200)}catch(e){aviso('Não deu certo: '+e.message,6000)}}
async function menu(x){const o=prompt('1 Renomear · 2 Mover (pasta/ângulo/categoria) · 3 Adicionar como ângulo do boneco selecionado · 4 Lixeira\nDigite o número:','1');if(!o)return;try{
 if(o==='1'){const n=prompt('Novo nome:',x.nome);if(n){x.nome=n.trim();await B.por(x)}}
 else if(o==='2'){const p=prompt('Pasta (personagem):',x.pasta);if(!p)return;x.pasta=p.trim();const a=prompt('Ângulo: '+Object.keys(ANG).join(', ')+' (ou vazio):',x.angulo);if(a!=null&&(a===''||ANG[a.trim()]))x.angulo=a.trim();const k=prompt('Categoria: '+Object.keys(CATS).join(', '),x.cat);if(k&&CATS[k.trim()])x.cat=k.trim();await B.por(x)}
 else if(o==='3'){const es=E(),b=es.sel&&es.obj(es.sel);if(x.tipo!=='puppet')throw Error('só puppets completos viram ângulo');if(b?.tipo!=='boneco')throw Error('selecione antes o boneco no palco');const n=await N.adicionarAngulo(b,x.id);aviso('Ângulo '+(n-1)+' adicionado: troque em Painel › Objeto › Ângulo, com chave no quadro.',6000)}
 else if(o==='4'){if(confirm('Mandar "'+x.nome+'" para a lixeira da biblioteca? Dá para recuperar em 🗂.')){x.lixeira=Date.now();await B.por(x)}}
 }catch(e){aviso('Não deu certo: '+e.message,6000)}render(true)}

/* ---------- poses do projeto ---------- */
function desenharPoses(){const es=E(),P=es.P,o=es.sel&&es.obj(es.sel),ok=o?.tipo==='boneco';
 const nome=el('input',null,{placeholder:'Nome da pose',style:'flex:1'}),g=el('button','Guardar pose do boneco',{className:'p'});g.onclick=()=>{if(!ok)return aviso('Selecione um boneco no palco.');es.guardar();P.poses.push({nome:nome.value.trim().slice(0,30)||'Pose '+(P.poses.length+1),pose:N.pose(o,es.f)});es.painel();render(true)};
 const t=el('div',null,{className:'vazio'});t.style.cssText='grid-column:1/-1;display:flex;gap:4px';t.append(nome,g);grade.append(t);
 if(!P.poses.length)grade.append(el('div','Nenhuma pose guardada neste projeto. Pose o boneco e guarde.',{className:'vazio'}));
 P.poses.forEach((ps,i)=>{const r=el('div');r.style.cssText='grid-column:1/-1;display:flex;gap:4px;align-items:center';const b=(tx,f)=>{const k=el('button',tx);k.onclick=()=>{if(!ok)return aviso('Selecione um boneco no palco.');es.guardar();f();es.painel();es.desenhar()};return k};
  r.append(el('span',ps.nome,{style:'flex:1;overflow:hidden;text-overflow:ellipsis'}),b('Aplicar',()=>aviso(N.aplicarPose(o,es.f,ps.pose)+' partes posadas')),b('Espelhada',()=>N.aplicarPose(o,es.f,N.poseEspelhada(ps.pose))),b('×',()=>{P.poses.splice(i,1);render(true)}));grade.append(r)})}

/* ---------- arrastar para o palco (mouse: o cartão todo; toque: a alça ✥) ---------- */
let dr=null,moveu=false;
grade.addEventListener('pointerdown',e=>{const c=e.target.closest('.mlpCard');if(!c||e.target.closest('.mlpMenu'))return;if(e.pointerType!=='mouse'&&!e.target.closest('.mlpAlca'))return;moveu=false;dr={id:c.dataset.id,x:e.clientX,y:e.clientY,g:null,src:c.querySelector('img').src};c.setPointerCapture(e.pointerId)});
grade.addEventListener('pointermove',e=>{if(!dr)return;if(!dr.g&&Math.hypot(e.clientX-dr.x,e.clientY-dr.y)>6){moveu=true;dr.g=el('img',null,{id:'mlpFant',src:dr.src});document.body.append(dr.g)}if(dr.g){dr.g.style.left=(e.clientX-42)+'px';dr.g.style.top=(e.clientY-42)+'px'}});
const fim=async e=>{if(!dr)return;const d=dr;dr=null;if(!d.g)return;d.g.remove();const r=$('palco').getBoundingClientRect(),P=E().P;if(e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom){const x=itens.find(i=>i.id===d.id);if(x)await usar(x,{x:(e.clientX-r.left)*P.largura/r.width,y:(e.clientY-r.top)*P.altura/r.height})}setTimeout(()=>moveu=false,50)};
grade.addEventListener('pointerup',fim);grade.addEventListener('pointercancel',()=>{if(dr?.g)dr.g.remove();dr=null});

/* ---------- importar e guardar ---------- */
const lerURL=f=>new Promise((ok,er)=>{const l=new FileReader();l.onload=()=>ok(l.result);l.onerror=()=>er(l.error);l.readAsDataURL(f)});
const fPasta=el('input',null,{placeholder:'Personagem (pasta)',value:LS('estudio.mlp.pasta')||''}),dl=el('datalist',null,{id:'mlpPastas'});
const fCat=el('select'),fAng=el('select');fPasta.setAttribute('list','mlpPastas');for(const[k,t]of Object.entries(CATS))if(k!=='puppet')fCat.append(new Option(t,k));fCat.value='acessorio';fAng.append(new Option('(sem ângulo)',''));for(const[k,t]of Object.entries(ANG))fAng.append(new Option(t,k));
function listaPastas(){dl.replaceChildren(...[...new Set(itens.map(x=>x.pasta))].map(p=>new Option(p)))}
const pastaAtual=o=>(fPasta.value.trim()||F.pasta||o?.biblioteca?.pasta||o?.nome||'Geral');
const lembrar=()=>LS('estudio.mlp.pasta',fPasta.value.trim());fPasta.onchange=lembrar;
const faz=(rot,tit,fn,cls)=>{const b=el('button',rot,{title:tit,className:cls||''});b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){aviso('Não deu certo: '+e.message,6000)}b.disabled=false;lembrar();render(true)};return b};
const sel=()=>{const es=E();return es.sel&&es.obj(es.sel)};
async function importar(arqs){const pasta=pastaAtual(),ang=fAng.value;let n=0;const pr=window.prompt;
 for(const f of arqs){try{if(/\.fla$/i.test(f.name)){window.prompt=(m,d)=>d;let o;try{o=await window.__estudioFLA(f.name,await f.arrayBuffer())}finally{window.prompt=pr}if(!o)continue;const cn=E().cena();cn.objetos.splice(cn.objetos.indexOf(o),1);const it=await N.guardarPuppet(o,{pasta,angulo:ang,nome:f.name.replace(/\.fla$/i,'')});n++;void it}
  else if(/^image\//.test(f.type)||/\.(png|jpe?g|webp|svg)$/i.test(f.name)){if(/svg/i.test(f.type)||/\.svg$/i.test(f.name)){if(N.limparSVG)N.limparSVG(await f.text())}const it=await N.guardarImagem(await lerURL(f),{cat:fCat.value,pasta,nome:f.name.replace(/\.\w+$/,'')});if(ang){it.angulo=ang;await B.por(it)}n++}
  else aviso('Tipo não aceito: '+f.name,4000)}catch(e){window.prompt=pr;aviso(f.name+': '+e.message,6000)}}
 if(n)aviso(n+' item(ns) guardado(s) em "'+pasta+'".',4000);lembrar();render(true)}
const bi=faz('📥 Importar arquivos (.fla, png, jpg, webp, svg)','.fla vira puppet completo; imagens entram na categoria escolhida',()=>new Promise(ok=>{const i=el('input',null,{type:'file',accept:'.fla,.png,.jpg,.jpeg,.webp,.svg',multiple:true});i.onchange=async()=>{await importar([...i.files]);ok()};i.oncancel=ok;i.click()}),'p');
imp.append(el('summary','📥 Importar e guardar'),el('div',null,{className:'par'}),dl);
const par=imp.querySelector('.par');par.append(el('span','Personagem'),fPasta,el('span','Categoria'),fCat,el('span','Ângulo'),fAng);
const bts=el('div',null,{className:'bts'});bts.append(bi,
 faz('💾 Guardar boneco','Guarda o boneco selecionado inteiro, sem as chaves de animação',async()=>{const o=sel();if(o?.tipo!=='boneco')throw Error('selecione um boneco no palco');await N.guardarPuppet(o,{pasta:pastaAtual(o),angulo:fAng.value,nome:o.nome});aviso('Puppet guardado em "'+pastaAtual(o)+'".',3500)}),
 faz('💾 Guardar parte','Guarda a parte escolhida em Painel › Boneco › Parte, com as filhas, na categoria acima',async()=>{const o=sel(),pid=$('bParte')?.value;if(o?.tipo!=='boneco'||!pid)throw Error('selecione o boneco e a parte (Painel › Boneco › Parte)');await N.guardarParte(o,pid,{cat:fCat.value,pasta:pastaAtual(o),angulo:fAng.value});aviso('Parte guardada.',3000)}),
 faz('💾 Guardar objeto/cenário','Guarda o desenho, imagem ou forma selecionado (use Categoria: Cenários para fundo)',async()=>{const es=E(),o=sel();if(!o||o.tipo==='boneco')throw Error('selecione um desenho, imagem ou forma no palco');const cn=N.cena('x');cn.fundo='#00000000';cn.objetos=[o];const c=document.createElement('canvas');c.width=es.P.largura;c.height=es.P.altura;es.desenharCena(c.getContext('2d'),cn,es.f);const h=document.createElement('canvas');h.width=c.width/2;h.height=c.height/2;h.getContext('2d').drawImage(c,0,0,h.width,h.height);const it=await N.guardarImagem(h.toDataURL(),{cat:fCat.value,pasta:pastaAtual(),nome:o.nome});if(fAng.value){it.angulo=fAng.value;await B.por(it)}aviso('Guardado.',3000)}),
 faz('Puppets baixados','Coloca os puppets de puppets-baixados, cada um na pasta do personagem (só dentro da Astra)',async()=>{const f=await N.carregarBaixados(t=>aviso(t,8000));aviso(f.length?'Na biblioteca: '+f.join(', '):'Os puppets baixados já estão na biblioteca.',5000)}),
 faz('🗂 Mais opções','Biblioteca completa: lixeira, exportar e importar biblioteca, busca de imagens livres',async()=>{window.__biblioteca2?.abrir()}));
imp.append(bts,el('p','Dica: arraste arquivos do computador para cá para importar com os valores acima.',{className:'s'}));
mlp.addEventListener('dragover',e=>{if([...(e.dataTransfer?.types||[])].includes('Files'))e.preventDefault()});
mlp.addEventListener('drop',e=>{if(e.dataTransfer?.files?.length){e.preventDefault();importar([...e.dataTransfer.files])}});

/* ---------- atalhos: movimento, magia, teletransporte, voo ---------- */
const pDist=el('input',null,{type:'number',value:300,min:0,step:50}),pAlt=el('input',null,{type:'number',value:140,min:0,step:10}),pDur=el('input',null,{type:'number',value:2,min:.3,max:30,step:.5}),pAlvo=el('select');
const quem=el('div',null,{className:'s'});
const alvos=()=>{const es=E(),o=sel(),v=['','(nenhum)'],l=[v,...es.cena().objetos.filter(x=>x!==o&&x.tipo!=='magia').map(x=>[x.id,x.nome])];if(pAlvo.dataset.k!==l.map(x=>x[0]).join())return pAlvo.dataset.k=l.map(x=>x[0]).join(),pAlvo.replaceChildren(...l.map(([a,b])=>new Option(b,a)))};
function roda(ac,resto,{alvo=false,exigeAlvo=false}={}){const es=E(),o=sel();if(o?.tipo!=='boneco')return aviso('Selecione um boneco no palco para usar os atalhos.');const al=pAlvo.value?es.cena().objetos.find(x=>x.id===pAlvo.value):null;if(exigeAlvo&&!al)return aviso('Escolha o Alvo (objeto) nos parâmetros.');
 const n0=o.nome,n1=al?.nome,fps=es.fps(),t=(es.f/fps).toFixed(3);o.nome='zzboneco';if(al)al.nome='zzalvo';let r;
 try{es.guardar();r=N.roteiro(t+'s zzboneco '+ac+' '+(resto||'')+(alvo&&al?' em zzalvo':''),es.cena(),{fps})}catch(e){aviso('Não deu certo: '+e.message,6000)}finally{o.nome=n0;if(al)al.nome=n1}
 es.desenhar();es.painel?.();if(r){const bad=r.find(x=>/^ignorado|^erro|^n[aã]o/i.test(x));aviso(bad?'Não deu certo: '+bad.replace(/zz(boneco|alvo)/g,'—'):ac+' aplicado a partir do quadro '+es.f+'.',bad?6000:3000)}}
function exec(acao,extra={}){const es=E(),o=sel();if(o?.tipo!=='boneco')return aviso('Selecione um boneco no palco para usar os atalhos.');const fps=es.fps();try{es.guardar();N.executar({acao,alvo:o.id,inicio:es.f,duracao:Math.max(2,Math.round(+pDur.value*fps)),...extra},es.cena(),{fps});es.desenhar();es.painel?.();aviso(acao+' aplicado a partir do quadro '+es.f+'.',2800)}catch(e){aviso('Não deu certo: '+e.message,6000)}}
const d=()=>+pDist.value||0,a=()=>+pAlt.value||0,u=()=>' por '+(+pDur.value||2)+'s';
const B2=(rot,tit,fn)=>{const b=el('button',rot,{title:tit});b.onclick=fn;return b};
const grp=(titulo,...bs)=>{const x=el('div');x.append(el('h3',titulo),Object.assign(el('div'),{className:'bts'}));x.querySelector('.bts').append(...bs);return x};
atl.append(el('summary','⚡ Atalhos (boneco selecionado, a partir do quadro atual)'),quem,
 Object.assign(el('div'),{className:'par'}),
 grp('Movimento',B2('➡ Andar','Anda para a direita',()=>roda('anda',d()+u())),B2('⬅ Andar','Anda para a esquerda',()=>roda('anda',d()+' esquerda'+u())),B2('➡ Correr','',()=>roda('corre',d()+u())),B2('⬅ Correr','',()=>roda('corre',d()+' esquerda'+u())),B2('👋 Acenar','',()=>exec('acenar')),B2('⤴ Pular','',()=>exec('pular',{altura:a()})),B2('👁 Piscar','',()=>roda('pisca','')) ),
 grp('Expressões',...['feliz','triste','brava','surpresa','neutra'].map(x=>B2(x[0].toUpperCase()+x.slice(1),'',()=>roda(x,'')))),
 grp('Magia',...['feixe','orbe','escudo','portal','brilho','explosao','onda','particulas'].map(x=>B2('✨ '+x[0].toUpperCase()+x.slice(1),'Alvo opcional (parâmetros acima)',()=>roda(x,u(),{alvo:true}))),B2('🌟 Levitar','Levanta o Alvo com magia',()=>roda('levita',a()+u(),{alvo:true,exigeAlvo:true})),B2('⬇ Soltar','Solta o Alvo levitado',()=>roda('solta','',{alvo:true,exigeAlvo:true})),B2('💫 Aura','',()=>roda('aura',u()))),
 grp('Teletransporte',B2('⇢ Direita','',()=>roda('teleporta',d()+u())),B2('⇠ Esquerda','',()=>roda('teleporta',d()+' esquerda'+u()))),
 grp('Voo',B2('🕊 Voar','Sobe a altura indicada',()=>roda('voa',a()+u())),B2('🕊➡ Voar à frente','Sobe e avança a distância',()=>roda('voa',a()+' '+d()+u())),B2('⬇ Pousar','',()=>roda('pousa',u()))));
atl.querySelector('.par').append(el('span','Distância'),pDist,el('span','Altura'),pAlt,el('span','Duração (s)'),pDur,el('span','Alvo'),pAlvo);
atl.append(el('p','Cada atalho vira chaves normais na linha do tempo (dá para editar e desfazer com Ctrl+Z). Magia sem Alvo sai do chifre.',{className:'s'}));
setInterval(()=>{if(modo!=='mlp')return;const o=sel();quem.textContent=o?.tipo==='boneco'?'Boneco: '+o.nome+' · quadro '+E().f:'Nenhum boneco selecionado: clique num boneco no palco.';alvos()},400);
setInterval(()=>{if(modo==='mlp'&&!document.hidden)render(false)},2500);

abrirAba(modo);
window.__mlp={render,abrirAba,roda,importar,get filtro(){return F},get modo(){return modo}};
})();
