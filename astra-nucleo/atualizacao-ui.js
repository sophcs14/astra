/* Atualização da Astra (Configurações). Só fala com /api/auto (ops atualiza_*); quem verifica, baixa, testa, instala e restaura é autonomia/atualizador.js.
   Nada é baixado ou trocado sem o seu clique + a caixa de autorização. Não guarda nenhum token: o acesso ao GitHub é o do Git já instalado no aparelho. */
(()=>{'use strict';
const P=window.AstraPainel,$=i=>document.getElementById(i),cfg=$('v-config');if(!P||!cfg)return;
const el=(t,x,c)=>{const e=document.createElement(t);if(x!=null)e.textContent=x;if(c)e.className=c;return e};
const chamar=async(op,c)=>{const r=await P.api('auto',{op,...(c||{})});if(r&&r.ok===false){const e=new Error(r.erro||'erro');e.extra=r.extra;throw e}return r&&r.dados!==undefined?r.dados:r};
const NOMES={verificar:'Consultar',baixar:'Baixar',conferir:'Conferir assinatura',testar:'Testar',backup:'Backup',aplicar:'Instalar',compilar:'Compilar (Mac)',concluir:'Concluir'};
const CONF={confiavel:['Assinatura válida e chave já confiada neste aparelho','var(--a2)'],chave_nova:['Assinatura válida; chave ainda não confiada (1ª vez)','var(--o)'],sem_assinatura:['SEM assinatura válida','var(--r)'],chave_diferente:['Assinada por OUTRA chave: será recusada','var(--r)'],incoerente:['Manifesto incoerente: será recusado','var(--r)']};
let e=null,msg='',timer=null,autoFeito=false,ocupado=false;
const s=el('section','','bloco');s.id='sec-atualizacao';cfg.prepend(s);
const ck={};const caixa=(id,txt)=>{const l=el('label','','k'),i=el('input');i.type='checkbox';i.id='atu-'+id;l.append(i,' '+txt);ck[id]=i;return l};
const dt=t=>t||'—';
async function atualizar(){try{e=await chamar('atualiza_estado')}catch(er){msg='Não consegui ler o estado: '+er.message}desenhar();
 const rodando=e&&e.job&&e.job.estado==='rodando';clearTimeout(timer);if(rodando)timer=setTimeout(atualizar,1500)}
async function acao(f){if(ocupado)return;ocupado=true;try{msg='';await f()}catch(er){msg=er.message}ocupado=false;await atualizar()}
function desenhar(){
 const marc=['atu-aut','atu-sem','atu-cf'].map(i=>$(i)&&$(i).checked);s.replaceChildren(el('h2','Atualização da Astra'));
 if(!e){s.append(el('p',msg||'Lendo…','s'));return}
 const u=e.ultimaVerificacao||{},j=e.job,rod=j&&j.estado==='rodando',novo=u.haNova&&!u.erro;
 const top=el('div',null,'lin');top.append(el('span','Versão atual: '+e.atual,'k'),el('span','Nova versão: '+(u.nova?u.nova+(novo?'':' (já instalada)'):'—'),'k'),el('span','Aparelho: '+({mac:'Mac (compilação local)',windows:'Windows / ROG Ally',pasta:'pasta do repositório'}[e.plataforma]||e.plataforma),'s'));s.append(top);
 s.append(el('p','Origem: '+e.origem+' · último teste de versão: '+(u.verificadoEm?new Date(u.verificadoEm).toLocaleString():'nunca'),'s'));
 if(u.erro)s.append(Object.assign(el('p','Não deu para verificar: '+u.erro),{style:'color:var(--r)'}));
 if(novo&&u.novidades&&u.novidades.length){s.append(el('h2','Novidades da '+u.nova));const ul=el('ul');for(const n of u.novidades)ul.append(el('li',n));s.append(ul)}
 if(novo&&u.confianca){const c=CONF[u.confianca.estado]||[u.confianca.estado,'var(--s)'],p=el('p',c[0]+(u.confianca.impressao?' · impressão digital '+u.confianca.impressao:''));p.style.color=c[1];s.append(p)}
 const bt=el('div',null,'lin'),b1=el('button','Verificar atualizações');b1.disabled=rod||ocupado;b1.onclick=()=>acao(()=>chamar('atualiza_verificar',{}));bt.append(b1);s.append(bt);
 if(novo){
  s.append(el('h2','Atualizar'));
  if(u.componentes){const l=el('div',null,'lin');for(const[k,c]of Object.entries(u.componentes)){if(!c.arquivos)continue;const x=caixa('c-'+k,`${c.nome} (${c.arquivos} arquivo${c.arquivos>1?'s':''})`);ck['c-'+k].checked=true;l.append(x)}if(l.children.length){s.append(el('p','Escolha o que atualizar (cada parte é independente):','s'),l)}}
  const l2=el('div');l2.style.cssText='display:grid;gap:6px;margin:8px 0';l2.append(caixa('aut','Autorizo baixar, testar e instalar esta versão (com backup e restauração automática).'));
  const est=u.confianca&&u.confianca.estado,prec=j&&j.extra&&j.extra.precisa;
  if(est==='chave_nova'||prec==='confiar_chave')l2.append(caixa('cf',`Confirmo que a impressão digital da chave de release é ${(u.confianca&&u.confianca.impressao)||(j&&j.extra&&j.extra.impressao)||''} (conferi com o dono do repositório).`));
  if(est==='sem_assinatura'||prec==='aceitar_sem_assinatura')l2.append(caixa('sem','Aceito instalar SEM assinatura válida (por minha conta e risco).'));
  if(e.plataforma==='windows')l2.append(caixa('rc','Se o lançador (Astra.exe) mudar, recompilar com o criar-exe.ps1 (o .exe antigo fica em backup).'));
  s.append(l2);const b2=el('button','Atualizar Astra','p');b2.disabled=rod||ocupado||est==='chave_diferente'||est==='incoerente';
  b2.onclick=()=>acao(async()=>{if(!ck.aut.checked)throw new Error('Marque a autorização para atualizar.');const comp=Object.keys(ck).filter(k=>/^c-/.test(k)&&ck[k].checked).map(k=>k.slice(2));
   if(u.componentes&&Object.values(u.componentes).some(c=>c.arquivos)&&!comp.length)throw new Error('Escolha ao menos uma parte para atualizar.');
   await chamar('atualiza_iniciar',{autorizo:true,componentes:comp.length?comp:undefined,confiarChave:ck.cf&&ck.cf.checked?((u.confianca&&u.confianca.impressao)||(j&&j.extra&&j.extra.impressao)):undefined,aceitoSemAssinatura:!!(ck.sem&&ck.sem.checked),recompilar:!!(ck.rc&&ck.rc.checked)})});
  s.append(b2);if(e.plataforma==='mac')s.append(el('p','No Mac a Astra é compilada aqui mesmo (montar → verificar → instalar). Quando pedir, feche a Astra; o app antigo fica guardado ao lado como Astra.app.anterior-<data>.','s'))}
 if(j&&(rod||j.estado==='erro'||j.estado==='concluido')&&j.tipo==='atualizar'||rod){
  const barra=el('div');barra.style.cssText='height:10px;background:var(--l);border-radius:6px;overflow:hidden;margin:10px 0 4px';const f=el('div');f.style.cssText=`height:100%;width:${Math.max(2,j.pct||0)}%;background:${j.estado==='erro'?'var(--r)':'var(--a)'};transition:width .4s`;barra.append(f);s.append(barra);
  const et=el('div',null,'lin');const idx=(j.etapas||[]).indexOf(j.etapa);for(const[i,k]of(j.etapas||[]).entries()){const x=el('span',(i<idx||j.estado==='concluido'?'✔ ':i===idx?(j.estado==='erro'?'✘ ':'◐ '):'○ ')+NOMES[k],'s');if(i===idx)x.style.fontWeight='700';et.append(x)}s.append(et);
  const m=el('p',(j.estado==='erro'?'Erro: ':'')+(j.mensagem||''));if(j.estado==='erro')m.style.color='var(--r)';s.append(m)}
 if(msg){const m=el('p',msg);m.style.color='var(--r)';s.append(m)}
 s.append(el('h2','Histórico e voltar à versão anterior'));
 if(!e.historico.length)s.append(el('p','Nenhuma atualização ainda.','s'));
 for(const h of e.historico.slice(0,8)){const t=el('div',`${h.quando} · ${h.tipo} ${dt(h.de)} → ${dt(h.para)} · ${h.resultado||''}${h.erro?' — '+h.erro.slice(0,140):''}`,'s');s.append(t)}
 if(e.backups.length){const l=el('div',null,'lin'),sel=el('select');for(const b of e.backups)sel.append(new Option(`${b.de} (antes de ${b.para}, ${b.quando})`,b.id));
  const a=caixa('vol','Autorizo voltar (o estado atual também é guardado).'),b3=el('button','Voltar à versão anterior');b3.disabled=rod||ocupado;
  b3.onclick=()=>acao(async()=>{if(!ck.vol.checked)throw new Error('Marque a autorização para voltar.');const r=await chamar('atualiza_voltar',{autorizo:true,id:sel.value});msg='Pronto. '+(r.aviso||'')});l.append(sel,a,b3);s.append(l)}
 s.append(el('p','A atualização nunca mexe em projetos, puppets, memórias, modelos de IA nem configurações. Não desliga antivírus, Gatekeeper ou firewall e não guarda tokens: o acesso ao GitHub é o do Git deste aparelho.','s'));
 marc.forEach((v,i)=>{const x=$(['atu-aut','atu-sem','atu-cf'][i]);if(x&&v)x.checked=true});
}
new MutationObserver(()=>{if(cfg.classList.contains('on')){atualizar();if(!autoFeito){autoFeito=true;chamar('atualiza_verificar',{auto:true}).then(()=>setTimeout(atualizar,1200)).catch(()=>{})}}}).observe(cfg,{attributes:true,attributeFilter:['class']});
if(cfg.classList.contains('on'))atualizar();
})();
