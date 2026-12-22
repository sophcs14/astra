param([string]$Pagina,[int]$Porta=8736,[int]$Minutos=10)
# Entrega UM arquivo, so para este computador (localhost), e se encerra sozinho. Ignora qualquer outro caminho.
$l=New-Object Net.HttpListener; $l.Prefixes.Add("http://localhost:$Porta/"); $l.Start(); $fim=(Get-Date).AddMinutes($Minutos)
try{ while((Get-Date) -lt $fim){ $a=$l.BeginGetContext($null,$null); while(-not $a.AsyncWaitHandle.WaitOne(500)){ if((Get-Date) -ge $fim){return} }
  $c=$l.EndGetContext($a); try{ if($c.Request.Url.AbsolutePath -eq '/'){ $b=[IO.File]::ReadAllBytes($Pagina); $c.Response.ContentType='text/html; charset=utf-8'; $c.Response.OutputStream.Write($b,0,$b.Length) }else{ $c.Response.StatusCode=404 }; $c.Response.Close() }catch{} }
}finally{ $l.Stop() }
