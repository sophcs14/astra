param([string]$Jdk="C:\Users\rgsar\Downloads\SWEMGenetics\tools\jdk-17.0.21.1+2\bin",[switch]$Test)
$s=$PSScriptRoot; $lib="$env:APPDATA\ModrinthApp\meta\libraries"; $tmp="$env:TEMP\eclipse-meter"; New-Item -ItemType Directory -Force "$tmp\t" | Out-Null
$jars=Get-ChildItem $lib -Recurse -Filter *.jar | Where-Object { $_.FullName -notmatch 'fabric|quilt|neoforged|log4j.*2\.26|natives|asm-9\.(2|6|9\.1)|asm-[a-z]+-9\.(2|6|9\.1)' } | % FullName
$srg=(Get-ChildItem "$lib\net\minecraft\client\1.20.1-*" -Recurse -Filter *-srg.jar | Select-Object -First 1).FullName; $cp=(@("$s\out","$tmp\t",$srg)+$jars) -join ';'; [IO.File]::WriteAllText("$tmp\cp.txt","-cp `"$($cp.Replace('\','/'))`"")
Remove-Item "$s\out" -Recurse -Force -ErrorAction SilentlyContinue; New-Item -ItemType Directory "$s\out" | Out-Null
& "$Jdk\javac.exe" --release 17 -proc:none "@$tmp\cp.txt" -d "$s\out" (Get-ChildItem "$s\src" -Recurse -Filter *.java).FullName; if($LASTEXITCODE){throw 'javac'}
& "$Jdk\jar.exe" --create --file "$s\eclipse-meter-forge-1.20.1.jar" -C "$s\out" . -C "$s\res" .; if($LASTEXITCODE){throw 'jar'}
if($Test){ & "$Jdk\javac.exe" --release 17 -proc:none "@$tmp\cp.txt" -d "$tmp\t" "$s\test\local\eclipse\meter\MeterTest.java"; if($LASTEXITCODE){throw 'teste'}
 Push-Location $tmp; cmd /c "`"$Jdk\java.exe`" @`"$tmp\cp.txt`" local.eclipse.meter.MeterTest 2>&1" | Where-Object { $_ -notmatch '^\s+at ' }; Pop-Location }