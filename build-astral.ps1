param([string]$Out="$PSScriptRoot\build\Astral.exe")
$s=$PSScriptRoot; $jar="$s\meter\eclipse-meter-forge-1.20.1.jar"
& C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe /nologo /utf8output /codepage:65001 /target:winexe /optimize+ /out:$Out "/resource:$jar,eclipse-meter-forge-1.20.1.jar" /r:System.Web.Extensions.dll /r:System.Management.dll /r:System.Security.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:System.Core.dll "$s\astral\*.cs"
if($LASTEXITCODE){throw 'csc falhou'}; "Astral: $((Get-Item $Out).Length) bytes"