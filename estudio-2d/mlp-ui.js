/* Estúdio 2D — aba fixa "MLP", uma aba por personagem.
   Abra 🦄 MLP: há uma aba para cada personagem da biblioteca (os puppets já baixados entram sozinhos), mais "Cenários" e "Importar/Exportar".
   Na aba do personagem: clique no puppet (ou arraste) e ele entra no palco, selecionado. Abaixo ficam as abas do puppet:
   Bocas · Olhos · Expressões · Poses · Corpo · Acessórios · Ângulos · Atalhos (movimento, magia, teletransporte, voo).
   Só acrescenta interface: não muda o formato dos projetos nem da biblioteca (IndexedDB astra-biblioteca2d). Painel lateral ajustável. */
(()=>{'use strict';
const N=window.Estudio2D,E=()=>window.__estudio,$=i=>document.getElementById(i);if(!N||!N.biblioteca2||!E())return;
const B=N.biblioteca2,el=(t,txt,a={})=>{const e=document.createElement(t);if(txt!=null)e.textContent=txt;Object.assign(e,a);return e};
const aviso=(t,ms)=>E().aviso(t,ms);
const CATS={puppet:'Puppets',boca:'Bocas',olho:'Olhos',expr:'Expressões',cabeca:'Cabeças',crina:'Crinas',cauda:'Caudas',pata:'Patas',asa:'Asas',acessorio:'Acessórios',fundo:'Cenários',objeto:'Objetos'};
const ANG={frente:'Frente',perfil:'Perfil',costas:'Costas',tres:'3/4'};
const CORPO=['cabeca','crina','cauda','pata','asa'];
const SUBS=[['boca','👄 Bocas'],['olho','👁 Olhos'],['expr','🙂 Expressões'],['poses','🧍 Poses'],['corpo','🦄 Corpo'],['acessorio','🎀 Acessórios'],['angulos','🔄 Ângulos'],['atalhos','⚡ Atalhos']];
const GRUPO={boca:'bocaN',olho:'olhoN',expr:'exprN'};
const LS=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);v===null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch(e){return null}};
let F={tab:'',sub:'boca',q:'',ang:'',todos:false};try{F={...F,...JSON.parse(LS('estudio.mlp2')||'{}')}}catch(e){}
const gF=()=>LS('estudio.mlp2',JSON.stringify(F));
const sel=()=>{const es=E();return es.sel&&es.obj(es.sel)};

/* ---------- estilo ---------- */
document.head.append(Object.assign(el('style'),{textContent:`
body{grid-template-columns:52px minmax(0,1fr) var(--lado,clamp(230px,22vw,320px))!important}
@media (max-width:1100px){body{grid-template-columns:46px minmax(0,1fr) var(--lado,230px)!important}}
#abas{position:sticky;top:-10px;z-index:6;display:flex;gap:6px;margin:-10px -10px 0;padding:8px 10px;background:var(--c);border-bottom:1px solid var(--l)}
#abas button{flex:1;min-height:38px;font-size:14px;font-weight:700}#abas button.on{background:var(--a2);border-color:var(--a2);color:#04201c;box-shadow:0 0 10px #5fd3c677}
#bMLP{background:var(--a2);border-color:var(--a2);color:#04201c;font-weight:700}
#mlp{display:none;flex-direction:column;gap:8px}aside.modoMLP #mlp{display:flex}aside.modoMLP>:not(#abas):not(#mlp){display:none!important}
#mlp h3{margin:2px 0;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--s)}
.mlpAbas{display:flex;gap:4px;overflow-x:auto;padding:2px 0 6px;scrollbar-width:thin;border-bottom:1px solid var(--l)}
.mlpAbas button{flex:0 0 auto;min-height:34px;padding:2px 12px;border-radius:8px 8px 0 0;border-bottom:2px solid transparent;font-size:13px;background:var(--c2);white-space:nowrap}
.mlpAbas button.on{background:linear-gradient(#5fd3c633,#5fd3c60d);border-color:var(--a2);color:#d6fffa;font-weight:700;box-shadow:0 -2px 12px #5fd3c655}
.mlpSub button.on{background:var(--a);border-color:var(--a);color:#231400}
#mlp .chips{display:flex;gap:4px;flex-wrap:wrap}#mlp .chips button{padding:2px 9px;min-height:28px;font-size:12px;border-radius:14px}#mlp .chips button.on{background:var(--a2);border-color:var(--a2);color:#04201c;font-weight:600}
.mlpGrade{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:6px;max-height:40vh;overflow:auto;padding:3px;align-content:start;border:1px solid var(--l);border-radius:8px;background:var(--f)}
.mlpGrade .vazio{grid-column:1/-1;padding:10px;color:var(--s);font-size:12px}
.mlpCard{position:relative;border:1px solid var(--l);border-radius:8px;padding:4px;background:var(--c2);cursor:pointer;touch-action:pan-y;user-select:none}
.mlpCard:hover{border-color:var(--a2);box-shadow:0 0 8px #5fd3c655}.mlpCard img{width:100%;height:78px;object-fit:contain;background:repeating-conic-gradient(#0002 0 25%,#0000 0 50%) 0/14px 14px;border-radius:4px;pointer-events:none}
.mlpCard b{display:block;font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mlpCard small{display:block;font-size:10px;color:var(--s);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mlpCard .mlpAlca,.mlpCard .mlpMenu{position:absolute;top:2px;min-height:26px;min-width:26px;padding:0;background:#000a}.mlpCard .mlpAlca{right:2px;touch-action:none;cursor:grab}.mlpCard .mlpMenu{left:2px}
#mlp .bts{display:flex;gap:4px;flex-wrap:wrap;margin:4px 0}#mlp .bts button{flex:1 1 auto;min-width:74px;padding:3px 6px}
#mlp .par{display:grid;grid-template-columns:auto 1fr;gap:4px 8px;align-items:center;margin:4px 0}#mlp .par input,#mlp .par select{width:100%}
.mlpBox{border:1px solid var(--l);border-radius:8px;padding:8px;background:var(--c2);display:flex;flex-direction:column;gap:6px}
#mlpFant{position:fixed;z-index:99;width:84px;opacity:.85;pointer-events:none;border:2px solid var(--a2);border-radius:8px;background:#000a}
#asRes{position:fixed;z-index:40;width:10px;cursor:ew-resize;touch-action:none;background:linear-gradient(var(--l),var(--l)) center/3px 46px no-repeat}#asRes:hover{background-color:#fff2}
@media (any-pointer:coarse){#asRes{width:18px}#mlp .chips button{min-height:36px;font-size:14px;padding:4px 12px}.mlpAbas button{min-height:44px}.mlpCard .mlpAlca,.mlpCard .mlpMenu{min-height:34px;min-width:34px}#abas button{min-height:46px}}`}));

/* ---------- abas fixas Painel | MLP ---------- */
const aside=document.querySelector('aside');
const abas=el('div',null,{id:'abas'}),bP=el('button','⚙ Painel',{title:'Projeto, objeto, boneco, chaves'}),bM=el('button','🦄 MLP',{title:'Personagens, partes, poses e atalhos'});abas.append(bP,bM);
const mlp=el('div',null,{id:'mlp'});aside.prepend(abas);aside.append(mlp);
const hb=el('button','🦄 MLP',{id:'bMLP',title:'Abrir a aba MLP (uma aba por personagem)'});document.querySelector('header').insertBefore(hb,$('bDesemp'));
let modo=LS('estudio.aba')||'mlp';
const larg=m=>+LS('estudio.lado.'+m)||(m==='mlp'?Math.min(420,Math.round(innerWidth*.36)):0);
const aplicarLado=()=>{const w=larg(modo);if(w)document.documentElement.style.setProperty('--lado',w+'px');else document.documentElement.style.removeProperty('--lado');posRes();requestAnimationFrame(()=>dispatchEvent(new Event('resize')))};
const abrirAba=m=>{modo=m;LS('estudio.aba',m);aside.classList.toggle('modoMLP',m==='mlp');bM.classList.toggle('on',m==='mlp');bP.classList.toggle('on',m!=='mlp');aplicarLado();if(m==='mlp')render(true)};
bP.onclick=()=>abrirAba('painel');bM.onclick=()=>abrirAba('mlp');hb.onclick=()=>abrirAba('mlp');
const res=el('div',null,{id:'asRes',title:'Arraste para ajustar a largura do painel (duplo clique: padrão)'});document.body.append(res);
function posRes(){const b=aside.getBoundingClientRect();res.style.left=Math.round(b.left-5)+'px';res.style.top=Math.round(b.top)+'px';res.style.height=Math.round(b.height)+'px'}
res.addEventListener('pointerdown',e=>{res.setPointerCapture(e.pointerId);const mv=ev=>{const w=Math.max(220,Math.min(Math.round(innerWidth*.62),760,innerWidth-ev.clientX));LS('estudio.lado.'+modo,w);aplicarLado()},up=()=>{res.removeEventListener('pointermove',mv);res.removeEventListener('pointerup',up)};res.addEventListener('pointermove',mv);res.addEventListener('pointerup',up)});
res.ondblclick=()=>{LS('estudio.lado.'+modo,null);aplicarLado()};
addEventListener('resize',posRes);new ResizeObserver(posRes).observe(aside);

/* ---------- estrutura ---------- */
const busca=el('input',null,{type:'search',placeholder:'🔍 Pesquisar em todas as abas…',value:F.q,style:'width:100%'});
const tabs=el('div',null,{className:'mlpAbas'}),corpo=el('div',null,{style:'display:flex;flex-direction:column;gap:8px'});
mlp.append(busca,tabs,corpo);
let itens=[],sig='',baixando=false,subKey='';
const lq=()=>F.q.trim().toLowerCase();
const casa=x=>!lq()||(x.nome+' '+x.pasta+' '+CATS[x.cat]).toLowerCase().includes(lq());
busca.oninput=()=>{F.q=busca.value;gF();clearTimeout(busca.t);busca.t=setTimeout(()=>render(true),200)};
const botao=(txt,fn,tit,cls)=>{const b=el('button',txt,{title:tit||'',className:cls||''});b.onclick=fn;return b};
const chip=(box,txt,on,fn)=>box.append(botao(txt,fn,'',on?'on':''));

async function render(forca){if(modo!=='mlp')return;const todos=(await B.todos()).filter(x=>!x.lixeira);
 const s=todos.length+':'+todos.map(x=>x.id+x.pasta+x.nome+x.cat+x.angulo).join('|').length;if(!forca&&s===sig)return;sig=s;itens=todos;
 const pastas=[...new Set(itens.map(x=>x.pasta))].sort((a,b)=>a.localeCompare(b));
 if(!['__cen','__imp'].includes(F.tab)&&!pastas.includes(F.tab))F.tab=pastas[0]||'__imp';
 tabs.replaceChildren();for(const p of pastas)tabs.append(botao('✦ '+p,()=>{F.tab=p;gF();render(true)},'Personagem: '+p,F.tab===p?'on':''));
 tabs.append(botao('🏞 Cenários',()=>{F.tab='__cen';gF();render(true)},'Cenários e objetos',F.tab==='__cen'?'on':''),botao('📦 Importar/Exportar',()=>{F.tab='__imp';gF();render(true)},'Importar, guardar e exportar puppets',F.tab==='__imp'?'on':''));
 tabs.querySelector('.on')?.scrollIntoView?.({block:'nearest',inline:'nearest'});
 corpo.replaceChildren();if(F.tab==='__imp')abaImportar();else if(F.tab==='__cen')abaCenarios();else abaPersonagem(F.tab)}

/* ---------- cartões e arrastar ---------- */
function cartoes(box,lista,{aoUsar,vazio}={}){box.replaceChildren();if(!lista.length)box.append(el('div',vazio||'Nada aqui ainda.',{className:'vazio'}));
 for(const x of lista){const c=el('div',null,{className:'mlpCard',title:x.nome+' — clique/toque para usar; arraste para o palco'});c.dataset.id=x.id;
  c.append(el('img',null,{src:x.mini||'',alt:'',loading:'lazy'}),el('b',x.nome),el('small',CATS[x.cat]+(x.angulo?' · '+ANG[x.angulo]:'')),el('button','✥',{className:'mlpAlca',title:'Segure e arraste para o palco'}),el('button','⋯',{className:'mlpMenu',title:'Renomear, mover, ângulo, exportar, lixeira'}));
  c.querySelector('.mlpMenu').onclick=e=>{e.stopPropagation();menu(x)};c.onclick=()=>{if(moveu)return;(aoUsar||usar)(x)};box.append(c)}}
async function usar(x,pos){try{const r=await N.usarItem(x.id,pos);if(r?.variante)aviso('Virou o desenho '+r.variante+' de '+r.grupo+': escolha na aba do puppet, com chave no quadro atual.',6000);
 else if(x.tipo==='parte')aviso('Parte aplicada ao puppet selecionado.',3000);else{if(x.tipo==='puppet'&&r?.id)E().sel=r.id;aviso(x.nome+' no palco.',2200)}subKey='';desenharSub(true)}catch(e){aviso('Não deu certo: '+e.message,6000)}}
let dr=null,moveu=false;
mlp.addEventListener('pointerdown',e=>{const c=e.target.closest('.mlpCard');if(!c||e.target.closest('.mlpMenu'))return;if(e.pointerType!=='mouse'&&!e.target.closest('.mlpAlca'))return;moveu=false;dr={id:c.dataset.id,x:e.clientX,y:e.clientY,g:null,src:c.querySelector('img').src};c.setPointerCapture(e.pointerId)});
mlp.addEventListener('pointermove',e=>{if(!dr)return;if(!dr.g&&Math.hypot(e.clientX-dr.x,e.clientY-dr.y)>6){moveu=true;dr.g=el('img',null,{id:'mlpFant',src:dr.src});document.body.append(dr.g)}if(dr.g){dr.g.style.left=(e.clientX-42)+'px';dr.g.style.top=(e.clientY-42)+'px'}});
mlp.addEventListener('pointerup',async e=>{if(!dr)return;const d=dr;dr=null;if(!d.g)return;d.g.remove();const r=$('palco').getBoundingClientRect(),P=E().P;if(e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom){const x=itens.find(i=>i.id===d.id);if(x)await usar(x,{x:(e.clientX-r.left)*P.largura/r.width,y:(e.clientY-r.top)*P.altura/r.height})}setTimeout(()=>moveu=false,50)});
mlp.addEventListener('pointercancel',()=>{if(dr?.g)dr.g.remove();dr=null});
const baixar=(nome,dados)=>{const a=el('a',null,{download:nome,href:URL.createObjectURL(new Blob([JSON.stringify(dados)],{type:'application/json'}))});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)};
async function menu(x){const o=prompt('1 Renomear · 2 Mover (personagem/ângulo/categoria) · 3 Usar como ângulo do puppet selecionado · 4 Exportar este item (.json) · 5 Lixeira\nDigite o número:','1');if(!o)return;try{
 if(o==='1'){const n=prompt('Novo nome:',x.nome);if(n){x.nome=n.trim();await B.por(x)}}
 else if(o==='2'){const p=prompt('Personagem (pasta):',x.pasta);if(!p)return;x.pasta=p.trim();const a=prompt('Ângulo: '+Object.keys(ANG).join(', ')+' (ou vazio):',x.angulo);if(a!=null&&(a===''||ANG[a.trim()]))x.angulo=a.trim();const k=prompt('Categoria: '+Object.keys(CATS).join(', '),x.cat);if(k&&CATS[k.trim()])x.cat=k.trim();await B.por(x)}
 else if(o==='3')await comoAngulo(x);
 else if(o==='4')baixar((x.nome||'item').replace(/[^\w.-]+/g,'_')+'.json',[x]);
 else if(o==='5'){if(confirm('Mandar "'+x.nome+'" para a lixeira da biblioteca? Dá para recuperar em 🗂 Mais opções.')){x.lixeira=Date.now();await B.por(x)}}
 }catch(e){aviso('Não deu certo: '+e.message,6000)}render(true)}
async function comoAngulo(x){const b=sel();if(x.tipo!=='puppet')throw Error('só puppets completos viram ângulo');if(b?.tipo!=='boneco')throw Error('selecione antes o puppet no palco');const n=await N.adicionarAngulo(b,x.id);aviso('Ângulo '+(n-1)+' adicionado: troque na aba Ângulos, com chave no quadro.',6000)}

/* ---------- aba de um personagem ---------- */
function abaPersonagem(p){const pups=itens.filter(x=>x.pasta===p&&x.cat==='puppet'&&casa(x));
 const angs=[...new Set(itens.filter(x=>x.pasta===p&&x.cat==='puppet').map(x=>x.angulo).filter(Boolean))],cA=el('div',null,{className:'chips'});
 if(angs.length>1){chip(cA,'Todos os ângulos',!F.ang,()=>{F.ang='';gF();render(true)});for(const a of angs)chip(cA,ANG[a]||a,F.ang===a,()=>{F.ang=a;gF();render(true)})}
 const g=el('div',null,{className:'mlpGrade'});cartoes(g,pups.filter(x=>!F.ang||x.angulo===F.ang),{vazio:lq()?'Nada com esta pesquisa.':'Este personagem ainda não tem puppets completos. Importe na aba 📦.'});
 const sub=el('div',null,{className:'chips mlpSub'});for(const[k,t]of SUBS)chip(sub,t,F.sub===k,()=>{F.sub=k;gF();render(true)});
 const quem=el('div',null,{id:'mlpQuem',className:'s'}),conteudo=el('div',null,{id:'mlpSub',className:'mlpBox'});
 corpo.append(el('h3','Puppets de '+p),angs.length>1?cA:el('span'),g,el('h3','Editar o puppet no palco'),quem,sub,conteudo);subKey='';desenharSub(true)}
function desenharSub(forca){const c=$('mlpSub');if(!c)return;const es=E(),o=sel(),q=$('mlpQuem');
 const k=[F.tab,F.sub,es.sel,es.f,F.todos,es.P.poses.length,o?.partes?.length,o?.angulos?.length,itens.length].join('|');if(!forca&&k===subKey)return;if(!forca&&c.contains(document.activeElement)&&/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName))return;subKey=k;
 q.textContent=o?.tipo==='boneco'?'Puppet no palco: '+o.nome+' · quadro '+es.f+' (as trocas ganham chave neste quadro)':'Nenhum puppet selecionado: clique num puppet acima ou no palco.';
 c.replaceChildren();const s=F.sub;
 if(GRUPO[s])return subTroca(c,o,s);if(s==='poses')return subPoses(c,o);if(s==='angulos')return subAngulos(c,o);if(s==='atalhos'){c.append(atalhosBox);return}
 partesLib(c,s==='corpo'?CORPO:[s],'Nenhuma parte guardada nesta categoria. Guarde em 📦 Importar/Exportar.')}
function partesLib(c,cats,vazio){const q=el('label',null,{className:'s'}),ck=el('input',null,{type:'checkbox',checked:F.todos});ck.onchange=()=>{F.todos=ck.checked;gF();desenharSub(true)};q.append(ck,' mostrar de todos os personagens');
 const g=el('div',null,{className:'mlpGrade'});cartoes(g,itens.filter(x=>cats.includes(x.cat)&&casa(x)&&(F.todos||x.pasta===F.tab)),{vazio});c.append(g,q)}
function subTroca(c,o,s){const key=GRUPO[s];
 if(o?.tipo==='boneco'){const vs=(o.partes||[]).filter(p=>p.desenho?.troca?.grupo===s).sort((a,b)=>a.desenho.troca.i-b.desenho.troca.i);
  if(vs.length){const es=E(),cur=Math.round(N.v(o,key,es.f)||0),ch=el('div',null,{className:'chips'});c.append(el('h3','Deste puppet ('+vs.length+')'),ch);
   const poe=i=>{es.guardar();N.chave(o,key,es.f,i,'degrau');es.desenhar();es.painel?.();desenharSub(true)};
   chip(ch,'Automático',cur===0,()=>poe(0));vs.forEach((p,i)=>chip(ch,(i+1)+' · '+String(p.desenho.troca.chave||p.id).replace(/^.*?[_-](?=\w+$)/,'').slice(0,14),cur===i+1,()=>poe(i+1)))}
  else c.append(el('div','Este puppet não tem desenhos alternativos de '+CATS[s].toLowerCase()+'. Use os da biblioteca abaixo: viram variantes na hora.',{className:'s'}))}
 c.append(el('h3','Da biblioteca'));partesLib(c,[s],'Nenhum desenho guardado para '+CATS[s].toLowerCase()+'. Guarde ou importe em 📦.')}
function subPoses(c,o){const es=E(),P=es.P,ok=o?.tipo==='boneco';
 const nome=el('input',null,{placeholder:'Nome da pose',style:'flex:1'}),r0=el('div');r0.style.cssText='display:flex;gap:4px';r0.append(nome,botao('Guardar pose do puppet',()=>{if(!ok)return aviso('Selecione um puppet no palco.');es.guardar();P.poses.push({nome:nome.value.trim().slice(0,30)||'Pose '+(P.poses.length+1),pose:N.pose(o,es.f)});es.painel?.();desenharSub(true)},'Guarda a pose do quadro atual','p'));c.append(r0);
 if(!P.poses.length)c.append(el('div','Nenhuma pose neste projeto. Pose o puppet (arraste mãos e pés) e guarde.',{className:'s'}));
 P.poses.forEach((ps,i)=>{const r=el('div');r.style.cssText='display:flex;gap:4px;align-items:center';const b=(tx,f)=>botao(tx,()=>{if(!ok)return aviso('Selecione um puppet no palco.');es.guardar();f();es.painel?.();es.desenhar()});
  r.append(el('span',ps.nome,{style:'flex:1;overflow:hidden;text-overflow:ellipsis'}),b('Aplicar',()=>aviso(N.aplicarPose(o,es.f,ps.pose)+' partes posadas')),b('Espelhada',()=>N.aplicarPose(o,es.f,N.poseEspelhada(ps.pose))),botao('×',()=>{es.guardar();P.poses.splice(i,1);es.painel?.();desenharSub(true)},'Excluir pose'));c.append(r)})}
function subAngulos(c,o){const es=E();
 if(o?.angulos?.length>1){const cur=Math.round(N.v(o,'anguloN',es.f)||0),ch=el('div',null,{className:'chips'});c.append(el('h3','Deste puppet'),ch);o.angulos.forEach((a,i)=>chip(ch,i+' · '+a.nome,cur===i,()=>{es.guardar();N.chave(o,'anguloN',es.f,i,'degrau');es.desenhar();desenharSub(true)}))}
 else c.append(el('div','Este puppet tem um só ângulo. Clique num puppet abaixo para juntá-lo como outro ângulo (frente, perfil…).',{className:'s'}));
 c.append(el('h3','Juntar como ângulo'));const g=el('div',null,{className:'mlpGrade'});cartoes(g,itens.filter(x=>x.cat==='puppet'&&casa(x)&&(F.todos||x.pasta===F.tab)),{aoUsar:async x=>{try{await comoAngulo(x);desenharSub(true)}catch(e){aviso(e.message,5000)}},vazio:'Nenhum outro puppet deste personagem.'});c.append(g)}

/* ---------- cenários ---------- */
function abaCenarios(){const g=el('div',null,{className:'mlpGrade'});cartoes(g,itens.filter(x=>['fundo','objeto'].includes(x.cat)&&casa(x)),{vazio:'Sem cenários nem objetos. Importe imagens em 📦 com a categoria Cenários.'});corpo.append(el('h3','Cenários e objetos'),g)}

/* ---------- importar / exportar ---------- */
const lerURL=f=>new Promise((ok,er)=>{const l=new FileReader();l.onload=()=>ok(l.result);l.onerror=()=>er(l.error);l.readAsDataURL(f)});
const fPasta=el('input',null,{placeholder:'Personagem (ex.: Twilight)',value:LS('estudio.mlp.pasta')||''}),dl=el('datalist',null,{id:'mlpPastas'});fPasta.setAttribute('list','mlpPastas');
const fCat=el('select'),fAng=el('select');for(const[k,t]of Object.entries(CATS))if(k!=='puppet')fCat.append(new Option(t,k));fCat.value='acessorio';fAng.append(new Option('(sem ângulo)',''));for(const[k,t]of Object.entries(ANG))fAng.append(new Option(t,k));
const pastaAtual=o=>(fPasta.value.trim()||(F.tab&&!F.tab.startsWith('__')?F.tab:'')||o?.biblioteca?.pasta||o?.nome||'Geral');
const lembrar=()=>LS('estudio.mlp.pasta',fPasta.value.trim());fPasta.onchange=lembrar;
const faz=(rot,tit,fn,cls)=>{const b=el('button',rot,{title:tit,className:cls||''});b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){aviso('Não deu certo: '+e.message,6000)}b.disabled=false;lembrar();render(true)};return b};
async function importar(arqs){const pasta=pastaAtual(),ang=fAng.value;let n=0;const pr=window.prompt;
 for(const f of arqs){try{if(/\.(fla|zip)$/i.test(f.name)){window.prompt=(m,d)=>d;let o;try{const buf=await f.arrayBuffer();o=await window.__estudioFLA(f.name,buf,{todas:true,leitor:/\.zip$/i.test(f.name)||new Uint8Array(buf,0,1)[0]===0x50?await window.Fla2D.leitorZip(buf):undefined})}finally{window.prompt=pr}if(!o)continue;const cn=E().cena();cn.objetos.splice(cn.objetos.indexOf(o),1);await N.guardarPuppet(o,{pasta,angulo:ang,nome:f.name.replace(/\.(fla|zip)$/i,'')});n++}
  else if(/\.swf$/i.test(f.name)){await window.__estudioSWF(f.name.replace(/\.swf$/i,''),await f.arrayBuffer());aviso('SWF: partes no palco; use 💾 guardar puppet.',6000)}
  else if(/\.json$/i.test(f.name)){n+=await importarJSON(await f.text())}
  else if(/^image\//.test(f.type)||/\.(png|jpe?g|webp|svg)$/i.test(f.name)){if(/svg/i.test(f.type)||/\.svg$/i.test(f.name)){if(N.limparSVG)N.limparSVG(await f.text())}const it=await N.guardarImagem(await lerURL(f),{cat:fCat.value,pasta,nome:f.name.replace(/\.\w+$/,'')});if(ang){it.angulo=ang;await B.por(it)}n++}
  else aviso('Tipo não aceito: '+f.name,4000)}catch(e){window.prompt=pr;aviso(f.name+': '+e.message,6000)}}
 if(n)aviso(n+' item(ns) guardado(s).',4000);lembrar();render(true)}
async function importarJSON(txt){const l=JSON.parse(txt);if(!Array.isArray(l))throw Error('arquivo de biblioteca inválido');let n=0;for(const x of l){if(x&&typeof x.id==='string'&&x.tipo&&x.dados&&typeof x.nome==='string'&&CATS[x.cat]){x.pasta=String(x.pasta||'Geral');if(typeof x.mini!=='string'||!/^data:image\//.test(x.mini))x.mini='';delete x.lixeira;await B.por(x);n++}}return n}
function abaImportar(){dl.replaceChildren(...[...new Set(itens.map(x=>x.pasta))].map(p=>new Option(p)));
 const f=el('div',null,{className:'mlpBox'}),par=el('div',null,{className:'par'});par.append(el('span','Personagem'),fPasta,el('span','Categoria'),fCat,el('span','Ângulo'),fAng);
 const b=el('div',null,{className:'bts'});
 b.append(faz('📥 Importar arquivos','.fla/.zip de XFL/.swf viram puppet (todas as vistas = ângulos; movimento do palco); imagens entram na categoria escolhida; .json é biblioteca/puppet exportado',()=>new Promise(ok=>{const i=el('input',null,{type:'file',accept:'.fla,.zip,.swf,.png,.jpg,.jpeg,.webp,.svg,.json',multiple:true});i.onchange=async()=>{await importar([...i.files]);ok()};i.oncancel=ok;i.click()}),'p'),
  faz('💾 Guardar puppet','Guarda o puppet selecionado inteiro, sem as chaves de animação',async()=>{const o=sel();if(o?.tipo!=='boneco')throw Error('selecione um puppet no palco');const p=pastaAtual(o);await N.guardarPuppet(o,{pasta:p,angulo:fAng.value,nome:o.nome});F.tab=p;gF();aviso('Puppet guardado em "'+p+'".',3500)}),
  faz('💾 Guardar parte','Guarda a parte escolhida em Painel › Boneco › Parte, com as filhas, na categoria acima',async()=>{const o=sel(),pid=$('bParte')?.value;if(o?.tipo!=='boneco'||!pid)throw Error('selecione o puppet e a parte (Painel › Boneco › Parte)');await N.guardarParte(o,pid,{cat:fCat.value,pasta:pastaAtual(o),angulo:fAng.value});aviso('Parte guardada.',3000)}),
  faz('💾 Guardar objeto/cenário','Guarda o desenho, imagem ou forma selecionado (Categoria: Cenários para fundo)',async()=>{const es=E(),o=sel();if(!o||o.tipo==='boneco')throw Error('selecione um desenho, imagem ou forma no palco');const cn=N.cena('x');cn.fundo='#00000000';cn.objetos=[o];const c=document.createElement('canvas');c.width=es.P.largura;c.height=es.P.altura;es.desenharCena(c.getContext('2d'),cn,es.f);const h=document.createElement('canvas');h.width=c.width/2;h.height=c.height/2;h.getContext('2d').drawImage(c,0,0,h.width,h.height);const it=await N.guardarImagem(h.toDataURL(),{cat:fCat.value,pasta:pastaAtual(),nome:o.nome});if(fAng.value){it.angulo=fAng.value;await B.por(it)}aviso('Guardado.',3000)}),
  faz('📁 Pasta XFL','Escolha a pasta de um .xfl (com DOMDocument.xml): vira puppet com todos os ângulos',()=>new Promise(ok=>{const i=el('input',null,{type:'file',multiple:true,webkitdirectory:true});i.onchange=async()=>{const fs=[...i.files],pr=window.prompt;window.prompt=(m,d)=>d;try{const z=window.Fla2D.leitorArquivos(fs),nm=(fs[0].webkitRelativePath||'XFL').split('/')[0].slice(0,40),o=await window.__estudioFLA(nm,null,{todas:true,leitor:z});if(o){const cn=E().cena();cn.objetos.splice(cn.objetos.indexOf(o),1);await N.guardarPuppet(o,{pasta:pastaAtual(),angulo:fAng.value,nome:nm})}}catch(e){aviso('Não importei: '+e.message,6000)}finally{window.prompt=pr}ok()};i.oncancel=ok;i.click()}),'p'),
  faz('⬆ Exportar .fla / .xfl','Exporta o puppet selecionado no palco (camadas, pivôs, bocas/olhos, movimento). Abre em Animate/Flash CS5+ e no Astra',async()=>{const o=E().obj();if(!o||o.tipo!=='boneco')throw Error('selecione um puppet no palco');const r=window.Fla2D.exportar(o,E().P.recursos,{largura:E().P.largura,altura:E().P.altura,fps:E().P.fps}),nm=(o.nome||'puppet').replace(/[^\w.-]+/g,'_');
   for(const ext of ['fla']){const a=el('a',null,{href:URL.createObjectURL(new Blob([r.bytes],{type:'application/octet-stream'})),download:nm+'.'+ext});document.body.append(a);a.click();a.remove()}aviso('Exportado '+nm+'.fla: '+r.partes+' camada(s), '+r.midias+' imagem(ns)'+(r.semImagem?'; '+r.semImagem+' parte(s) sem imagem ignorada(s)':'')+'. Para XFL, descompacte o .fla.',7000)}),
  faz('⬇ Puppets baixados','Traz os .fla de puppets-baixados, cada um na pasta do personagem (só dentro da Astra)',()=>baixados(true)),
  faz('🗂 Mais opções','Biblioteca completa: lixeira e busca de imagens livres',async()=>{window.__biblioteca2?.abrir()}));
 f.append(el('h3','Importar e guardar'),par,b,dl,el('p','Dica: arraste arquivos do computador para esta aba para importar com os valores acima.',{className:'s'}));
 const x=el('div',null,{className:'mlpBox'}),pastas=[...new Set(itens.map(i=>i.pasta))].sort(),sp=el('select');sp.append(new Option('Todos os personagens',''),...pastas.map(p=>new Option(p,p)));if(pastas.includes(F.ult))sp.value=F.ult;
 const eb=el('div',null,{className:'bts'});eb.append(faz('⬇ Exportar (.json)','Salva todos os itens do personagem escolhido (puppets, partes, cenários) num arquivo para outro aparelho',async()=>{const l=(await B.todos()).filter(i=>!i.lixeira&&(!sp.value||i.pasta===sp.value));if(!l.length)throw Error('nada para exportar');baixar((sp.value||'biblioteca-mlp').replace(/[^\w.-]+/g,'_')+'.json',l);aviso(l.length+' itens exportados.',4000)},'p'));
 x.append(el('h3','Exportar puppets'),sp,eb,el('p','Cada item também exporta sozinho: ⋯ no cartão › 4. Para importar de volta, use "Importar arquivos" com o .json. ('+itens.length+' itens na biblioteca.)',{className:'s'}));
 const ck=el('div',null,{className:'mlpBox',id:'mlpPrinc'});ck.append(el('h3','As 6 principais: o que já está na biblioteca'));
 for(const[nome,k]of PRINC){const n=itens.filter(i=>i.cat==='puppet'&&i.pasta.toLowerCase().includes(k)).length,r=el('div',(n?'✅ ':'⬜ ')+nome+(n?' — '+n+' puppet(s)':' — falta'));r.style.cssText='font-size:13px;'+(n?'':'color:var(--a)');ck.append(r)}
 ck.append(el('p','Para trazer um que falta: ponha o .fla em puppets-baixados\\<personagem>-<autor>\\ (ex.: rainbow-dash-fulano) e use ⬇ Puppets baixados, ou importe o .fla aqui com o nome do personagem.',{className:'s'}));
 corpo.append(ck,f,x)}
const PRINC=[['Twilight Sparkle','twilight'],['Rainbow Dash','rainbow'],['Pinkie Pie','pinkie'],['Applejack','applejack'],['Fluttershy','fluttershy'],['Rarity','rarity']];
mlp.addEventListener('dragover',e=>{if(F.tab==='__imp'&&[...(e.dataTransfer?.types||[])].includes('Files'))e.preventDefault()});
mlp.addEventListener('drop',e=>{if(F.tab==='__imp'&&e.dataTransfer?.files?.length){e.preventDefault();importar([...e.dataTransfer.files])}});
async function baixados(manual){if(baixando)return;baixando=true;try{const f=await N.carregarBaixados(t=>manual&&aviso(t,8000));if(f.length)aviso('Puppets baixados na biblioteca: '+f.join(', '),6000);else if(manual)aviso('Os puppets baixados já estão na biblioteca.',4000)}catch(e){if(manual)aviso('Não deu certo: '+e.message,6000)}baixando=false;render(true)}

/* ---------- atalhos: movimento, magia, teletransporte, voo ---------- */
const pDist=el('input',null,{type:'number',value:300,min:0,step:50}),pAlt=el('input',null,{type:'number',value:140,min:0,step:10}),pDur=el('input',null,{type:'number',value:2,min:.3,max:30,step:.5}),pAlvo=el('select');
const alvos=()=>{const es=E(),o=sel(),l=[['','(nenhum)'],...es.cena().objetos.filter(x=>x!==o&&x.tipo!=='magia').map(x=>[x.id,x.nome])],k=l.map(x=>x[0]).join();if(pAlvo.dataset.k!==k){const v=pAlvo.value;pAlvo.dataset.k=k;pAlvo.replaceChildren(...l.map(([a,b])=>new Option(b,a)));pAlvo.value=l.some(x=>x[0]===v)?v:''}};
function roda(ac,resto,{alvo=false,exigeAlvo=false}={}){const es=E(),o=sel();if(o?.tipo!=='boneco')return aviso('Selecione um puppet no palco para usar os atalhos.');const al=pAlvo.value?es.cena().objetos.find(x=>x.id===pAlvo.value):null;if(exigeAlvo&&!al)return aviso('Escolha o Alvo (objeto) nos parâmetros.');
 const n0=o.nome,n1=al?.nome,fps=es.fps(),t=(es.f/fps).toFixed(3);o.nome='zzboneco';if(al)al.nome='zzalvo';let r;
 try{es.guardar();r=N.roteiro(t+'s zzboneco '+ac+' '+(resto||'')+(alvo&&al?' em zzalvo':''),es.cena(),{fps})}catch(e){aviso('Não deu certo: '+e.message,6000)}finally{o.nome=n0;if(al)al.nome=n1}
 es.desenhar();es.painel?.();if(r){const bad=r.find(x=>/^ignorado|^erro|^n[aã]o/i.test(x));aviso(bad?'Não deu certo: '+bad.replace(/zz(boneco|alvo)/g,'—'):ac+' aplicado a partir do quadro '+es.f+'.',bad?6000:3000)}}
function exec(acao,extra={}){const es=E(),o=sel();if(o?.tipo!=='boneco')return aviso('Selecione um puppet no palco para usar os atalhos.');const fps=es.fps();try{es.guardar();N.executar({acao,alvo:o.id,inicio:es.f,duracao:Math.max(2,Math.round(+pDur.value*fps)),...extra},es.cena(),{fps});es.desenhar();es.painel?.();aviso(acao+' aplicado a partir do quadro '+es.f+'.',2800)}catch(e){aviso('Não deu certo: '+e.message,6000)}}
const d=()=>+pDist.value||0,a=()=>+pAlt.value||0,u=()=>' por '+(+pDur.value||2)+'s';
const B2=(rot,tit,fn)=>botao(rot,fn,tit);
const grp=(titulo,...bs)=>{const x=el('div'),z=el('div',null,{className:'bts'});z.append(...bs);x.append(el('h3',titulo),z);return x};
const atalhosBox=el('div',null,{style:'display:flex;flex-direction:column;gap:6px'}),par2=el('div',null,{className:'par'});par2.append(el('span','Distância'),pDist,el('span','Altura'),pAlt,el('span','Duração (s)'),pDur,el('span','Alvo'),pAlvo);
atalhosBox.append(par2,
 grp('Movimento',B2('➡ Andar','Anda para a direita',()=>roda('anda',d()+u())),B2('⬅ Andar','Anda para a esquerda',()=>roda('anda',d()+' esquerda'+u())),B2('➡ Correr','',()=>roda('corre',d()+u())),B2('⬅ Correr','',()=>roda('corre',d()+' esquerda'+u())),B2('👋 Acenar','',()=>exec('acenar')),B2('⤴ Pular','',()=>exec('pular',{altura:a()})),B2('👁 Piscar','',()=>roda('pisca',''))),
 grp('Expressões',...['feliz','triste','brava','surpresa','neutra'].map(x=>B2(x[0].toUpperCase()+x.slice(1),'',()=>roda(x,'')))),
 grp('Magia',...['feixe','orbe','escudo','portal','brilho','explosao','onda','particulas'].map(x=>B2('✨ '+x[0].toUpperCase()+x.slice(1),'Alvo opcional (parâmetros acima)',()=>roda(x,u(),{alvo:true}))),B2('🌟 Levitar','Levanta o Alvo com magia',()=>roda('levita',a()+u(),{alvo:true,exigeAlvo:true})),B2('⬇ Soltar','Solta o Alvo levitado',()=>roda('solta','',{alvo:true,exigeAlvo:true})),B2('💫 Aura','',()=>roda('aura',u()))),
 grp('Teletransporte',B2('⇢ Direita','',()=>roda('teleporta',d()+u())),B2('⇠ Esquerda','',()=>roda('teleporta',d()+' esquerda'+u()))),
 grp('Voo',B2('🕊 Voar','Sobe a altura indicada',()=>roda('voa',a()+u())),B2('🕊➡ Voar à frente','Sobe e avança a distância',()=>roda('voa',a()+' '+d()+u())),B2('⬇ Pousar','',()=>roda('pousa',u()))),
 el('p','Cada atalho vira chaves normais na linha do tempo (edite ou desfaça com Ctrl+Z). Magia sem Alvo sai do chifre.',{className:'s'}));
setInterval(()=>{if(modo!=='mlp')return;alvos();desenharSub()},400);
setInterval(()=>{if(modo==='mlp'&&!document.hidden)render(false)},2500);

abrirAba(modo);setTimeout(()=>baixados(false),800);
window.__mlp={render,abrirAba,roda,importar,baixados,get filtro(){return F},get modo(){return modo}};
})();
