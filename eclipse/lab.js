/* Eclipse: diagnóstico, sugestões e testes antes/depois.
   Só usa medições recebidas. Toda sugestão mostra a evidência e pode ser testada. */
(()=>{
const med=a=>{a=a.filter(v=>v!=null).sort((x,y)=>x-y);return a.length?a[a.length>>1]:null};
const avg=a=>{a=a.filter(v=>v!=null);return a.length?a.reduce((x,y)=>x+y,0)/a.length:null};
const sd=a=>{a=a.filter(v=>v!=null);if(a.length<2)return 0;const m=avg(a);return Math.sqrt(a.reduce((s,v)=>s+(v-m)**2,0)/(a.length-1))};
const n=v=>v==null?'–':Math.abs(v)>=100?Math.round(v).toLocaleString('pt-BR'):v.toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1});
const GET={fps:s=>s.meter?.fps,p50:s=>s.meter?.frame_p50,p99:s=>s.meter?.frame_p99,over:s=>s.meter?.frame_50==null?null:s.meter.frame_50/Math.max(1,s.meter.secs)*60,tps:s=>s.meter?.tps,mspt:s=>s.meter?.mspt,gpu:s=>s.gpu,cpu:s=>s.cpu,ram:s=>s.ram,vram:s=>s.vram,temp:s=>s.temp,heap:s=>s.meter?.heap_max_mb?s.meter.heap_mb/s.meter.heap_max_mb*100:null,ents:s=>s.meter?.ents,self:s=>s.self?.cpu};
const on=s=>s.meter?.shader&&!['desligado','sem Oculus','desconhecido'].includes(s.meter.shader);
const playing=s=>s.game&&s.meter&&s.meter.fps!=null&&!s.meter.paused;

/* ---------- diagnóstico: função pura sobre amostras medidas ---------- */
function diagnose(all){
 const v=all.filter(playing);if(!all.some(s=>s.game))return{state:'sem_jogo',title:'O Minecraft não está aberto no Ally.',recs:[]};
 if(v.length<5)return{state:'sem_dados',title:all.some(s=>s.game&&s.meter)?'Jogue mais alguns segundos, com o mundo aberto, para haver dados suficientes.':'Falta o medidor. No Ally: Astral > “Medidor FPS/TPS do Minecraft”.',recs:[]};
 const m={};for(const k in GET)m[k]=med(v.map(GET[k]));const l=v.at(-1),c=l.meter,recs=[],find=[],total=l.vram_total,vp=m.vram&&total?m.vram/total*100:null;
 const add=(title,why,how)=>recs.push({title,why,how});
 const capped=c.cap&&c.cap<260&&m.fps>=c.cap*.94,server=m.tps!=null&&(m.tps<18||m.mspt>45),spiky=m.p50&&m.p99/m.p50>=3&&m.p99>=33;
 const blame=k=>{const t={};for(const s of v){const b=s.meter[k];if(b)t[b]=(t[b]||0)+1}const e=Object.entries(t).sort((a,b)=>b[1]-a[1])[0];return e&&{who:e[0],times:e[1]}};
 if(server){find.push('O mundo está atrasado: '+n(m.tps)+' TPS e '+n(m.mspt)+' ms por tick (o limite é 50).');const b=blame('tick_by');
  add(b?'Investigue '+b.who.split(' | ')[0]:'Reduza a distância de simulação',b?'Estava em execução nos ticks lentos em '+b.times+' leituras ('+b.who+').':'O jogo calcula '+c.sd+' chunks ao redor e há '+c.ents+' entidades perto ('+(c.top||'–')+').',b?'Teste uma cópia do perfil sem esse mod, ou reduza o que ele controla (criaturas, geração).':'Opções > Vídeo > Distância de simulação: '+Math.max(5,(c.sd||8)-3)+'.')}
 if(capped)find.push('O FPS está no teto configurado ('+c.cap+'). Há folga.');
 else if(m.gpu>=90){find.push('A placa de vídeo é o limite: '+n(m.gpu)+'% de uso com '+n(m.fps)+' FPS.');
  if(on(l))add('Alivie o shader','“'+c.shader+'” está ligado e a GPU passa de 90%.','No shader: reduza primeiro a distância e a resolução das sombras. Se não bastar, compare com o shader desligado.');
  if(c.w*c.h>1920*1080*.9)add('Reduza a resolução da janela','O jogo desenha '+c.w+'×'+c.h+'.','Use 1600×900 ou 1280×720 e compare a nitidez.');}
 else if(!server)find.push('A placa de vídeo tem folga ('+n(m.gpu)+'%) e o FPS ('+n(m.fps)+') está abaixo do teto. O mais provável é o processador: o Minecraft desenha quase tudo em um único núcleo.');
 if(!capped&&c.rd>10)add('Reduza a distância de renderização','Está em '+c.rd+' chunks, com '+n(m.fps)+' FPS e GPU em '+n(m.gpu)+'%.','Opções > Vídeo: teste '+Math.max(8,c.rd-4)+'.');
 if(m.ents>250)add('Diminua as entidades por perto','Há cerca de '+Math.round(m.ents)+' ao redor: '+(c.top||'–')+'.','Separe os animais em áreas mais distantes ou reduza a quantidade.');
 if(spiky){const b=blame('stall_by');find.push('Há engasgos: a maioria dos quadros leva '+n(m.p50)+' ms, mas 1 em cada 100 leva '+n(m.p99)+' ms ou mais.');if(b)add('Investigue '+b.who.split(' | ')[0],'Estava em execução quando a imagem parou, em '+b.times+' leituras ('+b.who+').','Isso é um indício, não uma prova. Repita o teste em uma cópia do perfil sem ele.')}
 if(m.heap>=85)add('A memória do jogo está quase cheia','O Minecraft usa '+n(m.heap)+'% dos '+c.heap_max_mb+' MB reservados.',m.ram>=88?'A RAM do Ally também está em '+n(m.ram)+'%: não aumente o limite. Feche outros programas ou reduza pacotes de recursos.':'No Modrinth, aumente a memória do perfil em 1 GB e compare.');
 if(m.ram>=90)add('Libere RAM no Ally','A RAM está em '+n(m.ram)+'%. Perto do fim, o Windows usa o disco e o jogo engasga.','Feche o navegador e outros programas antes de jogar.');
 if(vp>=90)add('Alivie a memória de vídeo','O Ally usa '+n(m.vram)+' de '+n(total)+' MB de VRAM.','Use texturas menores ou reduza a resolução das sombras do shader.');
 if(m.temp>=90)add('Cuide da temperatura','A zona mais quente está em '+n(m.temp)+' °C e pode reduzir a velocidade.','Desobstrua as saídas de ar ou use um modo de energia menor, e compare.');
 if(!recs.length)find.push('Nenhum problema claro nas medições deste período.');
 return{state:'ok',title:find[0],find,recs:recs.slice(0,5),m,ctx:ctxOf(l),samples:v.length};
}
const ctxOf=s=>{const c=s.meter||{};return{shader:c.shader,rd:c.rd,sd:c.sd,cap:c.cap,vsync:c.vsync,res:c.w?c.w+'×'+c.h:null,dim:c.dim,mods:c.mods,tela:!!s.self?.screen,tomada:s.charging}};
const CTX={shader:'Shader',rd:'Distância de renderização',sd:'Distância de simulação',cap:'Teto de FPS',vsync:'VSync',res:'Resolução',dim:'Dimensão',mods:'Mods carregados',tela:'Tela transmitida',tomada:'Na tomada'};
const show=v=>v===true?'sim':v===false?'não':v==null?'–':String(v);

/* ---------- teste medido ---------- */
let run=null,tests=[];const H=window.eclipseHistory;
const WARM=6000,SECS=60;
function finish(err){const r=run;run=null;clearInterval(r.timer);$('labStart').textContent='Medir agora';$('labBar').style.width='0';
 const drop=m=>{$('labStatus').textContent='Teste descartado: '+m;r.fail?.(m)};if(err)return drop(err);
 const v=r.list.filter(playing);if(v.length<10)return drop('só '+v.length+' medições válidas. Deixe o mundo aberto e sem pausar.');
 const ctx=ctxOf(v[0]),mid=v.find(s=>['shader','rd','res','dim'].some(k=>ctxOf(s)[k]!==ctx[k]));if(mid)return drop('as configurações ou o lugar mudaram durante a medição.');
 const st={};for(const k in GET){const a=v.map(GET[k]).filter(x=>x!=null);if(a.length)st[k]={m:avg(a),s:sd(a),n:a.length}}
 st.worst={m:Math.max(...v.map(s=>s.meter.frame_max||0)),n:v.length,s:0};
 const t={id:Date.now(),label:r.label,ctx,st,ents:st.ents?.m,vram_total:v[0].vram_total};tests.push(t);H.store('tests',t).catch(()=>{$('labStatus').textContent+=' Não foi possível salvar neste Mac.'});
 $('labStatus').textContent='✓ “'+t.label+'”: '+n(st.fps.m)+' FPS em média, '+v.length+' medições.';const B=$('labB').value;list();$('labA').value=tests.length>1?(B||tests.at(-2).id):t.id;$('labB').value=t.id;compare();r.done?.(t)}
function start(label,done,fail){if(run){$('labStatus').textContent='Já há um teste em andamento.';return false}const s=window.eclipseLink?.active;if(!s?.ready){$('labStatus').textContent='Conecte o Ally em Dispositivos.';return false}
 const last=bridgeSamples.at(-1);if(!last||!playing(last)){$('labStatus').textContent=last?.game&&!last.meter?'Falta o medidor. No Ally: Astral > “Medidor FPS/TPS do Minecraft”.':'Abra um mundo no Minecraft do Ally e não deixe o jogo pausado.';return false}
 run={label:label||'Teste '+(tests.length+1),list:[],t0:Date.now(),done,fail};$('labStart').textContent='Cancelar';
 run.timer=setInterval(()=>{if(!window.eclipseLink.active?.ready)return finish('a conexão caiu.');const e=Date.now()-run.t0-WARM;$('labBar').style.width=Math.max(0,Math.min(100,e/SECS/10))+'%';$('labStatus').textContent=e<0?'Prepare-se…':'Medindo “'+run.label+'”: faltam '+Math.ceil(SECS-e/1000)+' s. Jogue do mesmo jeito nos dois testes.';if(e>=SECS*1000)finish()},500);return true}
H.onSample(s=>{if(run&&Date.now()-run.t0>WARM)run.list.push(s)});

/* ---------- comparação ---------- */
const ROWS=[['fps','FPS médio',1,''],['p50','Frametime típico',-1,' ms'],['p99','Frametime 1% pior',-1,' ms'],['worst','Pior quadro',-1,' ms'],['over','Engasgos por minuto (> 50 ms)',-1,''],['tps','TPS',1,''],['mspt','Tempo por tick',-1,' ms'],['gpu','GPU',0,'%'],['cpu','CPU',0,'%'],['vram','VRAM',0,' MB'],['ram','RAM',0,'%'],['temp','Temperatura',0,' °C'],['self','CPU usada pelo Astral',0,'%']];
function verdict(a,b,dir){ // diferença só conta se passar da oscilação medida nos dois testes
 if(!a||!b)return null;const d=b.m-a.m,pct=a.m?d/Math.abs(a.m)*100:0,noise=2*Math.sqrt(a.s**2/a.n+b.s**2/b.n),real=Math.abs(d)>noise&&Math.abs(pct)>=3;return{d,pct,real,kind:!real?'same':!dir?'info':d*dir>0?'up':'down'}}
function compareTests(A,B){const rows=ROWS.map(([k,label,dir,u])=>({k,label,u,a:A.st[k]?.m,b:B.st[k]?.m,v:k==='worst'?null:verdict(A.st[k],B.st[k],dir)})).filter(r=>r.a!=null||r.b!=null);
 const diff=Object.keys(CTX).filter(k=>show(A.ctx[k])!==show(B.ctx[k]));const warn=[];if(diff.length>1)warn.push('Mudou mais de uma coisa entre os testes. Não dá para saber qual delas causou a diferença.');if(!diff.length)warn.push('As configurações lidas são iguais nos dois testes.');
 if(A.ents&&B.ents&&Math.abs(A.ents-B.ents)/Math.max(A.ents,B.ents)>.25)warn.push('A quantidade de entidades por perto mudou bastante ('+Math.round(A.ents)+' e '+Math.round(B.ents)+').');
 const f=rows.find(r=>r.k==='fps')?.v,p=rows.find(r=>r.k==='p99')?.v;let t=!f?'Sem FPS nos dois testes.':!f.real&&!p?.real?'Sem diferença clara: o resultado está dentro da oscilação normal.':f.kind==='up'&&p?.kind!=='down'?'Valeu a pena: '+n(f.pct)+'% mais FPS.':f.kind==='down'&&p?.kind!=='up'?'Piorou: '+n(-f.pct)+'% menos FPS.':f.kind==='up'?'O FPS subiu '+n(f.pct)+'%, mas os engasgos pioraram.':f.kind==='down'?'O FPS caiu '+n(-f.pct)+'%, mas os engasgos melhoraram.':p.kind==='up'?'FPS parecido, com menos engasgos.':'FPS parecido, com mais engasgos.';
 return{title:t,rows,diff,warn}}
function cell(t,cls){const c=document.createElement('td');c.textContent=t;if(cls)c.className=cls;return c}
function compare(){const A=tests.find(t=>t.id==$('labA').value),B=tests.find(t=>t.id==$('labB').value),box=$('labResult');box.replaceChildren();if(!A||!B||A===B)return;
 const r=compareTests(A,B),h=document.createElement('h3');h.textContent=r.title;box.append(h);const tb=document.createElement('table');tb.className='lab-t';const hd=document.createElement('tr');for(const x of['','Antes: '+A.label,'Depois: '+B.label,'Diferença']){const c=document.createElement('th');c.textContent=x;hd.append(c)}tb.append(hd);
 for(const x of r.rows){const tr=document.createElement('tr');tr.append(cell(x.label),cell(n(x.a)+x.u),cell(n(x.b)+x.u),cell(!x.v?'':!x.v.real?'igual':(x.v.d>0?'+':'')+n(x.v.pct)+'%',x.v&&x.v.real?'lab-'+x.v.kind:''));tb.append(tr)}
 for(const k of r.diff){const tr=document.createElement('tr');tr.className='lab-c';tr.append(cell(CTX[k]),cell(show(A.ctx[k])),cell(show(B.ctx[k])),cell('mudou'));tb.append(tr)}
 const w=document.createElement('div');w.className='lab-w';w.append(tb);box.append(w);for(const x of r.warn){const p=document.createElement('p');p.className='live-note';p.textContent=x;box.append(p)}}
function list(){for(const id of['labA','labB']){const s=$(id),k=s.value;s.replaceChildren(...tests.slice().reverse().map(t=>new Option(t.label+' · '+new Date(t.id).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}),t.id)));if(k)s.value=k}$('labPick').hidden=tests.length<2}
$('labA').onchange=$('labB').onchange=compare;/** Repetições seguidas: mostram se o resultado se sustenta. */
function series(label,k){const got=[],next=()=>start(k>1?label+' ('+(got.length+1)+' de '+k+')':label,t=>{got.push(t);if(got.length<k)setTimeout(next,1500);else if(k>1){const f=got.map(x=>x.st.fps.m),m=avg(f),d=sd(f);$('labStatus').textContent='✓ '+k+' medições de “'+label+'”: '+n(m)+' FPS em média, variando '+n(d)+' entre elas'+(m&&d/m>.08?'. Oscilação alta: mantenha a mesma cena e repita':'')+'.'}});next()}
$('labStart').onclick=()=>run?finish('cancelado.'):series($('labLabel').value.trim()||'Teste '+(tests.length+1),+$('labTimes').value);
$('labDelete').onclick=async()=>{const id=+$('labB').value;if(!id||!confirmInline('lab'+id,'Clique de novo em Excluir para apagar o teste da direita.',$('labStatus')))return;await H.remove('tests',id);tests=tests.filter(t=>t.id!==id);list();if(tests.length>1){$('labA').value=tests.at(-2).id;$('labB').value=tests.at(-1).id}compare()};
H.load('tests').then(t=>{tests=t.sort((a,b)=>a.id-b.id);list();if(tests.length>1){$('labA').value=tests.at(-2).id;$('labB').value=tests.at(-1).id;compare()}}).catch(()=>{});

/* ---------- painel de diagnóstico ---------- */
function recent(ms=300000){const t=Date.now()-ms;return bridgeSamples.filter(s=>s.source==='eclipse-link'&&Date.parse(s.time)>t)}
function renderDiag(){const d=diagnose(recent()),box=$('diagOut');box.replaceChildren();const h=document.createElement('h3');h.textContent=d.title;box.append(h);
 for(const f of(d.find||[]).slice(1)){const p=document.createElement('p');p.textContent=f;box.append(p)}
 for(const r of d.recs){const a=document.createElement('div');a.className='diag-r';const b=document.createElement('b'),w=document.createElement('p'),o=document.createElement('p'),t=document.createElement('button');b.textContent=r.title;w.textContent=r.why;o.textContent='Como testar: '+r.how;t.textContent='Medir antes de mudar';t.onclick=()=>{buttons[2].click();$('labLabel').value='Antes: '+r.title;start('Antes: '+r.title,()=>{$('labLabel').value='Depois: '+r.title;$('labStatus').textContent+=' Agora faça a mudança no Ally e meça de novo.'})};a.append(b,w,o,t);box.append(a)}
 if(d.samples){const p=document.createElement('p');p.className='live-note';p.textContent='Baseado em '+d.samples+' medições dos últimos 5 minutos'+(d.ctx.shader?', com shader '+(d.ctx.shader==='desligado'?'desligado':'“'+d.ctx.shader+'”'):'')+'.';box.append(p)}return d}
$('diagRun').onclick=renderDiag;
window.eclipseLab={diagnose,compareTests,start,recent,ctxOf,playing,get tests(){return tests},get running(){return!!run}};
})();
