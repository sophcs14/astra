param([string]$Main,[string]$Src,[string]$Out)
$s=Split-Path $PSScriptRoot
& C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe /nologo /utf8output /codepage:65001 "/main:$Main" "/out:$Out" "/resource:$s\meter\eclipse-meter-forge-1.20.1.jar,eclipse-meter-forge-1.20.1.jar" /r:System.Web.Extensions.dll /r:System.Management.dll /r:System.Security.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:System.Core.dll "$s\astral\*.cs" $Src
if($LASTEXITCODE){throw 'csc'}