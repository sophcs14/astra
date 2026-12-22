$ErrorActionPreference='Stop'
$src="C:\Users\rgsar\Downloads\Eclipse-0.7.1-Mac-build\Eclipse 0.7.1.app"
$out="C:\Users\rgsar\Downloads\EclipseLink-src\build\Eclipse-0.11.0-Mac"
$app="$out\Eclipse 0.11.0.app"
if(Test-Path $out){Remove-Item $out -Recurse -Force}
New-Item -ItemType Directory -Force $out | Out-Null
Copy-Item $src $app -Recurse
$u=New-Object Text.UTF8Encoding($false)
function R1([string]$t,[string]$o,[string]$n){$c=([regex]::Matches($t,[regex]::Escape($o))).Count;if($c -ne 1){throw "esperava 1, achei $c : $o"};$t.Replace($o,$n)}
$f="$app\Contents\Resources\index.html";$t=[IO.File]::ReadAllText($f,$u)
$a=$t.IndexOf('<article><h2>ROG Ally</h2>');$b=$t.IndexOf('</article>',$a)+10
$old=$t.Substring($a,$b-$a); $inner=$old.Substring(26,$old.Length-26-10)
$html=[IO.File]::ReadAllText("C:\Users\rgsar\Downloads\EclipseLink-src\eclipse\link.html",$u)
$t=$t.Substring(0,$a)+$html+'<article><details><summary>Modo manual (legado · Astral 0.2 / Eclipse-Link.py)</summary>'+$inner+'</details></article>'+$t.Substring($b)
$t=R1 $t 'Eclipse Link Windows, pareamento seguro, sincronização e Eclipse Mobile. Nenhum aparelho é conectado automaticamente.' 'Ainda não implementado: FPS/TPS reais (exigem integração com o jogo), envio de arquivos do Ally para o Mac, distribuição de processamento e Eclipse Mobile. Só dispositivos que você pareou se reconectam sozinhos.'
$t=R1 $t 'Central de dispositivos • 0.7.1' 'Central de dispositivos • 0.11.0'
$t=R1 $t "version:'0.7.1'" "version:'0.11.0'"
$t=R1 $t 'eclipse-diagnostico-0.7.1.json' 'eclipse-diagnostico-0.11.0.json'
$e="C:\Users\rgsar\Downloads\EclipseLink-src\eclipse"
$inner0='<label><input type="checkbox" id="deviceContext" style="width:auto"> Permitir que a Astra use as últimas métricas na conversa</label>'
$t=R1 $t $inner0 ''
$t=R1 $t 'bridgeTimer&&last&&Date.now()-Date.parse(last.time)<10000?JSON.stringify(last)' '(bridgeTimer||window.eclipseLink?.active)&&last&&Date.now()-Date.parse(last.time)<15000?JSON.stringify(last)'
$t=R1 $t '<small>MAC  /  0.6.0</small>' '<small>MAC / 0.11.0</small>'
$t=R1 $t '<article><h2>Central ao vivo • Eclipse Link</h2>' ([IO.File]::ReadAllText("$e\history.html",$u)+'<article><h2>Central ao vivo • Eclipse Link</h2>')
$t=R1 $t 'A imagem não é analisada automaticamente por IA nesta versão.' 'Para ver a tela do Ally, use Dispositivos.'
$t=R1 $t 'FPS/TPS reais (exigem integração com o jogo), envio de arquivos' 'envio de arquivos'
$t=R1 $t 'Para gerar imagens com IA, use a descrição em uma ferramenta de imagens. A geração integrada é um projeto futuro.' ''
$t=R1 $t 'Nenhuma imagem é enviada automaticamente a serviços externos.' 'Nada é enviado a serviços externos até você tocar em Gerar imagem.'
$t=R1 $t '<button id="assetCopy" class="primary">Copiar descrição</button>' '<button id="imgGenerate" class="primary">Gerar imagem</button><select id="imgSize" aria-label="Formato"><option value="1024x1024">Quadrada</option><option value="1536x1024">Paisagem</option><option value="1024x1536">Retrato</option></select><button id="assetCopy">Copiar descrição</button>'
$t=R1 $t '<p id="assetStatus" class="live-note"></p>' '<p id="assetStatus" class="live-note" role="status"></p><p id="imgProvider" class="live-note"></p><div id="imgGallery"></div>'
$t=R1 $t '<h2>Estúdio de imagens • próximos passos</h2><p>Prepare descrições e referências para texturas, pelagens, personagens e interface. A geração por IA ainda precisa de um provedor conectado; não acontece automaticamente nesta versão.</p>' '<h2>Modelo de descrição</h2><p>Comece por uma descrição pronta de textura para Forge 1.20.1 / SWEM e ajuste no Laboratório criativo.</p>'
$t=R1 $t '</main>' ('</main><style>'+[IO.File]::ReadAllText("$e\astra.css",$u)+'</style>')
# Eclipse 0.10: teste medido em Comparar, editor em Projetos, linha ao vivo na Astra
$i=$t.LastIndexOf('<section',$t.IndexOf('<div class="grid" id="b">'));$i=$t.IndexOf('>',$i)+1
$t=$t.Substring(0,$i)+[IO.File]::ReadAllText("$e\lab.html",$u)+$t.Substring($i)
$t=R1 $t '<label>Ideia de imagem' '<label>Tipo de peça<select id="stuKind"></select></label><label>Ideia de imagem'
$t=R1 $t '<div id="imgGallery"></div>' ('<label><input type="checkbox" id="stuRef" style="width:auto"> Usar a imagem aberta no editor como referência (ela será enviada ao provedor)</label>'+[IO.File]::ReadAllText("$e\studio.html",$u)+'<div id="imgGallery"></div>')
$t=R1 $t '<h1>Oi, Sophia!</h1>' '<h1>Oi, Sophia!</h1><button type="button" id="astraLive" hidden><i></i><span id="astraLiveText"></span></button>'
$t=R1 $t '<label>Referência de pesquisa (opcional' '<label>Quem responde pela Astra<select id="brainProvider"><option value="ollama">Ollama neste Mac</option><option value="local">Outro servidor local (compatível com OpenAI)</option><option value="astral">Provedor configurado no Ally</option></select></label><div id="brainLocalBox" hidden><label>Porta<input id="brainPort" inputmode="numeric"></label><label>Modelo (opcional)<input id="brainLocalModel" maxlength="120"></label></div><p id="brainProviderNote" class="live-note"></p><label>Referência de pesquisa (opcional'
$t=R1 $t '<small>PROJETO 01 / MINECRAFT</small>' ([IO.File]::ReadAllText("$e\work.html",$u)+'<small>PROJETO 01 / MINECRAFT</small>')
$t=R1 $t '<article><h2>Teste medido: antes e depois</h2>' ([IO.File]::ReadAllText("$e\soak.html",$u)+'<article><h2>Teste medido: antes e depois</h2>')
$t=R1 $t '</main>' '</main><button type="button" id="stopEverything" hidden>Parar tudo</button>'
$js=(@('nucleo\nucleo','nucleo\forja','link','brain','insight','studio','lab','soak','work','astra')|%{[IO.File]::ReadAllText("$e\$_.js",$u)}) -join "`n"
$t=R1 $t '</script></html>' ("`n"+$js+"`n</script></html>")
[IO.File]::WriteAllText($f,$t,$u)
$pf="$app\Contents\Info.plist";$p=[IO.File]::ReadAllText($pf,$u)
$p=R1 $p '<string>Eclipse 0.7.1</string>' '<string>Eclipse 0.11.0</string>'
$p=R1 $p '<string>0.7.1</string>' '<string>0.11.0</string>'
$p=R1 $p "<string>14</string>" "<string>19</string>"
$p=R1 $p 'O Eclipse acessa o Astral no ROG Ally pela rede local para ler CPU e RAM.' 'O Eclipse Link encontra e conecta seus dispositivos com o Astral na rede local.'
[IO.File]::WriteAllText($pf,$p,$u)
"OK"