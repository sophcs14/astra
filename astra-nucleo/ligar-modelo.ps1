param([switch]$SoProcessador,[int]$Pai=0)
# Liga o Ollama ja instalado em ferramentas\ollama. So atende este computador, sem nuvem, e nao baixa nada.
# Nao abre com jogo aberto, para nao disputar memoria. Ctrl+C encerra. Com -Pai (o Astra.exe), fecha sozinho quando o app fecha.
$ErrorActionPreference='Stop'
$base=Join-Path (Split-Path $PSScriptRoot -Parent) 'ferramentas'; $exe="$base\ollama\ollama.exe"
if(@(Get-Process java,javaw -ErrorAction SilentlyContinue).Count){ throw 'Ha um Java aberto. Feche o jogo antes.' }
if(@(Get-Process ollama -ErrorAction SilentlyContinue).Count){ throw 'O Ollama ja esta aberto.' }
$a=Get-AuthenticodeSignature -LiteralPath $exe; if($a.Status -ne 'Valid' -or $a.SignerCertificate.Subject -notmatch 'O="?Ollama'){ throw 'A assinatura do Ollama nao confere. Nao abri.' }
$env:OLLAMA_HOST='127.0.0.1:11434'; $env:OLLAMA_MODELS="$base\modelos"; $env:OLLAMA_NO_CLOUD='1'; $env:OLLAMA_MAX_LOADED_MODELS='1'; $env:OLLAMA_NUM_PARALLEL='1'; $env:OLLAMA_KEEP_ALIVE='2m'
if($SoProcessador){ $env:OLLAMA_IGPU_ENABLE='' }else{ $env:OLLAMA_IGPU_ENABLE='1' }
if($Pai -gt 0){ $pp=Get-Process -Id $Pai -ErrorAction SilentlyContinue; if(-not $pp){ return }
  $o=Start-Process -FilePath $exe -ArgumentList 'serve' -WindowStyle Hidden -PassThru
  try{ while(-not $pp.HasExited -and -not $o.HasExited){ Start-Sleep -Milliseconds 700 } }finally{ if(-not $o.HasExited){ & "$env:WINDIR\System32\taskkill.exe" /PID $o.Id /T /F | Out-Null } }
  return }
& $exe serve
