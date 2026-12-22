/* Ferramentas de mods que não gastam tokens: leitura de logs, conferência do projeto, desempenho, segurança e modelos de arquivos. */
(()=>{
'use strict';
const A=window.AstraNucleo,F=A.Forja={};
const norm=p=>p.replace(/\\/g,'/');

/* ---------- logs de compilação e do jogo ---------- */
F.analisarLog=(txt,{pacote=''}={})=>{
 const L=txt.replace(/\r/g,'').split('\n'),mapa=new Map();let lag=0;
 const add=(tipo,grav,msg,x={})=>{msg=msg.trim().replace(/\s+/g,' ');const ass=A.marca(tipo+'|'+msg.replace(/@[0-9a-f]{5,}|0x[0-9a-f]+|\b\d+\b/g,'#')+'|'+(x.arquivo||''));const e=mapa.get(ass);if(e){e.vezes++;if(x.linha&&!e.linhas.includes(x.linha))e.linhas.push(x.linha);return e}const n={ass,tipo,grav,msg,vezes:1,linhas:x.linha?[x.linha]:[],...x};mapa.set(ass,n);return n};
 for(let i=0;i<L.length;i++){const l=L[i];let m;
  if(m=/^(.*?\.java):(\d+): (error|warning|erro|advertência|aviso): ?(.*)$/.exec(l.trim())){let msg=m[4],dono='';const cod=[];/* o PowerShell às vezes quebra a mensagem na linha seguinte e mete o próprio ruído no meio */
   for(let k=i+1;k<Math.min(L.length,i+7);k++){const z=L[k];if(/^\s*\+ (CategoryInfo|FullyQualifiedErrorId)|^(At |No )line|^\s*$|RemoteException/.test(z))continue;if(/\.java:\d+: |^> Task|^\d+ (error|warning)/.test(z))break;if(/^\s*\^/.test(z)){/* o nome que o compilador não achou vem depois da seta */const s=/^\s*(?:symbol|símbolo)\s*:\s*(.+)$/.exec(L[k+1]||'');if(s){msg+=' ('+s[1].trim().replace(/\s+/g,' ')+')';const q=/^\s*(?:location|local\w*)\s*:\s*(?:variable \w+ of type |(?:class|enum|interface|record) )([\w.]+)/.exec(L[k+2]||'');if(q)dono=q[1].split('.').pop()}break}if(!msg||/^\[\w+\]\s*$/.test(msg)){msg+=(msg?' ':'')+z.trim();continue}cod.push(z.trim())}
   add('compilacao',/^e/i.test(m[3])?3:1,msg,{arquivo:norm(m[1]),linha:+m[2],codigo:cod.slice(0,3).join(' | '),...(dono?{dono}:{})});continue}
  /* Luau (Roblox): luau-analyze 'arq.luau(l,c): TypeError: msg' e falha de teste 'FALHOU nome: ./arq.luau:l: msg' */
  if(m=/^(?:FALHOU (.+?): )?\.?\/?(\S+?\.luau)(?:\((\d+),\d+\)|:(\d+)):? (?:(\w+Error|\w+): )?(.*)$/.exec(l.trim())){const ex=[];for(let k=i+1;k<Math.min(L.length,i+5)&&/^\s+\S|^`|^this is|^but got|^\t/.test(L[k]);k++)ex.push(L[k].trim());add('compilacao',3,(m[1]?'teste '+m[1]+': ':'')+(m[5]&&m[5]!=='TypeError'&&m[5]!=='SyntaxError'?m[5]+': ':'')+m[6]+(ex.length?' '+ex.join(' '):''),{arquivo:norm(m[2]),linha:+(m[3]||m[4])});continue}
  if(/^\* What went wrong:/.test(l)){const b=[];for(let k=i+1;k<L.length&&!/^\* Try:/.test(L[k])&&b.length<8;k++)if(L[k].trim())b.push(L[k].trim());add('gradle',/Compilation failed/.test(b.join(' '))?2:3,b.join(' '));continue}
  if(m=/Mod ID: '([^']+)', Requested by: '([^']+)', Expected range: '([^']+)', Actual version: '([^']+)'/.exec(l)){add('dependencia',3,`${m[2]} precisa de ${m[1]} ${m[3]}; instalado: ${m[4]}`,{mod:m[1]});continue}
  if(/Can't keep up!|Can’t keep up!/.test(l)){lag++;continue}
  if(/OutOfMemoryError/.test(l)){add('memoria',3,l.replace(/^.*?(java\.lang\.OutOfMemoryError)/,'$1'));continue}
  if(/(InvalidInjection|MixinApply|InvalidMixin|MixinTransformer)\w*|Critical injection failure|Mixin apply.*failed/.test(l)&&!/^\s*at /.test(l)){add('mixin',3,l.replace(/^\[.*?\]: /,''),{});continue}
  if(m=/(Parsing error loading (?:recipe|loot table|advancement)|Couldn't (?:parse|load|read)[^:]*|Unable to (?:load|parse) model:?|Missing sprite|Failed to (?:load|parse))(.*)/.exec(l)){if(!/^\s*at /.test(l)){add('recurso',2,(m[1]+m[2]).slice(0,300));continue}}
  if(m=/^(?:.*?(?:Exception in thread "[^"]*" |: )|Caused by: |\s*)?((?:[a-z_][\w]*\.)+[A-Z]\w*(?:Exception|Error))(?::\s*(.*))?$/.exec(l)){
   if(/^\s+at /.test(l)||/RemoteException/.test(l))continue;const q=[];for(let k=i+1;k<Math.min(L.length,i+60);k++){const f=/^\s+at ((?:[\w$.<>\/@-]+))\(([^)]*)\)/.exec(L[k]);if(f)q.push({m:f[1].replace(/^[^/]*\/+/,''),a:f[2]});else if(!/^\s+\.\.\. \d+ more|^\s*$/.test(L[k]))break}
   if(!q.length)continue;const meu=pacote&&q.find(f=>f.m.startsWith(pacote))||null,f=meu||q[0],loc=/([\w$]+\.java):(\d+)/.exec(f.a);add('excecao',3,m[1].split('.').pop()+(m[2]?': '+m[2]:''),{metodo:f.m,arquivo:loc?.[1],linha:loc?+loc[2]:undefined,meu:!!meu,causa:/^Caused by/.test(l)})}}
 if(lag)add('desempenho',1,'o servidor ficou sem dar conta dos ticks '+lag+' vez(es)');
 const itens=[...mapa.values()].sort((a,b)=>b.grav-a.grav||(b.meu?1:0)-(a.meu?1:0)||(b.causa?1:0)-(a.causa?1:0)||b.vezes-a.vezes),ok=/BUILD SUCCESSFUL/.test(txt),falhou=/BUILD FAILED/.test(txt)||(!ok&&/^\s*ERROR: /m.test(txt));
 /* nunca calar diante do que não reconhece */if(!ok&&!itens.some(i=>i.grav>=2)){const f=L.filter(x=>x.trim()).slice(-6).join(' ');if(f)itens.unshift({ass:A.marca(f),tipo:'desconhecido',grav:falhou?3:2,msg:'não reconheci o resultado; fim do log: '+f.replace(/\s+/g,' ').slice(-500),vezes:1,linhas:[]})}
 return{ok:ok&&!falhou,falhou,linhas:L.length,itens,erros:itens.filter(i=>i.grav>=2),avisos:itens.filter(i=>i.grav<2)}};
/** Erros de compilação com conserto certo e único, sem IA. tipos: {Nome:[pacote]} do projeto. Na dúvida devolve null. */
const JDK={};for(const[p,l]of Object.entries({'java.util':'List Map Set ArrayList HashMap HashSet LinkedHashMap LinkedHashSet TreeMap EnumMap Random UUID Optional Locale Collections Arrays Collection Iterator Comparator Objects Deque ArrayDeque','java.util.function':'Function Supplier Consumer Predicate BiFunction BiConsumer','java.util.stream':'Collectors Stream IntStream','java.nio.file':'Path Files Paths','java.io':'IOException File'}))for(const n of l.split(' '))JDK[n]=p;
F.distancia=(a,b)=>{let p=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){const c=[i];for(let j=1;j<=b.length;j++)c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));p=c}return p[b.length]};
/** Campos (ou métodos) declarados direto em um tipo, sem entrar no corpo dos métodos. */
/** O mais parecido vence se estiver claramente à frente: 2 de distância, ou 1 e só ele começa igual. */
F.unicoParecido=(x,nomes)=>{const l=[...nomes].filter(v=>v!==x).map(v=>[v,F.distancia(x,v)]).sort((a,b)=>a[1]-b[1]),lim=Math.max(1,Math.floor(x.length*.34)),ini=v=>v.slice(0,2)===x.slice(0,2);if(!l.length||x.length<3||l[0][1]>lim)return null;if(l[1]&&l[1][1]<=l[0][1]+1&&!(ini(l[0][0])&&l.slice(1).every(([v,d])=>d>l[0][1]&&!ini(v))))return null;return l[0][0]};
F.membros=(fonte,met)=>{const s=fonte.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])'|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,' '),i=s.indexOf('{'),r=new Set();for(const m of(/\brecord\s+\w+[^(]*\(([\s\S]*)\)/.exec(s.slice(0,i))?.[1]||'').matchAll(/([a-z_]\w*)\s*(?=,|$)/g))r.add(m[1]);let raso='',c=0,p=0;for(const x of s.slice(i+1)){if(x==='}'){c--;raso+=c===0?';':'';continue}if(x==='{'){c++;continue}if(c)continue;if(x===')')p--;if(!p)raso+=x;if(x==='(')p++}
 if(met)for(const m of raso.matchAll(/[\w>\]]\s+([a-z_]\w*)\s*\(/g))r.add(m[1]);else for(const l of raso.split(';')){if(l.includes('('))continue;const z=l.split('=')[0];for(const m of(/[\w>\]]\s+([a-z_]\w*(?:\s*,\s*[a-z_]\w*)*)\s*$/.exec(z)?.[1]||'').split(','))if(m.trim())r.add(m.trim())}return r};
F.correcaoConhecida=(it,txt,tipos={},fonteDono='')=>{const nl=txt.includes('\r\n')?'\r\n':'\n',L=txt.split(/\r?\n/);let m;
 if(m=/cannot find symbol \((?:class|variable) ([A-Z]\w*)\)/.exec(it.msg)){const op=[...new Set([...(tipos[m[1]]||[]),...(JDK[m[1]]?[JDK[m[1]]]:[])])];if(op.length!==1||new RegExp('^import\\s+[\\w.]+\\.'+m[1]+';','m').test(txt))return null;let i=-1;L.forEach((x,k)=>{if(/^import\s/.test(x)||(i<0&&/^package\s/.test(x)))i=k});if(i<0)return null;L.splice(i+1,0,...(/^package/.test(L[i])?['']:[]),'import '+op[0]+'.'+m[1]+';');return{novo:L.join(nl),motivo:'acrescentei a importação de '+op[0]+'.'+m[1]}}
 /* nome digitado errado: só troca quando há um único nome visível bem parecido */
 if(m=/cannot find symbol \((variable|method) ([a-z_]\w*)/.exec(it.msg)){const met=m[1]==='method',x=m[2],S=A.simbolosJava(txt).simbolos,ms=S.filter(s=>s.k==='metodo'),limpo=s=>s.replace(/"(?:\\.|[^"\\])*"|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,' ');let fez=0,quem='';
  for(const n of it.linhas||[]){/* x depois de um ponto: o nome tem de existir no tipo que o compilador apontou */if(fonteDono){const re=new RegExp('([\\w)\\]]\\s*\\.\\s*)'+x+(met?'(?=\\s*\\()':'(?!\\w|\\s*\\()'),'g'),ant=L[n-1]||'';if((limpo(ant).match(re)||[]).length===1&&(ant.match(re)||[]).length===1){const v=F.unicoParecido(x,F.membros(fonteDono,met));if(v){L[n-1]=ant.replace(re,'$1'+v);quem=v;fez++;continue}}}
   const dono=ms.filter(s=>s.l0<=n&&s.l1>=n).sort((a,b)=>(a.l1-a.l0)-(b.l1-b.l0))[0];if(!dono)continue;let vis=new Set();if(met)for(const s of ms)vis.add(s.nome);else{let fora='',i=0;for(const s of ms.slice().sort((a,b)=>a.a-b.a))if(s.a>=i){fora+=txt.slice(i,s.a);i=s.b}for(const q of limpo(fora+txt.slice(i)+'\n'+txt.slice(dono.a,dono.b)).matchAll(/[\w>\]]\s+([a-z_]\w*)\s*(?=[=;,):])/g))vis.add(q[1])}vis.delete(x);
   const l=[[F.unicoParecido(x,vis)]];if(!l[0][0])continue;const re=new RegExp('(^|[^.\\w"])'+x+(met?'(?=\\s*\\()':'(?!\\w|\\s*\\()'),'g'),ant=L[n-1];if((limpo(ant).match(re)||[]).length!==1)continue;L[n-1]=ant.replace(re,'$1'+l[0][0]);quem=l[0][0];fez++}
  return fez?{novo:L.join(nl),motivo:'troquei '+x+' por '+quem+', o único nome parecido; confira'}:null}
 let fez=0,motivo='';for(const n of it.linhas||[]){const x=L[n-1];if(x==null||/\/\/|\/\*/.test(x))continue;
  if(/^'?;'? expected/.test(it.msg)&&x.trim()&&!/[;{},(]\s*$/.test(x)){L[n-1]=x.replace(/\s*$/,';');motivo='coloquei o ; que faltava na linha '+n;fez++}
  else if(/possible lossy conversion from long to int/.test(it.msg)&&(m=/^(\s*(?:return\s+|(?:final\s+)?(?:int\s+)?[\w.]+\s*=\s*))([^;]+);\s*$/.exec(x))&&m[2].split('(').length===m[2].split(')').length){L[n-1]=m[1]+'(int) ('+m[2]+');';motivo='converti para int o resultado na linha '+n;fez++}}
 return fez?{novo:L.join(nl),motivo}:null};
F.resumirLog=(r,n=8)=>(r.falhou?'A compilação falhou.':r.ok?'A compilação terminou sem erro.':'')+'\n'+(r.erros.length?r.erros:r.avisos).slice(0,n).map(e=>`- [${e.tipo}] ${e.arquivo?e.arquivo.split('/').slice(-1)[0]+(e.linhas.length?':'+e.linhas.slice(0,6).join(','):'')+' ':''}${e.msg}${e.codigo?'\n  código: '+e.codigo:''}${e.vezes>1?' ('+e.vezes+'×)':''}`).join('\n');

/* ---------- estado do jogo, gravado pelo mod em logs/equine_legacy (esquema 1) ---------- */
/** Tudo aqui é dado: números são conferidos, textos são cortados e nunca viram comando. */
F.estadoJogo=(txt,agora=Date.now())=>{let j;try{j=JSON.parse(txt.replace(/^\uFEFF/,''))}catch{return{aberto:false,por:'estado.json incompleto ou inválido'}}if(j?.esquema!==1)return{aberto:false,por:'formato desconhecido; atualize a Astra ou o mod'};const q=Date.parse(j.quando),idade=agora-q;if(!Number.isFinite(q)||idade>20000||idade<-5000)return{aberto:false,por:'sem dados recentes do jogo'};
 const n={};for(const[k,v]of Object.entries(j))if(typeof v==='number'&&Number.isFinite(v))n[k]=v;return{aberto:true,noMundo:j.no_mundo===true,pausado:j.pausado===true,shader:typeof j.shader==='boolean'?j.shader:typeof j.shader==='string'?j.shader.slice(0,80):null,n}};
F.eventosJogo=(txt,max=200)=>{const r=[];let ruins=0;for(const l of txt.split('\n')){if(!l.trim())continue;try{const j=JSON.parse(l);if(j.esquema!==1||typeof j.tipo!=='string'||!/^[a-z_]{1,40}$/.test(j.tipo)||!Number.isFinite(Date.parse(j.quando))){ruins++;continue}r.push({...Object.fromEntries(Object.entries(j).map(([k,v])=>[k,typeof v==='string'?v.slice(0,120):v])),t:Date.parse(j.quando)})}catch{ruins++}}return{itens:r.slice(-max),ruins}};
/** Aponta o que os números mostram. São sinais para investigar, não a causa provada. */
F.diagnosticarJogo=(e,ev=[])=>{if(!e.aberto)return[e.por];const n=e.n,r=[];if(n.memoria_jogo_mb>n.memoria_jogo_limite_mb*.9)r.push('a memória do jogo está acima de 90% do limite');if(n.ram_livre_mb<1000)r.push('o aparelho tem menos de 1 GB de RAM livre');if(e.noMundo&&!e.pausado){if(n.tps<18)r.push('o servidor interno está abaixo de 18 TPS');if(n.fps>0&&n.fps_1pct_ultimo_minuto<n.fps*.4)r.push('há quadros muito mais lentos que a média no último minuto')}
 const T={travadas_coleta:'coleta de memória',travadas_sistema:'sistema',travadas_imagem:'imagens',travadas_mundo:'mundo'},m=Object.keys(T).filter(k=>n[k]>0).sort((a,b)=>n[b]-n[a])[0];if(m)r.push('a maior parte das travadas foi atribuída a '+T[m]+' ('+n[m]+')');
 const tr=ev.filter(x=>x.tipo==='travada'),junto={};for(const x of tr)for(const y of ev)if(y.tipo!=='travada'&&Math.abs(y.t-x.t)<=3000)junto[y.tipo]=(junto[y.tipo]||0)+1;for(const[k,v]of Object.entries(junto))if(v>=3)r.push(v+' travadas aconteceram a até 3 s de "'+k+'"; pode ser coincidência');return r.length?r:['nenhum sinal de problema nos números atuais']};

/* ---------- conferência do projeto Forge ---------- */
/** fs: listar/ler. Confere o que dá para provar lendo arquivos; não substitui compilar. */
F.conferir=async fs=>{
 const l=(await fs.listar()).map(f=>f.path),S=new Set(l),P=[],p=(g,a,m)=>P.push({g,arquivo:a,msg:m}),J={};const R='src/main/resources/';
 for(const a of l.filter(x=>/\.(json|mcmeta)$/.test(x)&&x.startsWith('src/')))try{J[a]=JSON.parse((await fs.ler(a)).replace(/^\uFEFF/,''))}catch(e){p('erro',a,'JSON inválido: '+e.message)}
 const tm=R+'META-INF/mods.toml',ids=[];if(!S.has(tm))p('erro',tm,'arquivo obrigatório ausente');else{const t=await fs.ler(tm);for(const b of t.split(/^\[\[mods\]\]/m).slice(1)){const id=/^\s*modId\s*=\s*"([^"]*)"/m.exec(b)?.[1];if(!id)p('erro',tm,'há um [[mods]] sem modId');else{ids.push(id);if(!/^[a-z][a-z0-9_]{1,63}$/.test(id))p('erro',tm,'modId inválido: '+id)}}for(const k of['modLoader','loaderVersion','license'])if(!new RegExp('^\\s*'+k+'\\s*=','m').test(t))p('erro',tm,'falta '+k);for(const d of ['forge','minecraft'])if(!new RegExp('modId\\s*=\\s*"'+d+'"').test(t))p('aviso',tm,'não declara a dependência '+d)}
 const java=l.filter(x=>x.startsWith('src/main/java/')&&x.endsWith('.java')),fontes={};for(const a of java)fontes[a]=await fs.ler(a);
 for(const[a,t]of Object.entries(fontes)){const r=A.simbolosJava(t);if(!r.ok)p('erro',a,'chaves { } desbalanceadas');const pk=/^\s*package\s+([\w.]+)\s*;/m.exec(r.mascara)?.[1],es=a.slice(14).split('/').slice(0,-1).join('.');if((pk||'')!==es)p('erro',a,`o pacote declarado (${pk||'nenhum'}) não bate com a pasta (${es||'nenhum'})`)}
 const ano=Object.values(fontes).join('\n');for(const id of ids)if(!ano.includes('@Mod(')||!(ano.includes('@Mod("'+id+'")')||/@Mod\(\s*[A-Za-z_]/.test(ano)))p('erro',tm,'nenhuma classe @Mod para '+id);
 for(const[a,j]of Object.entries(J)){const ns=/^src\/main\/resources\/(assets|data)\/([^/]+)\/(.+)$/.exec(a);
  if(ns?.[1]==='assets'&&ids.includes(ns[2])){const n=ns[2],existe=(v,pasta,ext)=>{if(typeof v!=='string'||v.startsWith('#')||v.startsWith('builtin/'))return;const[q,c]=v.includes(':')?v.split(':'):['minecraft',v];if(q===n&&!S.has(R+'assets/'+n+'/'+pasta+'/'+c+ext))p('erro',a,`aponta para ${pasta}/${c}${ext}, que não existe`)};
   if(/^models\//.test(ns[3])){existe(j.parent,'models','.json');for(const v of Object.values(j.textures||{}))existe(v,'textures','.png')}
   if(/^blockstates\//.test(ns[3]))for(const v of Object.values(j.variants||{}).flat().concat((j.multipart||[]).flatMap(x=>x.apply)))existe(v?.model,'models','.json')}
  if(/\.mixins\.json$/.test(a)){const b=(j.package||'').replace(/\./g,'/');for(const c of[...(j.mixins||[]),...(j.client||[]),...(j.server||[])])if(!S.has('src/main/java/'+b+'/'+c.replace(/\./g,'/').split('$')[0]+'.java'))p('erro',a,'mixin sem classe: '+c);if(j.compatibilityLevel&&j.compatibilityLevel!=='JAVA_17')p('aviso',a,'compatibilityLevel é '+j.compatibilityLevel+', o esperado é JAVA_17')}}
 for(const id of ids){const G=Object.keys(J).filter(a=>a.startsWith(R+'assets/'+id+'/lang/')),en=G.find(a=>a.endsWith('en_us.json'));for(const a of G)if(en&&a!==en){const f=Object.keys(J[en]).filter(k=>!(k in J[a])),e=Object.keys(J[a]).filter(k=>!(k in J[en]));if(f.length)p('aviso',a,f.length+' textos sem tradução: '+f.slice(0,4).join(', '));if(e.length)p('aviso',en,e.length+' textos só existem em '+a.split('/').pop()+': '+e.slice(0,4).join(', '))}}
 return{arquivos:l.length,java:java.length,modIds:ids,problemas:P}};

/* ---------- desempenho e segurança: indícios, não provas ---------- */
const varrer=(fontes,regras)=>{const r=[];for(const[a,t]of Object.entries(fontes)){const{simbolos,mascara}=A.simbolosJava(t);
 /* regras sem método valem para o arquivo todo, inclusive campos e blocos estáticos */
 for(const g of regras.filter(g=>!g.metodo)){const vistos=new Set();for(const m of mascara.matchAll(new RegExp(g.re.source,'g'))){const s=simbolos.filter(s=>s.k==='metodo'&&s.a<=m.index&&s.b>m.index).pop(),n=s?.nome||'(fora de método)';if(vistos.has(n))continue;vistos.add(n);r.push({arquivo:a,metodo:n,linha:t.slice(0,m.index).split('\n').length,g:g.g,msg:g.msg})}}
 for(const s of simbolos.filter(s=>s.k==='metodo')){const corpo=mascara.slice(s.corpo,s.b);for(const g of regras.filter(g=>g.metodo)){if(!g.metodo.test(s.nome)&&!(g.cab&&g.cab.test(s.cab)))continue;for(const m of corpo.matchAll(new RegExp(g.re.source,'g'))){if(g.salvo?.test(corpo))continue;r.push({arquivo:a,metodo:s.nome,linha:s.l0+t.slice(s.a,s.corpo+m.index).split('\n').length-1,g:g.g,msg:g.msg});break}}}}return r};
const TICK=/tick|render|aiStep|setupAnim/i,EVT=/\b(TickEvent|LivingTickEvent|RenderLevelStageEvent|RenderGuiOverlayEvent|RenderLivingEvent)\b/;
F.desempenho=fontes=>varrer(fontes,[
 {metodo:TICK,cab:EVT,re:/\.getEntities(OfClass)?\s*\(/,salvo:/tickCount\s*%|getGameTime\(\)\s*%|%\s*\d+/,g:2,msg:'busca de entidades em área dentro de código que roda a cada tick ou quadro, sem intervalo'},
 {metodo:TICK,cab:EVT,re:/\.(stream|parallelStream)\s*\(\)/,g:1,msg:'stream dentro de código que roda a cada tick ou quadro'},
 {metodo:/render|setupAnim/i,cab:/Render\w*Event/,re:/new\s+(ResourceLocation|DynamicTexture|NativeImage)\s*\(/,g:2,msg:'cria ResourceLocation ou textura a cada quadro; guarde em uma constante ou cache'},
 {metodo:TICK,cab:EVT,re:/\b(Files|FileInputStream|FileOutputStream|ImageIO)\b/,g:3,msg:'acesso a disco dentro de tick ou renderização'},
 {re:/Thread\.sleep\s*\(/,g:2,msg:'Thread.sleep pode travar o jogo'},
 {metodo:TICK,cab:EVT,re:/BlockPos\.betweenClosed\w*\s*\(/,salvo:/%\s*\d+/,g:2,msg:'varredura de blocos a cada tick, sem intervalo'}]);
F.seguranca=fontes=>varrer(fontes,[
 {re:/Runtime\.getRuntime\(\)\s*\.exec|new\s+ProcessBuilder/,g:3,msg:'inicia outro programa'},
 {re:/new\s+(URL|Socket|ServerSocket|URLClassLoader|DatagramSocket)\s*\(|HttpClient\s*\.\s*new|openConnection\s*\(/,g:3,msg:'acessa a rede ou carrega código de fora'},
 {re:/\bdefineClass\s*\(|Unsafe\b|System\.load(Library)?\s*\(/,g:3,msg:'carrega código em tempo de execução'},
 {re:/ObjectInputStream/,g:3,msg:'desserialização insegura'},
 {re:/Files\.(delete|deleteIfExists|walkFileTree)|\.deleteOnExit\(|FileUtils\.delete/,g:2,msg:'apaga arquivos'},
 {re:/setAccessible\s*\(\s*true/,g:1,msg:'reflexão em membros privados'},
 {re:/System\.(exit|getenv)\s*\(/,g:2,msg:'encerra o jogo ou lê variáveis do sistema'}]);

/* ---------- arquivos prontos ---------- */
const PascalDe=s=>s.split(/[_\s-]+/).filter(Boolean).map(x=>x[0].toUpperCase()+x.slice(1)).join(''),js=o=>JSON.stringify(o,null,2)+'\n';
const confId=s=>{if(!/^[a-z][a-z0-9_]{1,63}$/.test(s))throw Error('identificador inválido: use letras minúsculas, números e _');return s};
/** Projeto Forge 1.20.1 mínimo. Não inclui o Gradle wrapper, que deve ser copiado de uma fonte confiável. */
F.novoProjeto=({id,nome,grupo,autor='',licenca='All rights reserved',forge='1.20.1-47.4.29'})=>{confId(id);if(!/^[a-z][\w]*(\.[a-z][\w]*)+$/.test(grupo))throw Error('grupo inválido, por exemplo com.exemplo.meumod');const C=PascalDe(id),pk=grupo.replace(/\./g,'/'),q=s=>String(s).replace(/["\\\r\n]/g,' ');
 return{'settings.gradle':`pluginManagement {\n    repositories {\n        gradlePluginPortal()\n        maven { url = 'https://maven.minecraftforge.net/' }\n    }\n}\nrootProject.name = '${id}'\n`,
 'gradle.properties':'org.gradle.jvmargs=-Xmx2G\norg.gradle.daemon=false\n',
 'build.gradle':`plugins {\n    id 'java'\n    id 'net.minecraftforge.gradle' version '[6.0.16,6.2)'\n}\n\nversion = '0.1.0'\ngroup = '${grupo}'\nbase { archivesName = '${id}-1.20.1' }\njava.toolchain.languageVersion = JavaLanguageVersion.of(17)\n\nminecraft {\n    mappings channel: 'official', version: '1.20.1'\n    runs {\n        configureEach {\n            workingDirectory project.file('run')\n            mods { ${id} { source sourceSets.main } }\n        }\n        client {}\n        server { args '--nogui' }\n    }\n}\n\ndependencies {\n    minecraft 'net.minecraftforge:forge:${forge}'\n    testImplementation 'org.junit.jupiter:junit-jupiter:5.10.2'\n    testRuntimeOnly 'org.junit.platform:junit-platform-launcher'\n}\n\ntest { useJUnitPlatform() }\ntasks.withType(JavaCompile).configureEach { options.encoding = 'UTF-8' }\njar.finalizedBy 'reobfJar'\n`,
 'src/main/resources/META-INF/mods.toml':`modLoader="javafml"\nloaderVersion="[47,)"\nlicense="${q(licenca)}"\n\n[[mods]]\nmodId="${id}"\nversion="0.1.0"\ndisplayName="${q(nome)}"\n${autor?`authors="${q(autor)}"\n`:''}description="${q(nome)}"\n\n[[dependencies.${id}]]\n    modId="forge"\n    mandatory=true\n    versionRange="[47,)"\n    ordering="NONE"\n    side="BOTH"\n[[dependencies.${id}]]\n    modId="minecraft"\n    mandatory=true\n    versionRange="[1.20.1,1.21)"\n    ordering="NONE"\n    side="BOTH"\n`,
 'src/main/resources/pack.mcmeta':js({pack:{description:nome,pack_format:15}}),
 [`src/main/resources/assets/${id}/lang/en_us.json`]:js({}),[`src/main/resources/assets/${id}/lang/pt_br.json`]:js({}),
 [`src/main/java/${pk}/${C}.java`]:`package ${grupo};\n\nimport net.minecraftforge.eventbus.api.IEventBus;\nimport net.minecraftforge.fml.common.Mod;\nimport net.minecraftforge.fml.javafmlmod.FMLJavaModLoadingContext;\n\n@Mod(${C}.MODID)\npublic final class ${C} {\n    public static final String MODID = "${id}";\n\n    public ${C}() {\n        IEventBus bus = FMLJavaModLoadingContext.get().getModEventBus();\n        ModItems.ITEMS.register(bus);\n    }\n}\n`,
 [`src/main/java/${pk}/ModItems.java`]:`package ${grupo};\n\nimport net.minecraft.world.item.Item;\nimport net.minecraftforge.registries.DeferredRegister;\nimport net.minecraftforge.registries.ForgeRegistries;\nimport net.minecraftforge.registries.RegistryObject;\n\npublic final class ModItems {\n    public static final DeferredRegister<Item> ITEMS = DeferredRegister.create(ForgeRegistries.ITEMS, ${C}.MODID);\n\n    private ModItems() {}\n}\n`}};
/** Item simples: registro, modelo e nomes. Devolve os arquivos que mudam; a textura precisa existir ou ser criada depois. */
F.novoItem=async(fs,{id,item,en,pt})=>{confId(id);confId(item);const R='src/main/resources/assets/'+id+'/',l=(await fs.listar()).map(f=>f.path),reg=l.find(p=>/\/ModItems\.java$/.test(p));if(!reg)throw Error('não achei ModItems.java neste projeto');let t=await fs.ler(reg);const K=item.toUpperCase();if(new RegExp('\\b'+K+'\\b').test(t))throw Error('o item '+item+' já existe');const a=/\n( *)private ModItems\(\)/.exec(t);if(!a)throw Error('ModItems.java tem um formato que não reconheço');
 const o={[reg]:t.slice(0,a.index)+`\n    public static final RegistryObject<Item> ${K} = ITEMS.register("${item}", () -> new Item(new Item.Properties()));`+t.slice(a.index),[R+'models/item/'+item+'.json']:js({parent:'item/generated',textures:{layer0:id+':item/'+item}})};
 for(const[f,v]of[['en_us',en||PascalDe(item).replace(/([a-z])([A-Z])/g,'$1 $2')],['pt_br',pt||en||item]]){const c=R+'lang/'+f+'.json',j=l.includes(c)?JSON.parse(await fs.ler(c)):{};j['item.'+id+'.'+item]=v;o[c]=js(j)}
 return{arquivos:o,falta:['textura '+R+'textures/item/'+item+'.png (16×16)']}};
})();
