/* Núcleo local da Astra. Sem dependências e sem rede própria: quem usa entrega os adaptadores (arquivos, modelo, armazenamento).
   Serve tanto no painel local do Ally quanto dentro do Eclipse. */
(()=>{
'use strict';
const A=window.AstraNucleo={};

/* ---------- utilidades ---------- */
const estimar=A.estimar=s=>Math.ceil(String(s??'').length/3.5); // estimativa para código; o valor medido vem do modelo
const cortar=A.cortar=(s,n)=>{s=String(s??'');return s.length>n?s.slice(0,n)+'\n[… cortado, '+(s.length-n)+' caracteres a mais]':s};
/** Impressão curta de conteúdo: serve para detectar mudança, não para segurança. */
const marca=A.marca=s=>{let a=0x811c9dc5,b=0x1b873593;s=String(s);for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=Math.imul(a^c,16777619);b=Math.imul(b^c,2246822519)^(b>>>13)}return(a>>>0).toString(36)+(b>>>0).toString(36)+s.length.toString(36)};
const semAcento=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const VAZIAS=new Set('a o as os um uma de do da dos das em no na nos nas e ou que com para por se ao sem mais como the of to in is and or for public private protected static final void return new class int this import package string'.split(' '));
/* Ponte entre o português da pessoa e o inglês do código. */
const SIN={cavalo:['horse'],cavalos:['horse'],egua:['mare','horse'],garanhao:['stallion','stud'],filhote:['foal'],potro:['foal'],pelagem:['coat'],genetica:['genetics','gene','genome'],gene:['allele'],reproducao:['breed','breeding'],cruzamento:['breed','breeding'],gestacao:['pregnancy','gestation'],ovo:['egg'],raca:['breed'],mercado:['market'],economia:['market','economy','price'],preco:['price','cost'],leilao:['auction'],loja:['shop'],dinheiro:['money','coins','balance'],competicao:['competition','show'],corrida:['race'],aula:['lesson'],escola:['school'],veterinario:['vet'],doenca:['disease','illness'],cor:['color'],textura:['texture'],cache:['cache'],desempenho:['perf','bench'],rota:['route'],trilha:['trail'],cavalgada:['trail','ride'],estabulo:['stable'],configuracao:['config'],rede:['net','packet'],pacote:['packet'],salvar:['save'],carregar:['load'],tela:['screen'],entidade:['entity'],mundo:['level','world'],estrutura:['structure'],teste:['test'],pintar:['paint'],pintura:['paint','painter'],regiao:['region'],nome:['name'],dono:['owner'],vila:['village'],casa:['house','estate'],propriedade:['estate'],idade:['age'],velocidade:['speed'],salto:['jump'],pulo:['jump'],comida:['food'],agua:['water'],treino:['training'],vender:['sell'],comprar:['buy']};
/* aceita variações: pintada, pintado e pintando encontram pintar */
const sinonimos=w=>{if(SIN[w])return SIN[w];if(w.length<5)return[];let m=null,n=0;for(const k in SIN){let i=0;while(i<k.length&&k[i]===w[i])i++;if(i>=Math.max(4,k.length-2)&&i>=w.length-4&&i>n){m=k;n=i}}return m?SIN[m]:[]};
const radical=w=>w.length>4&&w.endsWith('s')?w.slice(0,-1):w;
function palavras(s){const r=[];for(const m of semAcento(String(s)).matchAll(/[A-Za-z][A-Za-z0-9]*|\d{2,}/g)){const w=m[0],p=w.replace(/([a-z0-9])([A-Z])/g,'$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g,'$1 $2').toLowerCase().split(' ');if(p.length>1)r.push(w.toLowerCase());for(const x of p)if(x.length>1&&!VAZIAS.has(x))r.push(radical(x))}return r}

/* ---------- leitura de Java ---------- */
/** Apaga comentários e textos sem mudar posições, para contar chaves com segurança. */
function mascarar(s){const o=s.split('');let i=0;const apaga=(a,b)=>{for(let k=a;k<b&&k<o.length;k++)if(o[k]!=='\n')o[k]=' '};
 while(i<s.length){const c=s[i],d=s[i+1];let j;
  if(c==='/'&&d==='/'){j=s.indexOf('\n',i);if(j<0)j=s.length;apaga(i,j);i=j}
  else if(c==='/'&&d==='*'){j=s.indexOf('*/',i+2);j=j<0?s.length:j+2;apaga(i,j);i=j}
  else if(c==='"'&&s.startsWith('"""',i)){j=i+3;while(j<s.length&&!s.startsWith('"""',j))j+=s[j]==='\\'?2:1;j+=3;apaga(i,j);i=j}
  else if(c==='"'||c==="'"){j=i+1;while(j<s.length&&s[j]!==c&&s[j]!=='\n')j+=s[j]==='\\'?2:1;j++;apaga(i,j);i=j}
  else i++}
 return o.join('')}
const CONTROLE=new Set(['if','for','while','switch','catch','synchronized','try','do','else','return','new']);
function simbolosJava(src){
 const m=mascarar(src),linhas=[0];for(let i=0;i<src.length;i++)if(src[i]==='\n')linhas.push(i+1);
 const linha=p=>{let a=0,b=linhas.length-1;while(a<b){const k=(a+b+1)>>1;if(linhas[k]<=p)a=k;else b=k-1}return a+1};
 const pilha=[],out=[];let ini=0,par=0,sobra=0;
 for(let i=0;i<m.length;i++){const c=m[i];
  if(c==='(')par++;else if(c===')')par--;
  else if(c===';'&&par===0)ini=i+1;
  else if(c==='{'){
   const topo=pilha[pilha.length-1],x={k:'bloco',par,ini,dentro:par>0};
   if(par===0&&(!topo||topo.k==='tipo')){
    const bruto=m.slice(ini,i),h=bruto.trim(),t=/(?:^|[\s)])(class|interface|enum|record)\s+([A-Za-z_$][\w$]*)/.exec(h);let p0=ini+bruto.search(/\S/);if(p0<ini)p0=ini;
    if(t)Object.assign(x,{k:'tipo',nome:t[2],a:p0,corpo:i,cab:src.slice(p0,i).trim()});
    else if(topo){const q=h.replace(/\bthrows\s+[\w$.,\s<>@]+$/,'').trimEnd();if(q.endsWith(')')){let n=0,j=q.length-1;for(;j>=0;j--){if(q[j]===')')n++;else if(q[j]==='('&&--n===0)break}const b=/(?:(\S+)\s+)?([A-Za-z_$][\w$]*)\s*$/.exec(q.slice(0,j));if(b&&!/(^|[^\w$])new$/.test(b[1]||'')&&!CONTROLE.has(b[2]))Object.assign(x,{k:'metodo',nome:b[2],a:p0,corpo:i,cab:src.slice(p0,i).trim()})}}}
   pilha.push(x);par=0;if(!x.dentro)ini=i+1}
  else if(c==='}'){const x=pilha.pop();if(!x){sobra++;continue}par=x.par;if(x.dentro)ini=x.ini;else{ini=i+1;par=0}
   if(x.k!=='bloco')out.push({k:x.k,nome:x.nome,pai:pilha.filter(y=>y.k==='tipo').map(y=>y.nome).join('.'),a:x.a,corpo:x.corpo,b:i+1,l0:linha(x.a),l1:linha(i),cab:x.cab})}}
 return{ok:pilha.length===0&&!sobra,simbolos:out.sort((p,q)=>p.a-q.a),mascara:m}}
A.simbolosJava=simbolosJava;

/* ---------- índice do projeto ---------- */
const INDEXAR=/\.(java|json|toml|mcmeta|md|gradle|js|ps1|cs|lang|txt|gd|tscn|py|godot|cfg|gdshader|luau)$/i,PESADO=400000;
A.Indice=class{
 constructor(){this.arq={};this.mudou()}
 mudou(){this._df=null}
 pedacos(path,txt){
  const nome=path.split('/').pop(),p=[];
  if(/\.java$/i.test(path)){const r=simbolosJava(txt);
   for(const s of r.simbolos){if(s.k==='metodo')p.push({k:'metodo',n:s.nome,pai:s.pai,l0:s.l0,l1:s.l1,a:s.a,b:s.b,t:txt.slice(s.a,s.b)});
    else{const fil=r.simbolos.filter(f=>f!==s&&f.a>s.a&&f.b<=s.b&&f.pai===(s.pai?s.pai+'.':'')+s.nome);let t='',c=s.a;for(const f of fil){t+=txt.slice(c,f.a)+(f.k==='metodo'?f.cab+';':f.cab+' {…}');c=f.b}t+=txt.slice(c,s.b);p.push({k:'tipo',n:s.nome,pai:s.pai,l0:s.l0,l1:s.l1,a:s.a,b:s.b,t:t.replace(/\n\s*\n+/g,'\n')})}}
   if(p.length)return p}
  const L=txt.split('\n');for(let i=0;i<L.length;i+=60){const t=L.slice(i,i+60).join('\n');if(t.trim())p.push({k:'trecho',n:nome,pai:'',l0:i+1,l1:Math.min(L.length,i+60),t})}
  return p}
 por(path,txt,info={}){
  const P=this.pedacos(path,txt).map(x=>{const tf={};for(const w of palavras(x.t))tf[w]=Math.min(12,(tf[w]||0)+1);for(const w of palavras(path))tf[w]=(tf[w]||0)+2;for(const w of palavras(x.pai))tf[w]=(tf[w]||0)+2;for(const w of palavras(x.n))tf[w]=(tf[w]||0)+5;let len=0;for(const k in tf)len+=tf[k];return{k:x.k,n:x.n,pai:x.pai,l0:x.l0,l1:x.l1,tam:x.t.length,tf,len}});
  this.arq[path]={m:marca(txt),s:info.s,t:info.t,tam:txt.length,P};this.mudou()}
 tirar(path){delete this.arq[path];this.mudou()}
 /** Só relê o que mudou. fs.listar() -> [{path,s,t}], fs.ler(path) -> texto. */
 async atualizar(fs,{sinal,aviso}={}){
  const l=(await fs.listar()).filter(f=>INDEXAR.test(f.path)&&f.s<PESADO),vivos=new Set(l.map(f=>f.path)),r={lidos:0,iguais:0,removidos:0,arquivos:l.length};
  for(const p of Object.keys(this.arq))if(!vivos.has(p)){this.tirar(p);r.removidos++}
  for(const f of l){if(sinal?.aborted)throw Object.assign(Error('interrompido'),{parar:true});const a=this.arq[f.path];if(a&&a.s===f.s&&a.t===f.t){r.iguais++;continue}this.por(f.path,await fs.ler(f.path),f);r.lidos++;if(r.lidos%20===0)aviso?.(r)}
  return r}
 get total(){return Object.values(this.arq).reduce((s,a)=>s+a.tam,0)}
 buscar(q,{n=12,tipo}={}){
  if(!this._df){const df={};let N=0,soma=0;for(const a of Object.values(this.arq))for(const p of a.P){N++;soma+=p.len;for(const w in p.tf)df[w]=(df[w]||0)+1}this._df=df;this._N=N;this._med=soma/(N||1)}
  const Q=new Map();for(const w of palavras(q)){Q.set(w,Math.max(Q.get(w)||0,1));for(const s of sinonimos(w))for(const z of palavras(s))Q.set(z,Math.max(Q.get(z)||0,.8))}
  const R=[];for(const[path,a]of Object.entries(this.arq))for(const p of a.P){if(tipo&&p.k!==tipo)continue;let s=0,casou=0;for(const[w,peso]of Q){const f=p.tf[w];if(!f)continue;casou++;const idf=Math.log(1+(this._N-this._df[w]+.5)/(this._df[w]+.5));s+=peso*idf*f*2.2/(f+1.2*(.25+.75*p.len/this._med))}if(s>0)R.push({path,k:p.k,n:p.n,pai:p.pai,l0:p.l0,l1:p.l1,tam:p.tam,pts:s*(1+.15*(casou-1))*(/(^|\/)(test|testes)\/|Test\w*\.java$|^TESTE_/.test(path)?.6:1)*(p.k==='trecho'?.7:1)})}
  return R.sort((x,y)=>y.pts-x.pts).slice(0,n)}
 simbolo(nome){const[a,b]=nome.includes('.')?[nome.slice(0,nome.lastIndexOf('.')),nome.slice(nome.lastIndexOf('.')+1)]:['',nome],r=[];for(const[path,f]of Object.entries(this.arq))for(const p of f.P)if(p.n===b&&p.k!=='trecho'&&(!a||p.pai===a||p.pai.endsWith('.'+a)))r.push({path,...p,tf:undefined});return r}
 /** Monta só os trechos relevantes, dentro de um teto de tokens. */
 async pacote(fs,q,{teto=2500,n=14,incluir=[]}={}){
  const H=[...incluir.flatMap(s=>this.simbolo(s)),...this.buscar(q,{n})],usados=[],cache={};let t='',gasto=0,inteiro=0;const topo=H[0]?.pts||1;
  for(const h of H){if(h.pts!=null&&h.pts<topo*.3)break;if(usados.some(u=>u.path===h.path&&u.l0<=h.l0&&u.l1>=h.l1))continue;
   if(cache[h.path]==null){cache[h.path]=await fs.ler(h.path);}
   const fonte=cache[h.path],ped=this.pedacos(h.path,fonte).find(p=>p.n===h.n&&p.k===h.k&&p.l0===h.l0);if(!ped)continue;
   let corpo=ped.t;const cab='// '+h.path+':'+h.l0+'-'+h.l1+(h.pai?' em '+h.pai:'')+'\n',sobra=teto-gasto-estimar(cab)-4;if(sobra<60)break;
   const cota=Math.min(sobra,Math.max(400,Math.floor(teto*.35)));/* uma classe enorme não pode tomar o lugar das outras */if(estimar(corpo)>cota){if(cota<150)continue;corpo=this.encolher(corpo,q,Math.floor(cota*3.4))}
   t+=cab+corpo+'\n\n';gasto=estimar(t);usados.push({path:h.path,l0:h.l0,l1:h.l1,n:h.n,m:this.arq[h.path]?.m})}
  for(const p in cache)if(usados.some(u=>u.path===p))inteiro+=estimar(cache[p]);
  return{texto:t.trim(),tokens:gasto,usados,inteiro}}
 /** Mantém o começo e as linhas que falam do assunto. */
 encolher(txt,q,max){const Q=new Set(palavras(q).flatMap(w=>[w,...sinonimos(w)])),L=txt.split('\n'),v=L.map((l,i)=>({i,s:(i<3?100:0)+palavras(l).filter(w=>Q.has(w)).length}));for(const x of v)if(x.s&&x.s<100)for(const d of[-2,-1,1,2]){const y=v[x.i+d];if(y&&!y.s)y.s=.5}
  const fica=new Set();let n=0;for(const x of v.slice().sort((a,b)=>b.s-a.s||a.i-b.i)){const z=L[x.i].length+8;if(n+z>max)continue;fica.add(x.i);n+=z}let o='',pulou=false;for(let i=0;i<L.length;i++){if(fica.has(i)){o+=L[i]+'\n';pulou=false}else if(!pulou){o+='    // …\n';pulou=true}}return o.trimEnd()}
 toJSON(){return{v:1,arq:this.arq}}
 static de(j){const i=new A.Indice();if(j?.v===1)i.arq=j.arq;return i}
};

/* ---------- memória do projeto ---------- */
A.Memoria=class{
 constructor(j){Object.assign(this,{notas:[],analises:{},falhas:{}},j)}
 lembrar(k,x){x=cortar(String(x).trim(),600);if(!x||this.notas.some(n=>n.x===x))return false;this.notas.push({k,x,t:Date.now()});if(this.notas.length>400)this.notas.splice(0,this.notas.length-400);return true}
 recordar(q,{teto=350}={}){const Q=new Set(palavras(q)),r=[];let g=0;const l=this.notas.map((n,i)=>({n,s:palavras(n.x).filter(w=>Q.has(w)).length*3+(n.k==='decisão'?1:0)+i/this.notas.length})).filter(x=>x.s>=1).sort((a,b)=>b.s-a.s);for(const{n}of l){const t=n.k+': '+n.x,c=estimar(t);if(g+c>teto)continue;g+=c;r.push(t)}return r}
 /** Uma análise só vale enquanto os arquivos que a sustentam não mudarem. */
 achar(chave,indice){const a=this.analises[chave];if(!a)return null;if(a.base.some(b=>indice.arq[b.path]?.m!==b.m)){delete this.analises[chave];return null}a.usos=(a.usos||0)+1;return a}
 guardar(chave,resposta,base,tokens){const u=new Map(base.map(b=>[b.path,{path:b.path,m:b.m}]));this.analises[chave]={resposta,base:[...u.values()],tokens,t:Date.now(),usos:0};const k=Object.keys(this.analises);if(k.length>200)k.sort((a,b)=>this.analises[a].t-this.analises[b].t).slice(0,k.length-200).forEach(x=>delete this.analises[x])}
 falhou(assinatura,tentativa){const f=this.falhas[assinatura]||(this.falhas[assinatura]={n:0,tentativas:[]});f.n++;f.t=Date.now();if(tentativa&&!f.tentativas.includes(tentativa))f.tentativas.push(cortar(tentativa,240));f.tentativas=f.tentativas.slice(-6);return f}
};

/* ---------- economia de tokens ---------- */
const dia=t=>{const d=new Date(t);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
A.Economia=class{
 constructor(j){Object.assign(this,{reg:[],limites:{externoLigado:false,porPedido:6000,dia:20000,mes:200000}},j)}
 /** onde: 'regra' (sem IA), 'reuso', 'local' ou 'externa'. medido=false quando os tokens são estimativa. */
 anotar(e){this.reg.push({t:Date.now(),entrada:0,saida:0,inteiro:0,medido:false,ok:true,...e});if(this.reg.length>5000)this.reg.splice(0,this.reg.length-5000)}
 externo(desde){return this.reg.filter(r=>r.onde==='externa'&&r.t>=desde).reduce((s,r)=>s+r.entrada+r.saida,0)}
 pode(tokens,agora=Date.now()){const l=this.limites,d=new Date(agora),hoje=new Date(d.getFullYear(),d.getMonth(),d.getDate()).getTime(),mes=new Date(d.getFullYear(),d.getMonth(),1).getTime();
  if(!l.externoLigado)return{ok:false,por:'o uso de IA externa está desligado'};if(tokens>l.porPedido)return{ok:false,por:'o pedido passa do limite de '+l.porPedido+' tokens'};
  if(this.externo(hoje)+tokens>l.dia)return{ok:false,por:'o limite diário de '+l.dia+' tokens seria ultrapassado'};if(this.externo(mes)+tokens>l.mes)return{ok:false,por:'o limite mensal de '+l.mes+' tokens seria ultrapassado'};return{ok:true}}
 resumo(desde=0){const r=this.reg.filter(x=>x.t>=desde),c=o=>r.filter(x=>x.onde===o),s=(l,f)=>l.reduce((a,x)=>a+f(x),0),fora=c('externa');
  return{tarefas:r.length,regra:c('regra').length,reuso:c('reuso').length,local:c('local').length,externa:fora.length,tokensLocais:s(c('local'),x=>x.entrada+x.saida),tokensExternos:s(fora,x=>x.entrada+x.saida),
   /* o que iria para fora se a mesma tarefa fosse enviada com os mesmos trechos */ evitados:s(r.filter(x=>x.onde!=='externa'&&x.ok),x=>x.entrada+x.saida),
   /* diferença entre mandar arquivos inteiros e mandar só os trechos */ recortados:s(r,x=>Math.max(0,x.inteiro-x.entrada)),
   dias:[...r.reduce((m,x)=>{const k=dia(x.t),d=m.get(k)||{dia:k,local:0,externa:0};if(x.onde==='externa')d.externa+=x.entrada+x.saida;else d.local+=x.entrada+x.saida;return m.set(k,d)},new Map()).values()].slice(-14)}}
};

/* ---------- escolha de quem resolve ---------- */
const E=A.Especialistas={
 planejamento:{nome:'Planejamento',pal:'planeje planejar plano etapas dividir organizar roadmap ideia projeto priorizar',prefere:['geral','codigo'],papel:'Divida o trabalho em etapas pequenas e verificáveis.'},
 programacao:{nome:'Programação',pal:'criar adicionar implementar codigo classe metodo java sistema item bloco funcao editar mudar refatorar genetica reproducao economia npc competicao',prefere:['codigo','geral'],papel:'Escreva Java 17 para Forge 1.20.1 com a menor mudança que resolve, seguindo o estilo do projeto.'},
 testes:{nome:'Testes e correção',pal:'erro bug falha crash corrigir quebrou excecao log teste testar incompatibilidade compilar compilacao',prefere:['codigo','geral'],papel:'Ache a causa antes de mudar. Aponte a linha, corrija só o necessário e diga como verificar.'},
 otimizacao:{nome:'Otimização',pal:'lento lag fps tps otimizar desempenho memoria travando travamento stutter cache alocacao',prefere:['codigo','geral'],papel:'Procure trabalho repetido por tick ou por frame, alocação e buscas em área. Não troque corretude por velocidade.'},
 seguranca:{nome:'Segurança',pal:'seguranca seguro permissao virus defender dependencia procedencia exploit pacote malicioso',prefere:['codigo','geral'],papel:'Aponte riscos concretos no código dado: dados vindos do cliente sem conferência, arquivos, processos e rede.'},
 design:{nome:'Design e criatividade',pal:'historia nome descricao tema visual criatividade dialogo missao lore interface',prefere:['geral','codigo'],papel:'Proponha ideias concretas, curtas e coerentes com o projeto.'},
 texturas:{nome:'Texturas e animações',pal:'textura modelo animacao geckolib sprite pixel uv pelagem desenho 3d keyframe blockbench',prefere:['visao','geral'],papel:'Trabalhe com arquivos de modelo, animação e textura do Minecraft. Não invente ossos ou caminhos.'}};
const PESO={mixin:2,concorrencia:3,thread:2,arquitetura:3,migrar:3,renderizacao:2,shader:3,rede:1,sincronizar:2,algoritmo:2,refatorar:2,reescrever:3,balancear:1,todos:1,inteiro:2,completo:2,sistema:2};
A.Roteador={
 classificar(txt){const W=new Set(palavras(txt));let m=['programacao',0];for(const[k,e]of Object.entries(E)){const n=palavras(e.pal).filter(w=>W.has(w)).length;if(n>m[1])m=[k,n]}let d=1;for(const w in PESO)if(W.has(w))d+=PESO[w];d+=Math.min(3,Math.floor(txt.length/500));return{especialista:m[0],dificuldade:Math.min(10,d)}},
 /** modelos: [{nome,bytes,usos:['codigo'|'geral'|'visao']}]. rec: {ramLivre,vramLivre,gpu,jogo}. Deixa 1,5 GB livres para o sistema. */
 cabe(m,rec,ctx=8192){const preciso=m.bytes*1.1+ctx*110000,reserva=1.5e9;if(rec.ativos?.includes(m.nome))return{ok:true,em:rec.gpu?'gpu':'cpu',preciso};/* medido no Ally: mesmo no vídeo, o modelo ocupa na RAM quase o próprio tamanho */if(rec.gpu&&rec.vramLivre>preciso&&rec.ramLivre>m.bytes*.9+1e9)return{ok:true,em:'gpu',preciso};if(rec.ramLivre-reserva>preciso)return{ok:true,em:'cpu',preciso};return{ok:false,preciso}},
 decidir(txt,{modelos=[],rec={},falhas=0}={}){const c=this.classificar(txt),e=E[c.especialista],base={...c,papel:e.papel};
  if(falhas>=2||c.dificuldade>=9)return{...base,onde:'externa',por:falhas>=2?'a IA local já falhou '+falhas+' vezes neste problema':'a tarefa é complexa demais para os modelos deste aparelho'};
  if(!modelos.length)return{...base,onde:'sem_modelo',por:'nenhum modelo local está disponível agora'};
  if(rec.jogo)return{...base,onde:'esperar',por:'há um Java aberto (jogo ou compilação); a IA local atrapalharia'};
  for(const u of[...e.prefere,'geral','codigo'])for(const m of modelos.filter(m=>m.usos.includes(u)).sort((a,b)=>b.bytes-a.bytes)){const r=this.cabe(m,rec);if(r.ok)return{...base,onde:'local',modelo:m.nome,em:r.em,por:'cabe na '+(r.em==='gpu'?'memória de vídeo':'memória RAM')}}
  return{...base,onde:'esperar',por:'não há memória livre para nenhum modelo instalado'}}
};
/** O que cada família de modelo sabe fazer. Um nome desconhecido entra só como uso geral. */
A.usosDe=n=>/coder|code|devstral|starcoder/i.test(n)?['codigo']:/gemma3|qwen3\.5|llava|vision|-vl/i.test(n)?['geral','visao']:['geral'];

/* ---------- freios ---------- */
A.Trava=class{
 constructor(l={}){this.l={acoes:40,igual:2,mesmoErro:2,semAvanco:5,minutos:30,tokens:150000,...l};this.n=0;this.vistas={};this.erros={};this.parado=0;this.tokens=0;this.t0=this.visto=Date.now();this.dormiu=0}
 /** Chamado de tempos em tempos: um buraco grande entre duas chamadas é o aparelho suspenso, e não conta no limite. */
 pulso(agora=Date.now()){if(agora-this.visto>120000)this.dormiu+=agora-this.visto;this.visto=agora}
 antes(chave){const l=this.l;this.pulso();if(++this.n>l.acoes)return'passou de '+l.acoes+' ações';if(Date.now()-this.t0-this.dormiu>l.minutos*60000)return'passou de '+l.minutos+' minutos';if(this.tokens>l.tokens)return'passou de '+l.tokens+' tokens locais';if(this.parado>=l.semAvanco)return this.parado+' ações seguidas sem avanço';this.vistas[chave]=(this.vistas[chave]||0)+1;return null}
 repetida(chave){return(this.vistas[chave]||0)>this.l.igual}
 erro(ass){this.erros[ass]=(this.erros[ass]||0)+1;this.parado++;return this.erros[ass]>this.l.mesmoErro?'o mesmo erro apareceu '+this.erros[ass]+' vezes':null}
 avancou(){this.parado=0}
};

/* ---------- alteração pontual ---------- */
A.aplicarTrecho=(texto,antigo,novo)=>{
 const crlf=texto.includes('\r\n'),t=texto.replace(/\r\n/g,'\n'),o=String(antigo??'').replace(/\r\n/g,'\n'),n=String(novo??'').replace(/\r\n/g,'\n');if(!o.trim())throw Error('o trecho antigo está vazio');if(o===n)throw Error('o trecho novo é igual ao antigo');
 let i=t.indexOf(o),fim=o.length,sub=n;if(i>=0&&t.indexOf(o,i+1)>=0)throw Error('o trecho antigo aparece mais de uma vez; copie mais linhas em volta');
 if(i<0){/* modelos pequenos erram a indentação: aceita só se as linhas, sem espaços das pontas, existirem uma única vez */
  const L=t.split('\n'),O=o.split('\n').map(x=>x.trim());while(O.length&&!O[0])O.shift();while(O.length&&!O[O.length-1])O.pop();const P=[];for(let k=0;k+O.length<=L.length;k++)if(O.every((x,j)=>L[k+j].trim()===x))P.push(k);
  if(P.length!==1)throw Error(P.length?'o trecho antigo aparece mais de uma vez; copie mais linhas em volta':'o trecho antigo não existe no arquivo');
  i=L.slice(0,P[0]).reduce((s,x)=>s+x.length+1,0);fim=L.slice(P[0],P[0]+O.length).join('\n').length;const N=n.replace(/^\n+|\n+$/g,'').split('\n'),ind=L[P[0]].match(/^\s*/)[0],ni=N.find(x=>x.trim())?.match(/^\s*/)[0]||'';sub=N.map(x=>x.trim()?ind+(x.startsWith(ni)?x.slice(ni.length):x.trimStart()):'').join('\n')}
 const z=t.slice(0,i)+sub+t.slice(i+fim);return crlf?z.replace(/\n/g,'\r\n'):z};

/** Troca um método inteiro (alvo 'Classe.metodo') ou acrescenta um à classe (alvo 'Classe'). O programa acha o lugar; a IA só escreve o método. */
A.encaixarMetodo=(texto,alvo,codigo,inserir)=>{
 const crlf=texto.includes('\r\n'),t=texto.replace(/\r\n/g,'\n'),cod=String(codigo||'').replace(/\r\n/g,'\n').replace(/^\s*```\w*\n|\n```\s*$/g,'').replace(/^\n+|\s+$/g,''),r=simbolosJava('class __X{\n'+cod+'\n}'),ms=r.simbolos.filter(s=>s.k==='metodo'&&s.pai==='__X');
 if(!r.ok||ms.length!==1||r.simbolos.some(s=>s.k==='tipo'&&s.nome!=='__X'))throw Error('escreva um único método completo, com a assinatura e o corpo entre { }, sem a classe em volta');
 /* nada além do método: campos soltos iriam se acumulando no arquivo */const fora=('class __X{\n'+cod).slice(11,ms[0].a)+('class __X{\n'+cod).slice(ms[0].b);if(fora.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,'').replace(/@\w+(\([^)]*\))?/g,'').trim())throw Error('mande só o método, sem campos nem outras linhas fora dele');
 const S=simbolosJava(t).simbolos,nome=s=>(s.pai?s.pai+'.':'')+s.nome,alvos=S.filter(s=>nome(s)===alvo&&s.k===(inserir?'tipo':'metodo')),ass=s=>/\(([\s\S]*)\)/.exec(s.cab)?.[1].split(',').map(p=>p.trim().split(/\s+/).slice(0,-1).join(' ')).join(',')??'';
 if(!alvos.length)throw Error('não existe '+alvo+' nesse arquivo');const novo=ms[0];let z=alvos[0];
 if(!inserir){if(novo.nome!==z.nome)throw Error('o método deve continuar se chamando '+z.nome+'; para um método novo use inserir_metodo');if(alvos.length>1){z=alvos.find(x=>ass(x)===ass(novo));if(!z)throw Error('há mais de um '+alvo+'; mantenha os mesmos parâmetros do que será trocado')}}
 else if(S.some(s=>s.k==='metodo'&&s.pai===alvo&&s.nome===novo.nome&&ass(s)===ass(novo)))throw Error('já existe '+novo.nome+' com esses parâmetros; use trocar_metodo');
 const col=p=>/^[ \t]*/.exec(t.slice(t.lastIndexOf('\n',p-1)+1))[0],ind=inserir?col(z.a)+'    ':col(z.a),L=cod.split('\n'),base=(L.slice(1).filter(x=>x.trim()).map(x=>/^\s*/.exec(x)[0].length).sort((a,b)=>a-b)[0])??0,ult=L.length>1?/^\s*/.exec(L[L.length-1])[0].length:0,tira=Math.min(base,ult),fmt=L.map((x,i)=>!x.trim()?'':i?ind+x.slice(Math.min(tira,/^\s*/.exec(x)[0].length)):x.trimStart()).join('\n');
 let o;if(inserir){const fim=z.b-1,antes=t.slice(0,fim).trimEnd();o=antes+'\n\n'+ind+fmt+'\n'+col(z.a)+t.slice(fim)}else{/* o comentário e as anotações que já existiam ficam, se a IA não as repetiu */const an=/^((?:\s*@\w+(?:\([^)]*\))?\s+)+)/.exec(t.slice(z.a,z.corpo));const doc=/\*\/\s*$/.test(t.slice(0,z.a))?/^\/\*[\s\S]*?\*\/\s*/.exec(fmt)?.[0].length||0:0;/* o comentário original fica; o repetido pela IA sai */o=t.slice(0,z.a)+(an&&!/^\s*(\/\*[\s\S]*?\*\/\s*)?@/.test(cod)?an[1].trimStart():'')+fmt.slice(doc)+t.slice(z.b)}
 if(o===t)throw Error('o método escrito é igual ao atual; nada mudou');return crlf?o.replace(/\n/g,'\r\n'):o};

/* ---------- pedido compacto para uma IA externa ---------- */
A.pedidoCompacto=({tarefa,erro,tentativas=[],trechos='',contexto='',falta=''},teto=3000)=>{
 const partes=[['Ambiente','Minecraft Forge 1.20.1 (47.x), Java 17, mapeamento oficial.'+(contexto?' '+contexto:'')],['Tarefa',cortar(tarefa,900)],['Erro atual',erro?cortar(erro,1400):''],['Já tentado, sem sucesso',tentativas.slice(-4).map(x=>'- '+cortar(x,220)).join('\n')],['O que falta',falta]].filter(x=>x[1]).map(([a,b])=>a+':\n'+b),fim='Responda com a causa em até 3 frases e só os blocos alterados, no formato ARQUIVO / ANTIGO / NOVO. Não reescreva arquivos inteiros.';
 const base=partes.join('\n\n'),sobra=teto-estimar(base+fim)-12;const tr=sobra>80?cortar(trechos,Math.floor(sobra*3.4)):'';const texto=base+(tr?'\n\nTrechos relevantes:\n'+tr:'')+'\n\n'+fim;
 return{texto:A.semSegredos(texto),tokens:estimar(texto)}};
/** Nada que pareça senha, chave, e-mail ou pasta pessoal sai num pedido. */
A.semSegredos=s=>s.replace(/\b(sk-[\w-]{12,}|gh[pousr]_\w{20,}|AKIA[0-9A-Z]{16}|eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]+)/g,'[chave removida]').replace(/((?:password|passwd|senha|secret|token|api[_-]?key)["']?\s*[:=]\s*["']?)[^\s"',;]{6,}/gi,'$1[removido]').replace(/[\w.+-]+@[\w-]+\.[\w.]{2,}/g,'[e-mail removido]').replace(/([A-Za-z]:[\\/]+Users[\\/]+)[^\\/\s"']+/g,'$1[usuario]').replace(/(\/(?:Users|home)\/)[^/\s"']+/g,'$1[usuario]');
})();
