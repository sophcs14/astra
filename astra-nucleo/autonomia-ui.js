/* Painel da autonomia da Astra (planejar, executar, testar, autocorrigir, recuperar). Aparece em três lugares: Início (Melhorar a Astra),
   Alterações (projeto atual) e Controle autônomo (todas as tarefas, memória e emergência). Só fala com /api/auto; quem faz o trabalho e
   impõe as proteções é o motor em autonomia\. Nada aqui aplica mudanças ao original: isso continua em Alterações › Revisar e aplicar. */
(()=>{'use strict';
const P=window.AstraPainel,$=i=>document.getElementById(i);if(!P||!$('v-alteracoes'))return;
const api=P.api,el=(t,x,c)=>{const e=document.createElement(t);if(x!=null)e.textContent=x;if(c)e.className=c;return e};
const TIPOS={bug:'Corrigir bug',funcionalidade:'Criar funcionalidade',interface:'Melhorar a interface',otimizar:'Otimizar (sem mudar o comportamento)'};
const ESTADOS={criada:'na fila',planejando:'planejando…',planejada:'plano pronto: revise e execute',rodando:'executando…',concluida:'concluída: revise e aplique',sem_prova:'sem prova de funcionamento: não aprovada',falhou:'falhou',parada:'parada',interrompida:'interrompida: pode retomar',desfeita:'desfeita'};
const COR={concluida:'var(--a2)',sem_prova:'var(--o)',falhou:'var(--r)',parada:'var(--o)',interrompida:'var(--o)',rodando:'var(--a)',planejando:'var(--a)'};
const PASSO={pendente:'○',rodando:'◐',ok:'✔',falhou:'✘',pulado:'–'};
const SUPORTADOS=new Set(['astra','estudio','godot','mod']);
let est=null,aberta=null,detalhe={},msg={};const blocos=[];

const chamar=async(op,c)=>{const r=await api('auto',{op,...(c||{})});return r&&r.dados!==undefined?r.dados:r};
const app=()=>window.AstraApp||{},proj=()=>app().projeto?.()||null;
const aviso=(k,t)=>{msg[k]=t;desenhar()};

/* ---------- formulário + lista ---------- */
function montar(chave,{titulo,intro,alvo,todas,semForm}){
 const s=el('section','', 'bloco');s.id='auto-'+chave;s.append(el('h2',titulo));if(intro)s.append(el('p',intro,'s'));
 const f=el('div',null,'lin'),tipo=el('select'),obj=el('textarea');for(const[k,v]of Object.entries(TIPOS))tipo.append(new Option(v,k));
 obj.rows=2;obj.style.cssText='flex:1;min-width:240px;resize:vertical';obj.placeholder='Descreva em uma ou duas frases o que quer (ex.: "o botão Salvar não guarda a posição do boneco")';obj.maxLength=1200;
 const plan=el('button','Planejar','p'),tudo=el('button','Planejar e executar');plan.title='A IA local só propõe os passos; nada é mudado até você mandar executar.';
 f.append(tipo,obj,plan,tudo);if(!semForm)s.append(f);
 const info=el('p','','s');info.style.minHeight='1.4em';const lista=el('div');s.append(info,lista);
 const b={chave,s,tipo,obj,plan,tudo,info,lista,alvo,todas};blocos.push(b);
 const criar=async auto=>{const pj=alvo?alvo():null;if(!pj)return aviso(chave,'Escolha primeiro o projeto.');if(!obj.value.trim())return aviso(chave,'Descreva o que quer.');
  try{aviso(chave,'Enviando…');await chamar('criar',{projeto:pj,tipo:tipo.value,objetivo:obj.value.trim(),auto});obj.value='';aviso(chave,auto?'Tarefa criada: planejando e executando em segundo plano.':'Tarefa criada: a IA local está planejando em segundo plano.');poll()}catch(e){aviso(chave,e.message)}};
 plan.onclick=()=>criar(false);tudo.onclick=()=>criar(true);return s}

function linhaTarefa(t,b){
 const d=el('div',null,'bloco');d.style.cssText='margin:8px 0;padding:10px 12px';
 const cab=el('div',null,'lin'),e=el('b',ESTADOS[t.estado]||t.estado);e.style.color=COR[t.estado]||'var(--s)';
 cab.append(e,el('span',`${TIPOS[t.tipo]||t.tipo} · ${t.projeto} · ${t.tokens} tokens locais`,'s'));d.append(cab,el('div',t.objetivo));
 if(t.motivo)d.append(el('div',t.motivo,'s'));
 if(t.passos?.length){const ul=el('div',null,'s');for(const p of t.passos){const l=el('div',`${PASSO[p.estado]||'○'} ${p.acao==='criar'?'criar':'editar'} ${p.arquivo}: ${p.descricao}${p.motivo?' — '+p.motivo:''}`);l.style.cssText='margin-left:8px;word-break:break-word';ul.append(l)}d.append(ul)}
 const ac=el('div',null,'lin'),btn=(txt,f,cls)=>{const x=el('button',txt,cls||'');x.onclick=async()=>{try{await f();poll()}catch(er){aviso(b.chave,er.message)}};ac.append(x);return x};
 if(t.estado==='planejada')btn('▶ Executar o plano',()=>chamar('executar',{id:t.id}),'p');
 if(['rodando','planejando','criada'].includes(t.estado)&&t.viva)btn('Cancelar esta tarefa',()=>chamar('cancelar',{id:t.id}));
 if(['interrompida','falhou','parada'].includes(t.estado))btn('↻ Retomar',()=>chamar('retomar',{id:t.id}));
 if(['concluida','sem_prova','falhou','parada','interrompida'].includes(t.estado)&&t.passos?.some(p=>p.estado==='ok'))btn('Ver o que mudou',async()=>{detalhe[t.id]=await chamar('resumo',{id:t.id});desenhar()});
 if(t.estado==='concluida')btn('Revisar e aplicar (você aprova)',async()=>{const bt=$('rev');if(!bt||bt.disabled)throw new Error('Abra o projeto e use Alterações › Revisar e aplicar.');window.AstraApp?.ir?.('alteracoes');bt.click()});
 if(['concluida','sem_prova','falhou','parada','interrompida'].includes(t.estado)&&t.passos?.some(p=>p.estado==='ok'))btn('Desfazer na cópia',async()=>{if(!confirm('Desfazer as mudanças desta tarefa na cópia de trabalho? (o original não foi tocado)'))return;await chamar('desfazer',{id:t.id});delete detalhe[t.id]});
 d.append(ac);
 const r=detalhe[t.id];if(r){const pre=el('pre');pre.style.cssText='max-height:200px;overflow:auto;white-space:pre-wrap';pre.textContent=(r.mudancas.length?r.mudancas.map(m=>`${m.tipo==='novo'?'+ novo':'~ mudou'}  ${m.rel}  (${m.linhas} linhas)${m.seguranca?'   ⚠ toca em segurança: '+m.seguranca:''}`).join('\n'):'Nenhum arquivo mudou.')+'\n\nRegistro:\n'+r.log.join('\n');d.append(pre)}
 return d}

function desenhar(){
 for(const b of blocos){
  const visivel=b.s.closest('.vista')?.classList.contains('on');if(!visivel&&b.s.dataset.pintou)continue;b.s.dataset.pintou='1';
  const pj=b.alvo?b.alvo():null,pr=pj?proj():null,ok=!b.alvo||(pr&&SUPORTADOS.has(pr.tipo)&&pr.area);
  b.plan.disabled=b.tudo.disabled=!ok||!est||!!est.parada;
  const falas=[];if(!est)falas.push('Conectando ao motor da autonomia…');
  else{if(est.parada)falas.push('PARADA DE EMERGÊNCIA ligada: nada roda até liberar (aba Controle autônomo).');if(!est.ia)falas.push('O modelo local (Ollama) está desligado: ligue-o antes de planejar.');if(est.java)falas.push('Há um Java aberto (Minecraft): a IA local não roda junto.')}
  if(b.alvo&&!ok&&pr)falas.push(SUPORTADOS.has(pr.tipo)?'Crie a cópia de trabalho (Alterações › Criar cópia) para usar a autonomia.':'Este tipo de projeto ainda não tem teste automático para a autonomia.');
  if(msg[b.chave])falas.push(msg[b.chave]);b.info.textContent=falas.join(' ');
  let ts=est?est.tarefas:[];if(b.alvo&&pj&&!b.todas)ts=ts.filter(t=>t.projeto===pj);else if(b.filtro)ts=ts.filter(b.filtro);
  b.lista.replaceChildren(...(ts.length?ts.slice(0,b.todas?20:6).map(t=>linhaTarefa(t,b)):[el('p',est?'Nenhuma tarefa ainda.':'','s')]));
 }}

/* ---------- Início: Melhorar a Astra (código da Astra ou dos estúdios) ---------- */
const ini=$('gpAstra')?.closest('section'),alvoMelhorar={v:'astra'};
if(ini){
 const s=montar('melhorar',{titulo:'🤖 Melhorar a Astra e os estúdios com a IA local',intro:'A IA planeja, muda só a cópia, roda os testes e se corrige sozinha. Você revisa e aplica (com backup e desfazer). Ela nunca muda regras de segurança, testes, servidor nem scripts.',alvo:()=>alvoMelhorar.v});
 const lin=el('div',null,'lin'),sel=el('select');sel.append(new Option('Código da Astra (interface e núcleo)','astra'),new Option('Estúdios 2D (Animation Studio)','estudio2d'));
 const prep=el('button','Preparar a cópia deste alvo');lin.append(el('span','Alvo:','s'),sel,prep);s.insertBefore(lin,s.children[2]);
 sel.onchange=()=>{alvoMelhorar.v=sel.value;desenhar()};
 prep.onclick=async()=>{try{aviso('melhorar','Preparando…');if(sel.value==='astra'){$('gpAstra').click();await esperar(()=>proj()?.id==='astra'&&proj()?.area)}else{await api('projeto/estudio',{});const L=(await api('projetos')).projetos.find(x=>x.id==='estudio2d');if(!L?.area)await api('area',{p:'estudio2d'});await app().carregar?.('estudio2d')}aviso('melhorar','Cópia pronta. Descreva o que quer e clique em Planejar.')}catch(e){aviso('melhorar',e.message)}};
 ini.after(s);
}
const esperar=async(f,ms=15000)=>{const t0=Date.now();while(!f()){if(Date.now()-t0>ms)throw new Error('demorou demais');await new Promise(r=>setTimeout(r,200))}};
/* alvo "melhorar" não depende do projeto aberto; precisa da cópia criada: o motor recusa com mensagem clara se não houver. */
const bm=blocos.find(b=>b.chave==='melhorar');if(bm){bm.alvo=()=>alvoMelhorar.v;bm.todas=false;bm.filtro=t=>t.projeto==='astra'||t.projeto==='estudio2d'}

/* ---------- Alterações: projeto aberto ---------- */
const alt=montar('alt',{titulo:'🤖 Autonomia neste projeto',intro:'Funciona na cópia de trabalho do projeto aberto: a IA planeja, muda, testa e corrige sozinha. Depois você usa "Revisar e aplicar" aqui embaixo (aprovação sua, com backup e desfazer).',alvo:()=>$('proj')?.value||null});
$('v-alteracoes').prepend(alt);

/* ---------- Controle autônomo: todas as tarefas, memória e emergência ---------- */
const ctl=montar('ctl',{titulo:'🤖 Tarefas da autonomia (todos os projetos)',intro:'Tarefas em segundo plano. Se o Astra fechar ou cair no meio, a tarefa aparece como "interrompida" e dá para retomar de onde parou.',alvo:null,todas:true,semForm:true});
const emerg=el('div',null,'lin'),pare=el('button','■ PARAR toda a autonomia agora','x'),lib=el('button','Liberar'),pg=el('span','','s');
pare.onclick=async()=>{try{await chamar('parar');try{await api('controle',{op:'parar'})}catch{}aviso('ctl','Parada ligada: nenhuma tarefa continua.');poll()}catch(e){aviso('ctl',e.message)}};
lib.onclick=async()=>{try{await chamar('liberar');aviso('ctl','Parada liberada.');poll()}catch(e){aviso('ctl',e.message)}};
emerg.append(pare,lib,pg);ctl.insertBefore(emerg,ctl.children[1].nextSibling);
const memo=el('details'),ms=el('summary','Memória da autonomia (o que ela aprendeu em cada projeto)'),mp=el('div');memo.append(ms,mp);ctl.append(memo);
memo.ontoggle=async()=>{if(!memo.open)return;try{const r=await chamar('memoria');mp.replaceChildren(...(r.licoes.length?r.licoes.map(l=>{const d=el('div',null,'lin'),b=el('button','esquecer');b.onclick=async()=>{await chamar('esquecer',{k:l.k});memo.ontoggle()};d.append(el('span',`${l.ok?'✔':'✘'} ${l.projeto}${l.arquivo?' · '+l.arquivo:''}: ${l.resumo}`,'s'),b);return d}):[el('p','Ainda não aprendeu nada.','s')]))}catch(e){mp.textContent=e.message}};
/* Atualizar a Astra com uma versão nova do repositório (pasta baixada por você): mostra, pede confirmação, guarda backup e dá para desfazer. */
const atu=el('details'),as=el('summary','Atualizar a Astra (versão nova do repositório)'),ap=el('div'),ai=el('input'),ao=el('pre');atu.append(as,ap);ctl.append(atu);
ai.placeholder='Pasta com a versão nova (ex.: C:\\Users\\voce\\Downloads\\astra-main)';ai.style.cssText='width:100%;box-sizing:border-box';ao.style.cssText='max-height:220px;overflow:auto;white-space:pre-wrap';
const bVer=el('button','Ver o que muda'),bApl=el('button','Aplicar com backup','p'),bDes=el('button','Desfazer a última atualização');bApl.disabled=true;let verPara='';
const nota=el('p','Nada é baixado: você coloca a pasta nova no computador. "Ver" não altera nada. "Aplicar" guarda backup de cada arquivo trocado, respeita a parada de emergência e nunca mexe em dados nem apaga arquivos. Depois, feche e abra a Astra.','s');
const mostra=r=>{const l=[`${r.mudancas.length} arquivo(s) mudariam:`,...r.mudancas.map(m=>`  ${m.tipo==='novo'?'+':'~'} ${m.rel}`)];if(r.tocaSegurancaOuScripts.length)l.push('','⚠ mexe em scripts/segurança/autonomia (revise com cuidado):',...r.tocaSegurancaOuScripts.map(x=>'  '+x));if(r.errosDeSintaxe.length)l.push('','✘ erro de sintaxe (não será aplicado):',...r.errosDeSintaxe);ao.textContent=l.join('\n')};
bVer.onclick=async()=>{try{const r=await chamar('atualizar_ver',{de:ai.value});mostra(r);verPara=ai.value;bApl.disabled=!r.mudancas.length||!!r.errosDeSintaxe.length}catch(e){ao.textContent=e.message;bApl.disabled=true}};
ai.oninput=()=>{bApl.disabled=ai.value!==verPara||!verPara};
bApl.onclick=async()=>{if(!confirm('Aplicar a atualização? Os arquivos trocados ficam com backup e você pode desfazer.'))return;try{const r=await chamar('atualizar_aplicar',{de:ai.value,confirmo:true});mostra(r);ao.textContent+=`\n\nAPLICADO. Backup: ${r.lote}\nFeche e abra a Astra para valer.`;bApl.disabled=true}catch(e){ao.textContent=e.message}};
bDes.onclick=async()=>{try{const l=(await chamar('atualizar_lotes')).lotes[0];if(!l){ao.textContent='Nenhuma atualização para desfazer.';return}if(!confirm('Desfazer a atualização de '+l.quando+'?'))return;const r=await chamar('atualizar_desfazer',{lote:l.lote});ao.textContent=`Desfeito (${r.arquivos.length} arquivo(s)). Feche e abra a Astra.`}catch(e){ao.textContent=e.message}};
ap.append(nota,ai,el('div',null,'lin'),ao);ap.children[2].append(bVer,bApl,bDes);

$('v-controle').prepend(ctl);

/* ---------- atualização ---------- */
let andando=false;
async function poll(){if(andando)return;andando=true;try{const r=await api('auto');est=r.dados||r;for(const b of blocos)if(String(msg[b.chave]||'').startsWith('Autonomia indisponível'))delete msg[b.chave]}catch(e){est=null;for(const b of blocos)msg[b.chave]=msg[b.chave]||('Autonomia indisponível: '+e.message)}finally{andando=false}
 pg.textContent=est?(est.parada?'PARADA LIGADA':'livre')+' · IA local '+(est.ia?'ligada':'desligada')+' · Node '+est.node+' · '+est.memoria+' lições':'';desenhar()}
setInterval(()=>{if(document.hidden)return;const tem=est?.tarefas?.some(t=>['rodando','planejando','criada'].includes(t.estado));const visivel=blocos.some(b=>b.s.closest('.vista')?.classList.contains('on'));if(visivel&&(tem||!est||(Date.now()%12000)<3000))poll()},3000);
for(const b of document.querySelectorAll('nav button.v'))b.addEventListener('click',()=>setTimeout(()=>{for(const x of blocos)delete x.s.dataset.pintou;poll()},50));
$('proj')?.addEventListener('change',()=>setTimeout(()=>{for(const x of blocos)delete x.s.dataset.pintou;desenhar()},120));
window.AstraAutonomia={poll,desenhar};poll();
})();
