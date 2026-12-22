# Compila o Astral e os testes isolados em build\v130 e grava o manifesto com as impressões digitais. Não executa nenhum deles.
$ErrorActionPreference='Stop'; $s=Split-Path $PSScriptRoot; $o="$s\build\v130"; $i="$PSScriptRoot\isolado"; New-Item -ItemType Directory -Force $o | Out-Null
$csc='C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe'; $g='/nologo','/utf8output','/codepage:65001','/platform:x64','/optimize+','/warn:1'
$r=('System.Web.Extensions','System.Management','System.Security','System.Drawing','System.Windows.Forms','System.Core' | % { "/r:$_.dll" })
& "$s\build-astral.ps1" -Out "$o\Astral.exe"
& $csc $g /target:exe "/out:$o\Isolador.exe" "$i\Isolador.cs"; if($LASTEXITCODE){throw 'Isolador'}
& $csc $g /target:winexe /r:System.Core.dll "/out:$o\ClienteIsolado.exe" "$i\ClienteIsolado.cs"; if($LASTEXITCODE){throw 'ClienteIsolado'}
& $csc $g /target:winexe "/out:$o\Lento.exe" "$i\Lento.cs"; if($LASTEXITCODE){throw 'Lento'}
& $csc $g $r /target:winexe /main:TesteSeguranca "/out:$o\TesteSeguranca.exe" "$s\astral\*.cs" "$i\TesteSeguranca.cs"; if($LASTEXITCODE){throw 'TesteSeguranca'}
& $csc $g $r /target:winexe /main:WorkTest "/out:$o\WorkTest.exe" "$s\astral\*.cs" "$PSScriptRoot\WorkTest.cs"; if($LASTEXITCODE){throw 'WorkTest'}
$c=& "$s\conferir-executavel.ps1" -Exe "$o\Astral.exe"; $c; if("$c" -notmatch 'SIM'){throw 'o executável não corresponde ao código'}
$m=@("Astral 1.3.1 somente visualizacao $(Get-Date -Format s)")+(@(Get-ChildItem "$o\*.exe","$s\astral\*.cs","$i\*.cs","$PSScriptRoot\WorkTest.cs","$s\meter\eclipse-meter-forge-1.20.1.jar") | % { "$((Get-FileHash $_.FullName).Hash)  $($_.FullName.Substring($s.Length+1))" })
$m | Out-File "$o\MANIFESTO.txt" -Encoding utf8; "manifesto: $($m.Count-1) arquivos"
