param([int]$Porta=8750,[int]$Minutos=480)
# Serve so os arquivos desta pasta, so para este computador (localhost). Nao grava nada e nao muda nada no Windows.
$ErrorActionPreference='Stop'; $u=New-Object Text.UTF8Encoding($false)
$tipos=@{'.html'='text/html; charset=utf-8';'.js'='text/javascript; charset=utf-8';'.json'='application/json'}
$l=New-Object Net.HttpListener; $l.Prefixes.Add("http://localhost:$Porta/"); $l.Prefixes.Add("http://127.0.0.1:$Porta/"); $l.Start(); $fim=(Get-Date).AddMinutes($Minutos); "Estudio 2D: http://127.0.0.1:$Porta/"
try{ while((Get-Date) -lt $fim){ $a=$l.BeginGetContext($null,$null); while(-not $a.AsyncWaitHandle.WaitOne(500)){ if((Get-Date) -ge $fim){return} }
  $c=$l.EndGetContext($a); $s=$c.Response
  try{ $n=$c.Request.Url.AbsolutePath.TrimStart('/'); if(-not $n){$n='index.html'}
    $s.Headers.Add('X-Content-Type-Options','nosniff'); $s.Headers.Add('Cache-Control','no-store')
    if($n -notmatch '^[\w.-]+\.(html|js)$' -or -not(Test-Path -LiteralPath "$PSScriptRoot\$n" -PathType Leaf)){ $s.StatusCode=404; $b=$u.GetBytes('nao encontrado') }
    else{ $s.ContentType=$tipos[[IO.Path]::GetExtension($n)]; $b=[IO.File]::ReadAllBytes("$PSScriptRoot\$n") }
    $s.OutputStream.Write($b,0,$b.Length) }catch{} finally{ try{$s.Close()}catch{} } }
}finally{ $l.Stop() }
