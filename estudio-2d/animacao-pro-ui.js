/* Estúdio 2D — botões da animação pro: ✨ Magia (criar/editar/guardar predefinições), 📜 Roteiro (texto → cena, IA local opcional)
   e 🎬 Cena (luz, sombras, transição, profundidade e vida do objeto escolhido). Tudo vira chaves normais na linha do tempo: dá para editar à mão. */
(()=>{'use strict';
const N=window.Estudio2D,E=window.__estudio,$=i=>document.getElementById(i);if(!E||!N.novaMagia)return;
const {el,aviso,caixa}=E,ferr=$('ferr');
const bt=(txt,tit,fn)=>{const b=el('button',txt,{title:tit});b.onclick=fn;ferr.appendChild(b);return b};
const campo=(rot,inp)=>{const l=el('label',rot+' ');l.style.cssText='display:block;margin:4px 0';l.appendChild(inp);return l};
const sel=(ops,v)=>{const s=el('select');for(const[a,b]of ops){const o=el('option',b);o.value=a;s.appendChild(o)}if(v!=null)s.value=v;return s};
const inp=(tipo,v,ex={})=>{const i=el('input');i.type=tipo;i.value=v;Object.assign(i,ex);return i};
const pronto=(fazer)=>{E.guardar();const r=fazer();E.desenhar();E.painel&&E.painel();return r};

bt('✨','Magia: feixe, orbe, onda, explosão, escudo, portal, teletransporte, brilho, partículas, elo',()=>{
 const cn=E.cena(),T=N.magiasTodas(),objs=[['','(posição livre)'],...cn.objetos.filter(o=>o.tipo!=='magia').map(o=>[o.id,o.nome])];
 const tipo=sel(Object.keys(T).map(k=>[k,k]),'feixe'),de=sel(objs,E.sel||''),para=sel(objs,''),cor=inp('color',T.feixe.cor),cor2=inp('color',T.feixe.cor2),
  dur=inp('number',1.5,{step:.1,min:.2,max:30}),tam=inp('number',1,{step:.1,min:.2,max:5}),curva=inp('number',T.feixe.curva||0,{step:.05,min:-1,max:1}),nome=inp('text','',{placeholder:'nome para guardar'});
 tipo.onchange=()=>{const m=T[tipo.value];cor.value=m.cor;cor2.value=m.cor2||'#ffffff';curva.value=m.curva||0};
 const ok=el('button','Criar no quadro atual'),gd=el('button','Guardar predefinição');
 ok.onclick=()=>{try{pronto(()=>{const o=N.novaMagia(cn,tipo.value,{de:de.value||null,para:para.value||null,x:E.P.largura/2,y:E.P.altura/2,inicio:E.f,dur:Math.round(+dur.value*E.fps()),cor:cor.value,cor2:cor2.value,curva:+curva.value});o.base.esc=+tam.value});$('dlg').close();aviso('Magia criada: ajuste força (forca), progresso (prog), opacidade e tamanho na linha do tempo.')}catch(e){aviso(e.message)}};
 gd.onclick=()=>{if(!nome.value.trim())return aviso('Dê um nome.');N.guardarMagia(nome.value.trim(),{...T[tipo.value],cor:cor.value,cor2:cor2.value,curva:+curva.value});aviso('Guardada na biblioteca de magias.')};
 caixa([el('h3','Magia'),campo('Efeito',tipo),campo('Sai de (chifre/objeto)',de),campo('Vai para',para),campo('Cor',cor),campo('Brilho',cor2),campo('Duração (s)',dur),campo('Tamanho',tam),campo('Curva da trajetória',curva),ok,el('hr'),campo('Predefinição',nome),gd])});

bt('📜','Roteiro: escreva as ações por tempo (ou peça à IA local) e monte a cena',()=>{const cn=E.cena();
 const ped=el('textarea');ped.rows=3;ped.placeholder='Pedido livre para a IA local (opcional): ex. "Lumi chega feliz, levanta o cristal com magia e solta um feixe"';ped.style.width='100%';
 const tx=el('textarea');tx.rows=12;tx.style.cssText='width:100%;font-family:monospace';tx.value=localStorage.getItem('astra.roteiro')||'0s Cena luz magica\n0s Cena sombras\n0s Lumi entra 250\n2s Lumi feliz\n4s Lumi levita Cristal 120 por 3s\n8s Lumi feixe em Cristal';
 const ia=el('button','IA local: escrever roteiro'),mt=el('button','Montar cena'),out=el('pre');out.style.cssText='max-height:160px;overflow:auto;white-space:pre-wrap';
 ia.onclick=async()=>{ia.disabled=true;out.textContent='A IA local está escrevendo (Ollama neste aparelho)…';try{const r=await N.roteiroIA(ped.value,cn.objetos.filter(o=>o.tipo!=='magia').map(o=>o.nome),{seg:Math.round(cn.duracao/E.fps())||15});tx.value=r||tx.value;out.textContent=r?'Revise o roteiro e clique em Montar cena.':'A IA não devolveu linhas válidas.'}catch(e){out.textContent='IA local indisponível: '+e.message+'. O roteiro manual continua funcionando.'}ia.disabled=false};
 mt.onclick=()=>{localStorage.setItem('astra.roteiro',tx.value);const r=pronto(()=>N.roteiro(tx.value,cn,{fps:E.fps()}));out.textContent=r.join('\n')};
 caixa([el('h3','Roteiro'),ped,ia,el('p','Uma ação por linha: "segundos s Nome ação". Desfazer (Ctrl+Z) volta tudo.'),tx,mt,out])});

bt('🎬','Cena: luz, sombras, transição, profundidade e vida do objeto',()=>{const cn=E.cena(),o=E.obj(),L=cn.luz||{};
 const luz=sel([['','sem efeito'],['dia','dia'],['noite','noite'],['magica','mágica']],''),som=inp('checkbox','');som.checked=!!cn.sombras;const fd=inp('checkbox','');fd.checked=!!cn.transicao;
 const pf=inp('number',o?.prof||1,{step:.1,min:.3,max:6}),vd=inp('checkbox','');vd.checked=o?o.vida!==false:true;const ok=el('button','Aplicar');
 ok.onclick=()=>{pronto(()=>{if(luz.value)N.roteiro('0s Cena luz '+luz.value,cn);if(som.checked)cn.sombras=true;else delete cn.sombras;if(fd.checked)cn.transicao={entrada:true,saida:true,dur:Math.round(E.fps()*.6)};else delete cn.transicao;if(o){o.prof=+pf.value;o.vida=vd.checked}});$('dlg').close()};
 caixa([el('h3','Cena'),campo('Iluminação',luz),campo('Sombras no chão',som),campo('Entrar/sair com fade',fd),...(o?[el('h4',o.nome),campo('Profundidade (1 = plano principal; maior = mais longe, anda menos com a câmera)',pf),campo('Vida automática (respirar, piscar, crina/cauda/asas)',vd)]:[]),ok])});
})();
