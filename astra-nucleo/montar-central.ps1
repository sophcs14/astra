param([switch]$LiberarAstral)
# Monta astra-nucleo\central\index.html a partir do Eclipse 0.11.0 (as 6 abas antigas), sem mexer no original.
# Tira os poneis (arte da tela inicial e a imagem do "Chamar Eclipse") e poe a Astra animada no lugar.
# Transmissao de tela e conexao com o Astral ficam SUSPENSAS: botoes bloqueados aqui e, por baixo, o servidor
# nega captura de tela, camera e microfone (Permissions-Policy) e qualquer conexao fora deste aparelho (CSP).
$ErrorActionPreference='Stop'
$u=New-Object Text.UTF8Encoding($false)
$EL=Split-Path $PSScriptRoot -Parent
$fonte=Join-Path $EL 'build\Eclipse-0.11.0-Mac\Eclipse 0.11.0.app\Contents\Resources\index.html'
if(-not(Test-Path -LiteralPath $fonte)){ throw "nao encontrei $fonte" }
$t=[IO.File]::ReadAllText($fonte,$u)
function Edit-Um([string]$t,[string]$padrao,[string]$novo,[string]$nome){ $m=[regex]::Matches($t,$padrao); if($m.Count -ne 1){ throw "$nome : esperava 1, achei $($m.Count)" }; $t.Substring(0,$m[0].Index)+$novo+$t.Substring($m[0].Index+$m[0].Length) }

# 1) arte com ponei da tela inicial -> Astra animada (a mesma orbe roxa do app)
$t=Edit-Um $t 'url\(data:image/png;base64,[A-Za-z0-9+/=]+\) 45% 43% / 154% auto no-repeat' 'none' 'arte inicial'
# 2) ponei do "Chamar Eclipse" -> desenho de eclipse
$eclipse='data:image/svg+xml,'+[Uri]::EscapeDataString('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><radialGradient id="g" cx="50%" cy="50%" r="50%"><stop offset="60%" stop-color="#b98cff"/><stop offset="100%" stop-color="#b98cff" stop-opacity="0"/></radialGradient></defs><circle cx="50" cy="50" r="48" fill="url(#g)"/><circle cx="50" cy="50" r="30" fill="#efe6ff"/><circle cx="60" cy="44" r="28" fill="#120c22"/></svg>')
$t=Edit-Um $t 'data:image/webp;base64,[A-Za-z0-9+/=]+' $eclipse 'imagem do Eclipse'
if([regex]::IsMatch($t,'data:image/(png|webp|jpe?g);base64,[A-Za-z0-9+/]{2000}')){ throw 'ainda ha imagem grande embutida' }

# 3) Eclipse Link: nao procura nem conecta sozinho ao abrir (antes varria a rede local atras do Astral)
$auto=" if(last&&store.auto){`$('elkRadar').classList.remove('on');`$('elkRadarText').textContent='';await connect(last.id,false)}`n else{await scan(false);if(!active&&found.size)status('Escolha um dispositivo para conectar.','PRONTO','off')}"
$t=Edit-Um $t ([regex]::Escape($auto).Replace('\n','\r?\n')) " `$('elkRadar').classList.remove('on');`$('elkRadarText').textContent='';status('Eclipse Link suspenso na Astra 1.0 até a validação de segurança e a sua autorização. Nada é procurado na rede.','SUSPENSO','warn');void last;" 'busca automatica'
$css=@'
<style>
.art{display:grid;place-items:center;min-height:240px}
.art::before{content:"";width:min(46%,260px);aspect-ratio:1;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff 0 6%,#c9a8ff 14%,#7b4dff 48%,#2a1660 80%);box-shadow:0 0 60px #8b5cff99,0 0 0 18px #a77bff10,0 0 0 36px #a77bff08;animation:astraOrbe 4s ease-in-out infinite}
@keyframes astraOrbe{50%{transform:scale(1.05);box-shadow:0 0 90px #a77bffcc,0 0 0 22px #a77bff14,0 0 0 44px #a77bff0a}}
@media (prefers-reduced-motion:reduce){.art::before{animation:none}}
#eclipsePartner img{background:none}
.suspenso{opacity:.45;cursor:not-allowed!important}
#avisoSuspenso{position:sticky;top:0;z-index:50;margin:0 0 12px;padding:9px 14px;border-radius:12px;background:#2a1d10;border:1px solid #6b4a1e;color:#ffd79a;font-size:13px}
</style>
'@
$js=@'
<script>
/* Astra 1.0: suspensos ate a validacao e a autorizacao (Astral, transmissao de tela, conexao com aparelhos). */
(()=>{const SUSP=__SUSP__;
 const marcar=()=>{for(const b of document.querySelectorAll('button')){const t=b.textContent.trim();if(SUSP.includes(t)&&!b.classList.contains('suspenso')){b.classList.add('suspenso');b.setAttribute('aria-disabled','true');b.title='Suspenso até a validação e a sua autorização'}}};
 document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('button.suspenso');if(b){e.preventDefault();e.stopImmediatePropagation();alert('“'+b.textContent.trim()+'” está suspenso até a validação de segurança e a sua autorização.')}},true);
 const aviso=document.createElement('div');aviso.id='avisoSuspenso';aviso.setAttribute('role','note');aviso.textContent=__AVISO__;
 const m=document.querySelector('main');if(m)m.prepend(aviso);marcar();new MutationObserver(marcar).observe(document.body,{childList:true,subtree:true});
 /* o modelo "astra" so existia no Mac: neste aparelho, usa um modelo instalado (geral primeiro) */
 setTimeout(async()=>{const s=document.getElementById('brainModel');if(!s)return;try{const r=await fetch('http://127.0.0.1:11434/api/tags').then(x=>x.json()),n=(r.models||[]).map(x=>x.name);if(!n.length||n.includes(s.value))return;const esc=n.find(x=>/gemma|llama|qwen2\.5:|mistral/.test(x))||n[0];if(![...s.options].some(o=>o.value===esc))s.add(new Option(esc,esc));s.value=esc;s.dispatchEvent(new Event('change',{bubbles:true}))}catch{}},2500)})();
</script>
'@
if($LiberarAstral){ $susp="['Compartilhar tela ou jogo','Enviar PNG ao Ally','🎙 Falar']"; $av="'Astral liberado só na rede local (porta 8765): cada aparelho precisa ser aprovado no Ally, a tela só é enviada depois de Permitir e para em Parar tela, PARAR TUDO ou Ctrl+Alt+P. Microfone e captura desta tela seguem desligados.'" }
else{ $susp="['Compartilhar tela ou jogo','Conectar métricas','Ver a tela do Ally','Conectar Ally','Busca completa na rede','Procurar de novo','Enviar PNG ao Ally','Relatório do Ally','Abrir monitor','Analisar a imagem do jogo','🎙 Falar']"; $av="'Astra 1.0: transmissão de tela, microfone e conexão com o Astral/aparelhos estão suspensos até a validação e a sua autorização. O resto funciona neste aparelho.'" }
$js=$js.Replace('__SUSP__',$susp).Replace('__AVISO__',$av)
$marca=Join-Path $PSScriptRoot 'central\astral-liberado.txt'
$t=Edit-Um $t '</main>' ('</main>'+$css) 'fim do main'
$i=$t.LastIndexOf('</html>'); if($i -lt 0){ throw 'sem </html>' }; $t=$t.Substring(0,$i)+$js+$t.Substring($i)
$t=[regex]::Replace($t,'<title>Eclipse\s*•\s*Astra</title>','<title>Central • Astra</title>')
$d=Join-Path $PSScriptRoot 'central'; New-Item -ItemType Directory -Force $d | Out-Null
[IO.File]::WriteAllText((Join-Path $d 'index.html'),$t,$u)
if($LiberarAstral){ [IO.File]::WriteAllText($marca,"liberado em $(Get-Date -f s): Astral so na rede local, porta 8765, com pareamento",$u); 'Astral LIBERADO na rede local (porta 8765).' }elseif(Test-Path -LiteralPath $marca){ Remove-Item -LiteralPath $marca; 'Astral SUSPENSO de novo.' }
"Central montada: $([math]::Round($t.Length/1KB)) KB (original $([math]::Round((Get-Item -LiteralPath $fonte).Length/1KB)) KB)"
