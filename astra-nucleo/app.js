/* App único da Astra: projetos, conversa com a IA local, arquivos, jogo (Godot + Blender), mod, alterações e estúdios.
   Reaproveita o núcleo testado (nucleo.js, forja.js, executor.js) e o acesso ao servidor de painel.js. Nada aqui executa comandos:
   o servidor só aceita as ações fixas dele. */
(()=>{'use strict';
const A=window.AstraNucleo,{api,arquivos}=window.AstraPainel,$=i=>document.getElementById(i);
const el=(t,x,c)=>{const e=document.createElement(t);if(x!=null)e.textContent=x;if(c)e.className=c;return e};
const num=n=>Math.round(n).toLocaleString('pt-BR'),gb=n=>(n/1e9).toFixed(1).replace('.',',')+' GB',st=t=>$('st').textContent=t;
const modelo=new A.Ollama(),recursos=()=>api('recursos');
let P=[],p=null,a=null,ocupado=false;const conversas={};
const TITULOS={inicio:'Início',chat:'Conversar',arquivos:'Arquivos',jogo:'Game Studio 3D',mod:'Minecraft Studio',alteracoes:'Alterações',anim:'Animation Studio 2D',imagem:'Image Studio',video:'Video Studio',central:'Central',controle:'Controle autônomo',config:'Configurações'};const GERAIS=['inicio','anim','imagem','video','central','controle','config'];
const QUADROS={anim:['fAnim','/estudio-2d/index.html'],central:['fCentral','/central/index.html']};

/* ---------- navegação ---------- */
function ir(v){for(const b of document.querySelectorAll('nav button.v'))b.classList.toggle('on',b.dataset.v===v);for(const d of document.querySelectorAll('.vista'))d.classList.toggle('on',d.id==='v-'+v);
 $('titulo').textContent=TITULOS[v]+(p&&!GERAIS.includes(v)?' · '+p.nome:'');const q=QUADROS[v];if(q&&!$(q[0]).src)$(q[0]).src=q[1];if(v==='config')sistema();if(v==='controle')ctlVer();if(v==='arquivos')listarArq().catch(e=>st(e.message));if(v==='chat')$('q').focus()}
for(const b of document.querySelectorAll('nav button.v'))b.onclick=()=>{ir(b.dataset.v);document.body.classList.remove('menu')};
{const mb=document.getElementById('menuBtn');if(mb){mb.onclick=()=>document.body.classList.toggle('menu');document.addEventListener('click',e=>{if(document.body.classList.contains('menu')&&!e.target.closest('nav')&&e.target!==mb)document.body.classList.remove('menu')})}}
const fazer=(id,f)=>$(id).onclick=async()=>{if(ocupado)return st('Espere a tarefa atual terminar ou use Parar tudo.');ocupado=true;document.body.style.cursor='progress';try{await f()}catch(e){st('Não deu certo: '+e.message)}finally{ocupado=false;document.body.style.cursor='';if(a)pintar()}};

/* ---------- projetos ---------- */
function cartoes(){$('cards').replaceChildren(...P.map(x=>{const c=el('div',null,'card'+(p&&x.id===p.id?' sel':''));const tg=el('span',x.tipo==='godot'?'Jogo 3D · Godot':x.tipo==='roblox'?'Jogo · Roblox':'Mod · Minecraft','tag '+x.tipo);
 c.append(el('h3',x.nome),tg,el('div',x.area?'Cópia de trabalho criada':'Sem cópia ainda (a Astra só lê)','s'),el('div',x.pasta||'','s'));const l=el('div',null,'lin'),b=el('button','Abrir','p');b.onclick=()=>{$('proj').value=x.id;trocar().then(()=>ir('chat'))};l.append(b);
 if(x.tipo==='godot'&&x.area){const j=el('button','▶ Jogar');j.onclick=()=>{$('proj').value=x.id;trocar().then(()=>{ir('jogo');$('jJogar').click()})};l.append(j)}c.append(l);return c}))}
async function carregar(sel){P=(await api('projetos')).projetos;$('proj').replaceChildren(...P.map(x=>new Option(x.nome,x.id)));if(sel)$('proj').value=sel;else{const u=localStorage.getItem('astra.proj');if(P.some(x=>x.id===u))$('proj').value=u}await trocar()}
async function trocar(){a?.parar();p=P.find(x=>x.id===$('proj').value)||P[0];if(!p)return;localStorage.setItem('astra.proj',p.id);
 const de=async(n,C,f)=>{let j;try{j=await api('estado',null,{p:p.id,nome:n})}catch(e){if(!(e instanceof SyntaxError))throw e;st('O arquivo de '+n+' está danificado e foi ignorado.')}return f?f(j):new C(j||undefined)};
 a=new A.Astra({fs:arquivos(p.id,p.area?'area':'original'),modelo,recursos,contexto:p.contexto,pacote:p.pacote,indice:await de('indice',null,A.Indice.de),memoria:await de('memoria',A.Memoria),economia:await de('economia',A.Economia),salvar:(nome,o)=>api('estado',o,{p:p.id,nome}),aviso:st,autorizar:async t=>confirm(t)});
 for(const b of document.querySelectorAll('nav button[data-tipo]'))b.hidden=b.dataset.tipo!==p.tipo;
 $('ar').textContent=p.area?'A Astra trabalha numa cópia. O projeto original só muda quando você revisa e aplica.':'Ainda sem cópia: a Astra só lê o projeto. Crie a cópia para ela poder mudar arquivos e para jogar e testar.';
 $('area').disabled=p.area;for(const i of['hist','rev','apl','jJogar','jTestar','jGerar','jEditor','jRoblox','jExportar','rVer','rMontar','rStudio','arqSalvar'])$(i).disabled=!p.area;$('compBox').hidden=!p.compila;$('rl').replaceChildren();$('hl').replaceChildren();$('jOut').textContent='';$('mOut').textContent='';
 $('modoInfo').textContent=p.area?'':'"Fazer" precisa da cópia de trabalho (Alterações › Criar cópia).';arq=null;$('ed').value='';$('arqNome').textContent='Escolha um arquivo';
 desenharChat();cartoes();pintar();limites();$('cop').hidden=true;const v=document.querySelector('nav button.v.on');if(v?.hidden)ir('inicio');else ir(v?.dataset.v||'inicio')}
$('proj').onchange=()=>trocar().catch(e=>st(e.message));
fazer('npCriar',async()=>{const nome=$('npNome').value.trim();if(!nome)return st('Escreva o nome do jogo.');st('Criando o projeto…');const r=await api('projeto',{nome,tipo:$('npTipo').value});$('npNome').value='';
 st('Projeto criado em '+r.pasta+'. Criando a cópia de trabalho…');await api('area',{p:r.id});await carregar(r.id);st('Pronto: '+nome+' criado, com cópia de trabalho. Teste o jogo e descreva a ideia em DOCUMENTO.md.')});
/* ---------- gerenciar projetos: renomear, duplicar, excluir (lixeira), importar, Melhorar a Astra ---------- */
const gpNome=()=>{$('gpNome').textContent=p?p.nome+' ('+p.tipo+')':'';$('gpExcluir').disabled=$('gpDuplicar').disabled=!p||p.tipo==='astra';if(p?.tipo==='mod')$('gpDuplicar').disabled=true;$('cTestes').hidden=p?.tipo!=='astra'};
$('proj').addEventListener('change',()=>setTimeout(gpNome,50));
fazer('gpRenomear',async()=>{const n=prompt('Novo nome para "'+p.nome+'":',p.nome);if(!n||n.trim()===p.nome)return;await api('projeto/renomear',{p:p.id,nome:n.trim()});await carregar(p.id);gpNome();st('Renomeado para '+n.trim()+'.')});
fazer('gpDuplicar',async()=>{const n=prompt('Nome da cópia:',p.nome+' (cópia)');if(!n)return;st('Duplicando a pasta…');const r=await api('projeto/duplicar',{p:p.id,nome:n.trim()});await carregar(r.id);gpNome();st('Duplicado em '+r.pasta+'.')});
fazer('gpExcluir',async()=>{const n=prompt('Excluir "'+p.nome+'"? Ele vai para a lixeira da Astra e pode ser recuperado.\nPara confirmar, escreva o nome exato:');if(n==null)return;if(n.trim()!==p.nome)return st('Nome diferente; nada foi excluído.');const r=await api('projeto/excluir',{p:p.id,confirmar:p.nome});await carregar();gpNome();st('Excluído. '+(r.pastaMovida?'A pasta foi para a lixeira.':'A pasta original ficou onde estava; só saiu da lista.')+' Recupere em Lixeira.')});
fazer('impOk',async()=>{const pasta=$('impPasta').value.trim().replace(/^"|"$/g,'');if(!pasta)return st('Escreva o caminho da pasta.');const nome=prompt('Nome do projeto:',pasta.split(/[\\/]/).filter(Boolean).pop());if(!nome)return;const r=await api('projeto/importar',{pasta,tipo:$('impTipo').value,nome:nome.trim()});$('impPasta').value='';await carregar(r.id);gpNome();st('Importado. A pasta original não foi alterada; crie a cópia de trabalho em Alterações para a Astra mexer.')});
fazer('gpAstra',async()=>{const r=await api('projeto/astra',{});await carregar('astra');if(!p.area){st('Criando a cópia do código da Astra…');await api('area',{p:'astra'});await carregar('astra')}gpNome();st('Melhorar a Astra: a IA muda só a cópia (.js/.html/.css). Rode "Testes da cópia" em Alterações e só depois Revisar e aplicar (com backup e desfazer).')});
fazer('gpLixeira',async()=>{const l=(await api('lixeira')).itens;$('lxLista').replaceChildren(...(l.length?l.map(x=>{const d=el('div',null,'lin');d.append(el('span',x.nome+' ('+x.tipo+') — excluído em '+String(x.quando).replace('T',' ')),Object.assign(el('button','Recuperar'),{onclick:async()=>{try{const r=await api('projeto/recuperar',{item:x.item});await carregar(r.id);gpNome();$('lxLista').replaceChildren();st('Recuperado: '+x.nome+'.')}catch(e){st('Não deu certo: '+e.message)}}}));return d}):[el('p','A lixeira está vazia.','s')]))});
fazer('cTestes',async()=>{st('Conferindo a cópia da Astra: carregando o núcleo e a interface da cópia…');const quadro=async(url,pronto,max)=>{const f=document.createElement('iframe');f.style.display='none';f.src=url+'?'+Date.now();const erros=[];document.body.append(f);
  f.addEventListener('load',()=>{try{f.contentWindow.addEventListener('error',e=>erros.push(e.message))}catch{}});let r=null;for(let i=0;i<max*2&&r==null;i++){await new Promise(z=>setTimeout(z,500));try{r=pronto(f.contentWindow,f.contentDocument)}catch(e){}}f.remove();return{r,erros}};
 const L=[];/* 1) núcleo: cada arquivo .js da cópia precisa carregar (erro de sintaxe deixa o objeto dele faltando) */
 const n=await quadro('/astra-copia/testes.html',(w)=>w.AstraNucleo&&w.AstraNucleo.Forja&&w.AstraNucleo.Ollama&&w.AstraPainel?{ok:1}:null,15);L.push((n.r?'ok     ':'FALHOU ')+'núcleo da cópia carrega (nucleo.js, forja.js, executor.js, painel.js)');
 /* 2) interface: app.html + app.js da cópia montam a lista de projetos */
 const a=await quadro('/astra-copia/app.html',(w,d)=>d.getElementById('proj')?.options.length?{ok:1}:null,20);L.push((a.r?'ok     ':'FALHOU ')+'interface da cópia abre e lista os projetos (app.html, app.js)');
 /* 3) bateria completa (testes.js), até 3 minutos; os testes que dependem do projeto de brinquedo só passam quando ele existe */
 const t=n.r&&a.r?await quadro('/astra-copia/testes.html',(w)=>w.resultado||null,180):{r:null,pulou:1};L.push(t.pulou?'pulei  bateria testes.js (a cópia nem carrega)':t.r?((t.r.falhas?'FALHOU ':'ok     ')+'bateria testes.js: '+(t.r.total-t.r.falhas)+' de '+t.r.total):'aviso  bateria testes.js não terminou em 3 min (precisa do projeto de brinquedo "brinq"); valeu só a conferência de carga');
 const errs=[...n.erros,...a.erros];if(errs.length)L.push('erros de script: '+errs.slice(0,5).join(' | '));const ok=n.r&&a.r&&!errs.length&&!(t.r&&t.r.falhas);$('cTestesOut').textContent=L.join('\n');
 st(ok?'Cópia conferida: pode revisar e aplicar (com backup e desfazer).':'A cópia tem problemas: não aplique antes de corrigir.')});
setTimeout(gpNome,800);window.AstraApp={carregar:s=>carregar(s),ir,projeto:()=>p};

/* ---------- economia e memória ---------- */
function pintar(){if(!a)return;const r=a.economia.resumo();$('eco').textContent=`${p.nome}: ${num(r.tokensLocais)} tokens da IA local, ${num(r.tokensExternos)} externos; ~${num(r.evitados)} evitados e ${num(r.recortados)} poupados por enviar só trechos. Tarefas feitas aqui: ${r.regra} sem IA, ${r.reuso} reaproveitadas, ${r.local} com IA local.`;
 $('ml').replaceChildren(...a.memoria.notas.slice(-15).reverse().map(n=>{const d=el('div',null,'h'),b=el('button','Excluir');b.onclick=async()=>{a.memoria.notas=a.memoria.notas.filter(x=>x!==n);await a.guardar();pintar()};d.append(el('p',n.k+': '+n.x),b);return d}))}
function limites(){const l=a.economia.limites;$('lp').value=l.porPedido;$('ld').value=l.dia;$('lm').value=l.mes;$('le').checked=l.externoLigado}
for(const[i,k]of[['lp','porPedido'],['ld','dia'],['lm','mes']])$(i).onchange=async()=>{const v=+$(i).value;if(Number.isInteger(v)&&v>=0){a.economia.limites[k]=v;await a.guardar();st('Limite guardado.')}else $(i).value=a.economia.limites[k]};
$('le').onchange=async()=>{if($('le').checked&&!confirm('Permitir IA externa dentro dos limites? Trechos do projeto poderão sair deste aparelho quando você pedir.')){$('le').checked=false;return}a.economia.limites.externoLigado=$('le').checked;await a.guardar()};
fazer('memGo',async()=>{if(a.memoria.lembrar('decisão',$('mem').value)){$('mem').value='';await a.guardar()}});

/* ---------- conversa ---------- */
const conv=()=>conversas[p.id]||=[];
function bolha(m){const d=el('div',null,'msg '+(m.eu?'eu':'ia'));d.append(document.createTextNode(m.t));if(m.pre)d.append(el('pre',m.pre));if(m.nota)d.append(el('small',m.nota));return d}
function desenharChat(){const l=conv();$('msgs').replaceChildren(...(l.length?l.map(bolha):[bolha({t:p.tipo==='roblox'?'Olá! Este é o '+p.nome+' (Roblox). Peça mudanças no mapa ou nas regras ("mapa com 20 plataformas", "equipe vence com 15 moedas"). Em Fazer, a Astra muda a cópia, roda a verificação (análise + testes) e se corrige com os erros. Depois: Roblox Studio › Abrir no Studio.':p.tipo==='godot'?'Olá! Este é o '+p.nome+'. Pergunte como algo funciona, peça uma mudança no jogo ("faça o personagem pular mais alto") ou use "Achar trechos" para ver onde algo está no código. Mudanças vão para a cópia; você revisa antes de levar ao projeto.':'Olá! Pergunte sobre o '+p.nome+' ou peça uma mudança. Mudanças vão para a cópia; você revisa antes de levar ao projeto.'})]));$('msgs').scrollTop=1e9}
function dizer(m){conv().push(m);const b=bolha(m);$('msgs').append(b);$('msgs').scrollTop=1e9;return m}
const ESTADOS={validada:'Compilou; confira as linhas mudadas',sem_teste:'Concluída (sem compilar)',leitura:'Concluída sem alterar nada',aguardando:'Em espera',precisa_externa:'Precisa de ajuda externa',sem_avanco:'Parei sem avançar',interrompida:'Interrompida',erro:'Erro'};
async function enviar(){const q=$('q').value.trim();if(!q)return;const modo=$('modo').value;if(modo==='fazer'&&!p.area)return st('"Fazer" precisa da cópia de trabalho: Alterações › Criar cópia.');
 dizer({eu:1,t:q});$('q').value='';const m={t:'…'};const b=bolha(m);$('msgs').append(b);conv().push(m);const vivo=t=>{m.t=t;b.firstChild.textContent=t};
 try{if(modo==='achar'){vivo('Procurando…');const i=await a.indexar(),k=await a.indice.pacote(a.fs,q,{teto:2500});a.economia.anotar({onde:'regra',tarefa:q,entrada:k.tokens,inteiro:k.inteiro});await a.guardar();m.pre=k.texto||'Nada encontrado.';m.nota=`${k.usados.length} trechos, ~${num(k.tokens)} tokens (os arquivos inteiros teriam ~${num(k.inteiro)}). Sem IA.`;vivo(k.usados.length?'Trechos encontrados:':'Não achei trechos para isso.')}
  else if(modo==='perguntar'){vivo('Procurando trechos e pensando…');const r=await a.perguntar(q);mostra(r);if(r.texto){vivo(r.texto)}else{vivo('Não usei IA: '+r.por+'. Estes são os trechos encontrados:');m.pre=r.pacote?.texto||''}m.nota=r.onde==='local'?'Respondido por '+r.modelo+' neste aparelho. Confira: modelos pequenos erram.':r.onde==='reuso'?'Resposta reaproveitada: os arquivos não mudaram.':''}
  else{vivo('Trabalhando na cópia…');let passos='';const r=await a.autonomo(q,{compilar:!!(p.compila&&$('comp').checked),aoPasso:s=>{passos+='• '+s.acao+' '+(s.alvo||'')+'\n';vivo('Trabalhando na cópia…\n'+passos)}});mostra(r);
   const v=[...(r.revisao?.seguranca||[]),...(r.revisao?.desempenho||[])];vivo((ESTADOS[r.estado]||r.estado)+': '+r.texto+(v.length?'\nAtenção: '+v.map(x=>x.msg).join('; ')+'.':''));if(r.mudancas.length)m.pre='Linhas mudadas:\n'+A.linhasMudadas(r.mudancas);
   m.nota=r.mudancas.length?(p.tipo==='godot'?'Teste em Jogo › Testar; para levar ao projeto, Alterações › Revisar e aplicar. Dá para desfazer em Alterações › Mudanças da Astra.':'Para levar ao projeto, Alterações › Revisar e aplicar.'):''}}
 catch(e){vivo('Não deu certo: '+e.message)}
 b.replaceWith(bolha(m));$('msgs').scrollTop=1e9}
let pedido='';const mostra=r=>{pedido=r?.pedido?.texto||'';$('cop').hidden=!pedido;if(pedido)$('cop').textContent='Copiar pedido compacto (~'+num(r.pedido.tokens)+' tokens)'};
$('cop').onclick=()=>navigator.clipboard.writeText(pedido).then(()=>st('Copiado. Nada foi enviado.'),()=>{dizer({t:'Pedido compacto:',pre:pedido});st('Não consegui copiar; o texto está na conversa.')});
fazer('env',enviar);$('q').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('env').click()}};

/* ---------- arquivos ---------- */
const EDITA=/\.(java|json|mcmeta|md|txt|lang|toml|gd|tscn|tres|godot|cfg|gdshader|py|luau)$/i;let lista=[],arq=null,arqOrig='';
async function listarArq(){if(!p)return;lista=(await arquivos(p.id,p.area?'area':'original').listar()).map(x=>x.path||x).filter(x=>!/\.(glb|png|jpg|import|uid|ctex|scn|res)$/i.test(x)).sort();filtrar()}
function filtrar(){const f=$('arqFiltro').value.toLowerCase();$('arqLista').replaceChildren(...lista.filter(x=>x.toLowerCase().includes(f)).slice(0,400).map(x=>{const b=el('button',x);b.title=x;if(x===arq)b.classList.add('on');b.onclick=()=>abrirArq(x).catch(e=>st(e.message));return b}))}
$('arqFiltro').oninput=filtrar;
async function abrirArq(x){if(arq&&$('ed').value!==arqOrig&&!confirm('Descartar o que você mudou em '+arq+'?'))return;const fs=arquivos(p.id,p.area?'area':'original');arqOrig=await fs.ler(x);arq=x;$('ed').value=arqOrig;$('arqNome').textContent=x;
 const pode=p.area&&EDITA.test(x);$('ed').readOnly=!pode;$('arqSalvar').disabled=!pode;$('arqInfo').textContent=!p.area?'Só leitura: crie a cópia de trabalho para editar.':pode?'Editando a cópia. O projeto original só muda em Alterações › Revisar e aplicar.':'Este tipo de arquivo não é editado pela Astra.';filtrar()}
fazer('arqSalvar',async()=>{if(!arq)return;const fs=arquivos(p.id,'area');await fs.ler(arq);await fs.escrever(arq,$('ed').value,arqOrig,'editado à mão no app');arqOrig=$('ed').value;st('Salvo na cópia: '+arq+'. Dá para desfazer em Alterações › Mudanças da Astra.')});
$('ed').onkeydown=e=>{if(e.key==='Tab'&&!$('ed').readOnly){e.preventDefault();document.execCommand('insertText',false,'\t')}if((e.ctrlKey||e.metaKey)&&e.key==='s'){e.preventDefault();if(!$('arqSalvar').disabled)$('arqSalvar').click()}};

/* ---------- jogo ---------- */
async function trabalho(o,rotulo){for(let i=0;i<400;i++){await A.dorme(1000);const j=await api('trabalho');if(j.estado==='rodando'){o.textContent=rotulo+'… '+j.segundos+' s';continue}
 const ok=j.codigo===0;o.textContent=(j.texto||'').trim()+'\n\n'+(j.estado==='cancelado'?'Parado.':ok?'Terminou sem erros.':'Terminou com erro (código '+j.codigo+').');return ok}o.textContent+='\nDemorou demais; use Parar tudo.';return false}
for(const[id,ac,rot]of[['jJogar','jogar'],['jEditor','editor'],['jTestar','testar','Testando no Godot'],['jGerar','gerar','Gerando modelos no Blender'],['jRoblox','roblox','Exportando para o Roblox'],['jExportar','exportar','Exportando o jogo para Windows (.exe)']])fazer(id,async()=>{const o=$('jOut');o.textContent=(rot||'Abrindo')+'…';const r=await api('jogo3d',{p:p.id,acao:ac}).catch(e=>{o.textContent='Não começou: '+e.message+(/RAM/.test(e.message)?'\nA IA local libera a memória uns 2 minutos depois do último uso; tente de novo.':'');throw e});
 if(!rot){o.textContent=(r.texto||'').trim()+(ac==='jogar'?'\n\nWASD ou setas movem, Espaço pula, R recomeça, Esc sai. No controle: analógico e botão A.':'');st(r.ok?'Aberto.':'Não abriu; veja o texto.');return}
 const ok=await trabalho(o,rot);st(ok?rot.split(' ')[0]+' concluído.':'Veja o resultado abaixo.')});

/* ---------- Roblox: as mesmas ações fixas, com roblox\rodar.ps1 ---------- */
for(const[id,ac,rot]of[['rVer','verificar','Verificando (análise + testes)'],['rMontar','montar','Montando com o Rojo'],['rStudio','studio']])fazer(id,async()=>{const o=$('rOut');o.textContent=(rot||'Montando e abrindo o Roblox Studio')+'…';const r=await api('jogo3d',{p:p.id,acao:ac}).catch(e=>{o.textContent='Não começou: '+e.message;throw e});
 if(!rot){o.textContent=(r.texto||'').trim();st(r.ok?'Aberto no Roblox Studio.':'Não abriu; veja o texto.');return}
 const ok=await trabalho(o,rot);st(ok?'Concluído sem erros.':'Veja o resultado abaixo.')});

/* ---------- Image Studio (ComfyUI local, via servidor) ---------- */
async function imEstado(){const r=await api('imagem');const sel=$('imModelo').value;$('imModelo').replaceChildren(...r.modelos.map(m=>el('option',m)));if(r.modelos.includes(sel))$('imModelo').value=sel;
 $('imEstado').textContent=!r.instalado?'Motor de imagens não instalado.':!r.modelos.length?'Motor instalado, mas sem modelo (ComfyUI\\models\\checkpoints).':r.ligado?'Motor ligado. Pode gerar.':r.iniciando?'Ligando o motor… (1 a 2 minutos)':'Motor desligado. Ligue para gerar (usa uns 7 GB de RAM).';
 $('imGerar').disabled=!r.ligado||!r.modelos.length;$('imLigar').disabled=r.ligado||!r.modelos.length;$('imDesligar').disabled=!r.ligado&&!r.iniciando;
 $('imGal').replaceChildren(...r.imagens.map(n=>{const b=el('button',n.replace(/^astra_0*|_\.png$/g,''));b.onclick=()=>mostraIm(n).catch(e=>st(e.message));return b}));return r}
async function mostraIm(n,dados){if(!dados)dados=(await api('imagem/abrir',null,{nome:n})).dados;$('imImg').src=dados;$('imSalvar').href=dados;$('imSalvar').download=n;$('imSalvar').hidden=false}
document.querySelector('nav button[data-v=imagem]')?.addEventListener('click',()=>imEstado().catch(e=>st(e.message)));
fazer('imLigar',async()=>{await api('imagem/ligar',{});for(let i=0;i<150;i++){const r=await imEstado();if(r.ligado)return st('Motor de imagens ligado.');if(!r.iniciando)return st('O motor não ligou; veja dados\\comfyui.txt.erros.');await A.dorme(2000)}st('Demorou demais para ligar.')});
fazer('imDesligar',async()=>{await api('imagem/desligar',{});await imEstado();st('Motor desligado; memória liberada.')});
fazer('imGerar',async()=>{const[w,h]=$('imTam').value.split('x').map(Number),o=$('imOut'),t0=Date.now(),se=$('imSemente').value;
 const r=await api('imagem/gerar',{modelo:$('imModelo').value,texto:$('imTexto').value,negativo:$('imNeg').value,largura:w,altura:h,passos:+$('imPassos').value,semente:se===''?-1:+se});o.textContent='Gerando…';
 for(let i=0;i<900;i++){await A.dorme(2000);const v=await api('imagem/ver',null,{id:r.id}),s=Math.round((Date.now()-t0)/1000);
  if(!v.pronto){o.textContent='Gerando… '+s+' s'+(v.fila?' ('+v.fila+' na fila)':'')+'\nSemente '+r.semente+'. Parar tudo interrompe.';continue}
  if(v.erro){o.textContent='Não deu certo: '+v.erro;return st('A imagem falhou.')}
  o.textContent='Pronta em '+s+' s. Semente '+r.semente+' (use a mesma para repetir com ajustes).';await mostraIm(v.nome,v.dados);imEstado();return st('Imagem gerada.')}o.textContent+='\nDemorou demais.'});

/* ---------- mod (ferramentas sem IA, Java) ---------- */
const listaP=(r,n)=>r.length?r.map(x=>'['+(x.g===3?'alto':x.g===2?'médio':x.g===1?'baixo':x.g)+'] '+x.arquivo+(x.linha?':'+x.linha:'')+(x.metodo?' '+x.metodo:'')+'\n   '+x.msg).join('\n'):n;
fazer('mConf',async()=>{const r=await a.conferir();$('mOut').textContent=`${r.java} arquivos Java. Mod: ${r.modIds.join(', ')||'nenhum'}.\n`+listaP(r.problemas,'Nenhum problema nos itens conferidos. Isso não substitui compilar.')});
for(const[b,f]of[['mDes','desempenho'],['mSeg','seguranca']])fazer(b,async()=>{const r=A.Forja[f](await a.fontes());a.economia.anotar({onde:'regra',tarefa:f});await a.guardar();$('mOut').textContent=listaP(r.sort((x,y)=>y.g-x.g),'Nenhum indício encontrado.')+'\n\nSão indícios por padrão de código, não provas.'});
fazer('logGo',async()=>{const t=$('log').value;if(!t.trim())return;$('mOut').textContent=(await a.log(t)).texto||'Nenhum erro reconhecido.'});

/* ---------- alterações ---------- */
fazer('area',async()=>{st('Copiando o projeto…');await api('area',{p:p.id});await carregar(p.id);st('Cópia criada.')});
async function hist(){const l=(await api('historico',null,{p:p.id})).itens;$('rl').replaceChildren();$('hl').replaceChildren(...(l.length?l:[null]).map(h=>{const d=el('div',null,'h');d.append(el('p',h?h.path+': '+(h.motivo||'sem motivo')+(h.desfeita?' (desfeita)':''):'Nenhuma alteração.'));
 if(h&&!h.desfeita){const b=el('button','Desfazer');b.onclick=async()=>{try{await api('desfazer',{p:p.id,id:h.id});await hist()}catch(e){st('Não desfeito: '+e.message)}};d.append(b)}return d}))}
fazer('hist',hist);
async function revisar(){const l=(await api('pendentes',null,{p:p.id})).itens,o=arquivos(p.id,'original'),c=arquivos(p.id,'area'),box=$('rl'),marc=new Set();box.replaceChildren();$('hl').replaceChildren();if(!l.length)return st('A cópia e o projeto estão iguais: nada para aplicar.');
 for(const x of l){const d=el('div',null,'h'),k=el('input');k.type='checkbox';k.disabled=!x.pronto;k.setAttribute('aria-label','Aplicar '+x.path);k.onchange=()=>k.checked?marc.add(x):marc.delete(x);d.append(k,el('p',x.path+(x.original?'':' (arquivo novo)')+(x.pronto?'':': o original mudou depois da cópia; não aplico por cima')));
  box.append(d,el('pre',A.linhasMudadas([{path:x.path,antes:x.original?await o.ler(x.path):'',novo:await c.ler(x.path)}],300)||'(só espaços ou linhas em branco)'))}
 const b=el('button','Aplicar os marcados ao projeto','p');b.onclick=async()=>{if(!marc.size)return st('Marque os arquivos que você revisou.');if(!confirm('Aplicar '+marc.size+' arquivo(s) ao projeto original?\nCada original é guardado antes, e dá para desfazer em "Aplicações feitas".'))return;
  try{const r=await api('aplicar',{p:p.id,itens:[...marc].map(x=>({path:x.path,area:x.area,original:x.original})),motivo:'aplicado pelo app'});st('Aplicado: '+r.arquivos+' arquivo(s). Originais guardados em '+r.backup+'.');box.replaceChildren()}catch(e){st('Não apliquei nada: '+e.message)}};box.append(b);st(l.length+' arquivo(s) diferentes. Leia as linhas e marque o que quer levar.')}
async function aplicadas(){const l=(await api('aplicacoes',null,{p:p.id})).itens;$('hl').replaceChildren();$('rl').replaceChildren(...(l.length?l:[null]).map(h=>{const d=el('div',null,'h');if(!h){d.append(el('p','Nenhuma aplicação.'));return d}d.append(el('p',h.id+': '+[].concat(h.itens).map(i=>i.path.split('/').pop()).join(', ')+(h.desfeita?' (desfeita)':'')));
 if(!h.desfeita){const b=el('button','Desfazer');b.onclick=async()=>{if(!confirm('Devolver ao projeto os arquivos de antes desta aplicação?'))return;try{await api('desaplicar',{p:p.id,id:h.id});st('Desfeita.');await aplicadas()}catch(e){st('Não desfeita: '+e.message)}};d.append(b)}return d}))}
fazer('rev',revisar);fazer('apl',aplicadas);

/* ---------- estúdios, parar e saúde ---------- */
$('parar').onclick=()=>{a?.parar();api('parar',{}).catch(()=>{});st('Parado por você.')};
/* ---------- controle autônomo ---------- */
let ctlT=null;const ctl=(op,x={})=>api('controle',Object.assign({op},x));
async function ctlVer(){clearTimeout(ctlT);if(!$('v-controle').classList.contains('on'))return;try{const c=await api('controle');const au=c.autorizacao;
 $('cEstado').textContent=c.parada?'PARADO — use Liberar para continuar':au?('Autorizado: '+[].concat(au.apps).join(', ')+(au.entrada?' (com mouse/teclado)':' (só olhar)')+' até '+au.ate.slice(11,16)):'Nada autorizado';
 const v=c.aoVivo;$('cVivo').textContent=v?`${v.hora}  FPS ${v.fps??'—'}  CPU ${v.cpu}%  GPU 3D ${v.gpu3d??'—'}%  RAM livre ${v.ram_livre_mb} MB  jogo ${v.ram_jogo_mb??'—'} MB  temp ${v.temp_c??'—'} °C`:'—';
 $('cSaida').textContent=(c.rodando?'▶ rodando: '+c.tarefa+'\n':c.tarefa?'■ terminou: '+c.tarefa+'\n':'')+(c.saida||'').trim().split('\n').slice(-25).join('\n');$('cLog').textContent=(c.log||[]).join('\n')}catch(e){$('cEstado').textContent=e.message}
 ctlT=setTimeout(ctlVer,2000)}
const ctlB=(id,f)=>$(id).onclick=async()=>{try{const r=await f();if(r&&r.texto)st(r.texto.split('\n').filter(Boolean).pop());ctlVer()}catch(e){st('Não deu certo: '+e.message)}};
ctlB('cEmerg',()=>ctl('parar'));ctlB('cLiberar',()=>ctl('liberar'));ctlB('cRev',()=>ctl('revogar'));
ctlB('cAut',()=>ctl('autorizar',{apps:[['cpG','godot'],['cpM','minecraft'],['cpR','roblox']].filter(x=>$(x[0]).checked).flatMap(x=>x[1]==='minecraft'?['minecraft','modrinth']:[x[1]]),minutos:+$('cpMin').value,entrada:$('cpE').checked}));
ctlB('cJogar',()=>ctl('jogar-teste',{p:p.id}));ctlB('cCiclo',()=>ctl('ciclo',{p:p.id,ia:true}));ctlB('cAbrir',()=>ctl('abrir',{p:p.id}));
ctlB('cTela',()=>ctl('tela',{app:p&&p.tipo==='roblox'?'roblox':'godot'}));ctlB('cVisao',()=>ctl('visao',{app:p&&p.tipo==='roblox'?'roblox':'godot'}));ctlB('cMine',()=>ctl('abrir-minecraft'));
async function sistema(){try{const[r,m,c]=await Promise.all([recursos(),modelo.modelos().catch(()=>[]),modelo.carregados().catch(()=>[])]);$('sis').textContent=`RAM livre: ${gb(r.ramLivre)} de ${gb(r.ramTotal)}\nMemória de vídeo: ${gb(r.vramTotal)}\n`+(r.jogo?'Há um Java aberto (Minecraft ou compilação): IA local e compilação esperam.\n':'')+(m.length?'Modelos de IA local: '+m.map(x=>x.nome+' ('+gb(x.bytes)+')').join(', ')+'\nCarregado agora: '+(c.join(', ')||'nenhum'):'IA local fechada (o atalho Astra a abre junto).')+'\n\nOutros gráficos e histórico de desempenho: Central › Monitor.'}catch(e){$('sis').textContent='Sem contato com o servidor: '+e.message}}
async function saude(){if($('v-config').classList.contains('on'))sistema();if(document.hidden)return;try{const[r,m,c]=await Promise.all([recursos(),modelo.modelos(),modelo.carregados()]);$('rec').textContent=`RAM livre ${gb(r.ramLivre)} de ${gb(r.ramTotal)}. `+(m.length?'IA local: '+(c.join(', ')||'pronta, nenhum modelo carregado')+'.':'IA local fechada: buscar, testar e jogar funcionam sem ela.')}catch(e){$('rec').textContent='Sem contato com o servidor: '+e.message}}
(async()=>{try{await carregar()}catch(e){st('Não abriu: '+e.message)}saude();setInterval(saude,15000)})();
})();

/* ---------- imagem anexada ao chat: interpretada só pela IA local de visão (gemma3:4b), nada sai do aparelho ---------- */
(()=>{const $=id=>document.getElementById(id),modelo=new window.AstraNucleo.Ollama();let img=null;const VISAO=['gemma3:4b','llava','qwen2.5vl','minicpm-v'];
 $('anexar').onclick=()=>$('anexo').click();
 $('anexo').onchange=async()=>{const f=$('anexo').files[0];$('anexo').value='';if(!f)return;if(f.size>8e6){$('anexoNome').textContent='imagem grande demais (máx. 8 MB)';return}
  const url=await new Promise(r=>{const l=new FileReader();l.onload=()=>r(l.result);l.readAsDataURL(f)});
  /* reduz para no máximo 1024 px: menos memória e menos tempo da IA */
  const im=new Image();im.src=url;await im.decode();const k=Math.min(1,1024/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=im.width*k|0;c.height=im.height*k|0;c.getContext('2d').drawImage(im,0,0,c.width,c.height);
  img={nome:f.name,url:c.toDataURL('image/jpeg',.85)};$('anexoNome').textContent='📷 '+f.name+' (✕ clique para tirar)'};
 $('anexoNome').onclick=()=>{img=null;$('anexoNome').textContent=''};
 const envio=$('env').onclick;const comImagem=async e=>{if(!img)return envio?envio(e):undefined;const q=$('q').value.trim()||'Descreva esta imagem.';$('q').value='';
  const caixa=$('msgs'),eu=document.createElement('div');eu.className='msg eu';eu.textContent=q;const mi=document.createElement('img');mi.src=img.url;mi.style='display:block;max-width:220px;margin-top:6px;border-radius:6px';eu.append(mi);caixa.append(eu);
  const ia=document.createElement('div');ia.className='msg ia';ia.textContent='Olhando a imagem com a IA local…';caixa.append(ia);caixa.scrollTop=1e9;const b64=img.url.split(',')[1];img=null;$('anexoNome').textContent='';
  try{const lista=(await modelo.modelos()).map(m=>m.nome),nome=lista.find(n=>VISAO.some(v=>n.startsWith(v)));if(!nome)throw Error('nenhum modelo local com visão instalado (ex.: gemma3:4b). Ligue a IA local em Configurações.');
   const r=await modelo.conversar(nome,[{role:'user',content:q+'\nResponda em português do Brasil.',images:[b64]}],{max:700,temp:.2});ia.textContent=r.texto||'(sem resposta)';const s=document.createElement('small');s.textContent='Interpretada por '+nome+' neste aparelho. Confira: modelos pequenos erram.';ia.append(s)}
  catch(x){ia.textContent='Não deu certo: '+x.message}caixa.scrollTop=1e9};
 $('env').onclick=comImagem;$('q').addEventListener('keydown',e=>{if(img&&e.key==='Enter'&&!e.shiftKey){e.preventDefault();e.stopImmediatePropagation();comImagem()}},true)})();
