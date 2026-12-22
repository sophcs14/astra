// Testes do trabalho remoto com arquivos e processos verdadeiros, em pasta propria. A aprovacao e respondida pelo teste.
using System; using System.Collections.Generic; using System.Diagnostics; using System.IO; using System.Linq; using System.Text; using System.Threading; using EclipseLink;
class WorkTest {
 static int ok, bad, asks; static bool answer = true; static string askDetail = ""; static Action onAsk; static WorkModule w; static Session s; static string root, ws;
 static void T(string n, bool c) { if (c) ok++; else { bad++; Console.WriteLine("FALHOU: " + n); } }
 static Dictionary<string, object> Call(string t, params object[] kv) { Dictionary<string, object> d = Core.D(kv); d["t"] = t; if (!d.ContainsKey("ws")) d["ws"] = ws; return (Dictionary<string, object>)w.Handle(s, t, Core.FromJson(Core.ToJson(d))); }
 static string Err(Dictionary<string, object> r) { return Core.Str(r, "ok") == "True" ? "ok" : Core.Str(r, "error"); }
 static Dictionary<string, object> Do(string t, params object[] kv) { string req = LinkCrypto.Hex(LinkCrypto.Random(6)); return DoReq(req, t, kv); }
 static Dictionary<string, object> DoReq(string req, string t, params object[] kv) { List<object> l = kv.ToList(); l.Add("req"); l.Add(req); Dictionary<string, object> r = Call(t, l.ToArray()); if (Err(r) != "ok") return r; if (r.ContainsKey("result")) return (Dictionary<string, object>)r["result"];
  Stopwatch q = Stopwatch.StartNew(); while (q.ElapsedMilliseconds < 20000) { Dictionary<string, object> x = Call("work.status", "req", req); if (Err(x) == "ok") return (Dictionary<string, object>)x["result"]; Thread.Sleep(15); } return Core.D("ok", false, "error", "TEMPO"); }
 static object[] Op(params object[] kv) { return new object[] { Core.D(kv) }; }
 static void Mode(string m) { Workspace x = WorkStore.Find(ws); x.Mode = m; WorkStore.Put(x); }
 static string F(string n) { return Path.Combine(root, n); }
 static string Wait(string job, Func<Dictionary<string, object>, bool> until, int ms = 15000) { Stopwatch q = Stopwatch.StartNew(); while (q.ElapsedMilliseconds < ms) { Dictionary<string, object> r = Call("work.job", "job", job, "from", 0); if (Err(r) != "ok") return Err(r); if (until(r)) return Core.Str((Dictionary<string, object>)r["info"], "state"); Thread.Sleep(20); } return "TEMPO"; }
 static bool End(Dictionary<string, object> r) { string x = Core.Str((Dictionary<string, object>)r["info"], "state"); return x != "rodando" && x != "pausada"; }
 static string slowName = "PING"; static int Pings() { Process[] p = Process.GetProcessesByName(slowName); int n = p.Length; foreach (Process x in p) x.Dispose(); return n; }

 static int Main(string[] a) {
  string slowCmd = "/c ping -n 60 127.0.0.1"; if (a.Length > 1) { Console.SetOut(new StreamWriter(a[1], false, new UTF8Encoding(false)) { AutoFlush = true }); slowName = "Lento"; slowCmd = "filho"; } else Console.OutputEncoding = Encoding.UTF8; Link.MaxRefusals = int.MaxValue; string b = Path.GetFullPath(a[0]); if (Directory.Exists(b)) { foreach (string j in Directory.GetDirectories(b, "*", SearchOption.AllDirectories).Where(x => (File.GetAttributes(x) & FileAttributes.ReparsePoint) != 0)) Directory.Delete(j); Directory.Delete(b, true); }
  Core.DataRoot = Path.Combine(b, "dados"); root = Path.Combine(b, "projeto"); Directory.CreateDirectory(Path.Combine(root, "src")); Directory.CreateDirectory(Path.Combine(b, "fora")); File.WriteAllText(Path.Combine(b, "fora", "x.txt"), "fora");
  File.WriteAllText(F("a.txt"), "um\ndois\ntres\n"); File.WriteAllText(F("src\\b.java"), "class B {}"); File.WriteAllText(F(".env"), "SEGREDO=1"); File.WriteAllText(F("diz.bat"), "@echo off\r\necho ola %1\r\nexit /b 3\r\n");
  Link.AskDetail = (t, x, d, n) => { asks++; askDetail = d; Action h = onAsk; if (h != null) h(); return answer; };
  w = new WorkModule(); s = new Session { Sid = "t", Device = new TrustedDevice { Id = "mac1", Name = "Teste" }, Keys = new SessionKeys(new byte[32], "a", "b") };

  foreach (string r in new[] { "C:\\", "C:\\Windows", "C:\\Windows\\System32", "C:\\Program Files", Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "Downloads"), Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), Core.DataDir, b, "C:\\nao-existe-xyz" }) T("raiz recusada " + r, WorkStore.CheckRoot(r) != null);
  ws = "abcdefabcdef"; WorkStore.Put(new Workspace { Id = ws, Name = "projeto", Path = root, Mode = "observacao", Commands = { new WorkCommand { Id = "c1", Name = "diz", Exe = "diz.bat", Args = "mundo" }, new WorkCommand { Id = "c2", Name = "longo", Exe = a.Length > 1 ? "Lento.exe" : "cmd.exe", Args = slowCmd } } });

  // leitura e limites de caminho
  T("dir", ((object[])Call("work.dir", "path", "")["items"]).Length == 4); T("ler", Core.Str(Call("work.read", "path", "a.txt"), "text") == "um\ndois\ntres\n");
  foreach (string p in new[] { "..\\fora\\x.txt", "../fora/x.txt", "src/../../fora/x.txt", "C:\\Windows\\win.ini", "\\\\localhost\\c$\\x", "\\Windows\\win.ini", "a.txt:fluxo", "con", "src/nul.txt", "a.txt ", "a.txt.", "" }) { string e = Err(Call("work.read", "path", p)); T("caminho recusado [" + p + "] = " + e, e != "ok"); }
  Process mk = Process.Start(new ProcessStartInfo("cmd.exe", "/c mklink /J \"" + F("elo") + "\" \"" + Path.Combine(b, "fora") + "\"") { UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true }); mk.WaitForExit();
  T("juncao criada", Directory.Exists(F("elo"))); T("juncao recusada", Err(Call("work.read", "path", "elo/x.txt")) == "atalho_nao_permitido"); T("juncao fora da lista", ((object[])Call("work.dir", "path", "")["items"]).Length == 4);
  T("segredo", Err(Call("work.read", "path", ".env")) == "arquivo_sensivel"); T("busca", ((object[])Call("work.search", "q", "dois")["hits"]).Length == 1); T("busca nao acha segredo", ((object[])Call("work.search", "q", "SEGREDO")["hits"]).Length == 0);
  T("outra pasta", Err(Call("work.dir", "ws", "zzz", "path", "")) == "pasta_nao_autorizada");

  // modos
  string sha = Core.Str(Call("work.read", "path", "a.txt"), "sha");
  T("observacao nao escreve", Err(Do("work.change", "ops", Op("op", "write", "path", "a.txt", "text", "X", "base", sha))) == "modo_observacao"); T("observacao nao sobe de modo", Err(Do("work.change", "mode", "autonomo", "ops", Op("op", "write", "path", "n.txt", "text", "X"))) == "modo_observacao"); T("observacao nao executa", Err(Do("work.run", "cmd", "c1")) == "modo_observacao");
  Mode("assistido"); answer = false; asks = 0; T("recusado", Err(Do("work.change", "ops", Op("op", "write", "path", "a.txt", "text", "X", "base", sha))) == "recusado_no_ally" && asks == 1 && File.ReadAllText(F("a.txt")).StartsWith("um"));
  answer = true; T("sem ler antes", Err(Do("work.change", "ops", Op("op", "write", "path", "a.txt", "text", "X"))).StartsWith("leia_antes")); T("base velha", Err(Do("work.change", "ops", Op("op", "write", "path", "a.txt", "text", "X", "base", new string('0', 64)))).StartsWith("arquivo_mudou"));
  Dictionary<string, object> ch = Do("work.change", "why", "teste", "ops", new object[] { Core.D("op", "write", "path", "a.txt", "text", "um\nDOIS\ntres\n", "base", sha), Core.D("op", "write", "path", "novo/c.txt", "text", "novo"), Core.D("op", "move", "path", "src/b.java", "to", "src/c.java") });
  T("aplicou " + Err(ch), File.ReadAllText(F("a.txt")).Contains("DOIS") && File.Exists(F("novo\\c.txt")) && File.Exists(F("src\\c.java")) && !File.Exists(F("src\\b.java"))); T("detalhe mostra so o que mudou", askDetail.Contains("- dois") && askDetail.Contains("+ DOIS") && !askDetail.Contains("- tres"));
  string id = Core.Str(ch, "change"); T("antes", Core.Str(Call("work.before", "id", id, "path", "a.txt"), "text").Contains("dois"));
  File.AppendAllText(F("a.txt"), "depois"); T("nao desfaz por cima de trabalho novo", Err(Do("work.revert", "id", id)).StartsWith("mudou_depois") && File.Exists(F("src\\c.java"))); File.WriteAllText(F("a.txt"), "um\nDOIS\ntres\n");
  T("desfaz", Err(Do("work.revert", "id", id)) == "ok" && File.ReadAllText(F("a.txt")) == "um\ndois\ntres\n" && !File.Exists(F("novo\\c.txt")) && File.Exists(F("src\\b.java"))); T("nao desfaz duas vezes", Err(Do("work.revert", "id", id)) == "ja_revertida_ou_falhou");
  using (FileStream lk = new FileStream(F("src\\b.java"), FileMode.Open, FileAccess.Read, FileShare.Read)) T("falha no meio desfaz tudo", Err(Do("work.change", "ops", new object[] { Core.D("op", "write", "path", "a.txt", "text", "Y", "base", sha), Core.D("op", "delete", "path", "src/b.java") })).StartsWith("nada_foi_alterado") && File.ReadAllText(F("a.txt")) == "um\ndois\ntres\n");
  onAsk = () => w.Revoke(null); T("revogado durante a pergunta", Err(Do("work.change", "ops", Op("op", "write", "path", "a.txt", "text", "Z", "base", sha))) == "permissao_revogada" && File.ReadAllText(F("a.txt")).StartsWith("um")); onAsk = null;
  T("sem sobras", !Directory.GetFiles(root, "*.eclipse-*", SearchOption.AllDirectories).Any());

  Mode("autonomo"); asks = 0; T("autonomo sem perguntar", Err(Do("work.change", "ops", Op("op", "write", "path", "d.txt", "text", "d"))) == "ok" && asks == 0); answer = false;
  foreach (string p in new[] { "x.bat", "build.gradle", "package.json", "lib/y.jar", ".git/hooks/pre-commit", "z.ps1" }) { asks = 0; T("script pergunta " + p, Err(Do("work.change", "ops", Op("op", "write", "path", p, "text", "q"))) == "recusado_no_ally" && asks == 1); }
  asks = 0; T("mover para script pergunta", Err(Do("work.change", "ops", Op("op", "move", "path", "d.txt", "to", "d.cmd"))) == "recusado_no_ally" && asks == 1); answer = true;
  T("pode pedir menos", Err(Do("work.change", "mode", "observacao", "ops", Op("op", "write", "path", "e.txt", "text", "d"))) == "modo_observacao");

  // comandos
  asks = 0; Dictionary<string, object> run = Do("work.run", "cmd", "c1"); string job = Core.Str(run, "job"); T("comando da lista " + Err(run), asks == 0 && Wait(job, End) == "erro"); Dictionary<string, object> o = Call("work.job", "job", job, "from", 0); T("saida e codigo", Core.Str(o, "text").Contains("ola mundo") && Core.Str((Dictionary<string, object>)o["info"], "code") == "3");
  T("comando fora da lista", Err(Do("work.run", "cmd", "zz")) == "comando_nao_autorizado"); answer = false; asks = 0; T("comando livre pergunta", Err(Do("work.run", "exe", "cmd.exe", "args", "/c echo 1")) == "recusado_no_ally" && asks == 1); answer = true;
  asks = 0; foreach (string c in new[] { "netsh|advfirewall set allprofiles state off", "powershell|Set-MpPreference -DisableRealtimeMonitoring $true", "powershell|Add-MpPreference -ExclusionPath C:\\", "powershell|-enc AAAA", "reg|add HKCU\\x", "reg.exe|delete HKCU\\x", "schtasks|/create", "cmd|/c bcdedit", "sc|stop WinDefend", "runas|/user:a b", "powershell|Start-Process x -Verb RunAs", "shutdown|/s", "cmd|/c format d:" }) { string[] x = c.Split('|'); T("recusa " + c, Err(Do("work.run", "exe", x[0], "args", x[1])).Contains("segurança")); } T("nem pergunta", asks == 0);
  if (a.Length > 1) File.Copy(a[2], F("Lento.exe"));
  int before = Pings(); job = Core.Str(Do("work.run", "cmd", "c2"), "job"); string st = Wait(job, r => Core.Str(r, "text").Length > 40 || End(r)); T("rodando (" + st + ") " + (st == "rodando" ? "" : Core.Str(Call("work.job", "job", job, "from", 0), "text")), st == "rodando"); int kids = a.Length > 1 ? 2 : 1; for (int i = 0; i < 100 && Pings() != before + kids; i++) Thread.Sleep(20); T("filho existe", Pings() == before + kids);
  T("pausa", Err(Call("work.pause", "job", job)) == "ok"); Thread.Sleep(400); string t1 = Core.Str(Call("work.job", "job", job), "total"); Thread.Sleep(2500); T("pausada nao avanca", t1 == Core.Str(Call("work.job", "job", job), "total")); Call("work.resume", "job", job); T("retoma", Wait(job, r => Core.Str(r, "total") != t1) == "rodando");
  Call("work.cancel", "job", job); T("cancela", Wait(job, r => End(r) && Core.Str((Dictionary<string, object>)r["info"], "code") != null) == "cancelada"); T("filho encerrado", Pings() == before);
  job = Core.Str(Do("work.run", "cmd", "c2"), "job"); Wait(job, r => Core.Str(r, "text").Length > 40); Call("work.pause", "job", job); Link.Paused = true; w.Revoke(null); T("emergencia encerra ate pausada", Wait(job, r => End(r) && Core.Str((Dictionary<string, object>)r["info"], "code") != null) == "cancelada" && Pings() == before); T("parado nao executa", Err(Do("work.run", "cmd", "c1")) == "permissao_revogada"); Link.Paused = false;
  Session s2 = new Session { Sid = "u", Device = new TrustedDevice { Id = "mac2", Name = "Outro" }, Keys = s.Keys }; Session keep = s; s = s2; T("outro aparelho nao ve a tarefa", Err(Call("work.job", "job", job)) == "tarefa_inexistente"); s = keep;
  string rq = "repetido1"; DoReq(rq, "work.change", "ops", Op("op", "write", "path", "r.txt", "text", "1")); File.Delete(F("r.txt")); DoReq(rq, "work.change", "ops", Op("op", "write", "path", "r.txt", "text", "1")); T("pedido repetido nao executa de novo", !File.Exists(F("r.txt")));

  // experimento
  Mode("experimental"); T("experimental protege o original", Err(Do("work.change", "ops", Op("op", "write", "path", "e.txt", "text", "d"))) == "use_o_experimento"); Dictionary<string, object> lb = Do("work.lab"); string lab = Core.Str(lb, "lab"); T("copia " + Err(lb), lab != null); T("copia sem segredo e sem elo", Err(Call("work.read", "lab", lab, "path", ".env")) != "ok" && !Directory.Exists(Path.Combine(Core.DataDir, "experimentos", ws, lab ?? "x", "copia", "elo")));
  asks = 0; T("edita a copia", Err(Do("work.change", "lab", lab, "ops", Op("op", "write", "path", "a.txt", "text", "EXP", "base", sha))) == "ok" && asks == 0 && File.ReadAllText(F("a.txt")).StartsWith("um")); T("diferencas", ((object[])Call("work.labdiff", "lab", lab)["changes"]).Length == 1);
  answer = false; T("levar ao original pergunta", Err(Do("work.promote", "lab", lab)) == "recusado_no_ally" && asks == 1 && File.ReadAllText(F("a.txt")).StartsWith("um")); answer = true; Dictionary<string, object> pr = Do("work.promote", "lab", lab); T("levou " + Err(pr), File.ReadAllText(F("a.txt")) == "EXP");
  Mode("assistido"); T("e desfaz", Err(Do("work.revert", "id", Core.Str(pr, "change"))) == "ok" && File.ReadAllText(F("a.txt")).StartsWith("um")); T("descarta", Err(Do("work.labdrop", "lab", lab)) == "ok" && Err(Call("work.dir", "lab", lab, "path", "")) != "ok");
  T("id de experimento malicioso", Err(Call("work.dir", "lab", "..\\..\\..", "path", "")) == "experimento_invalido");

  // auditoria
  T("auditoria integra", Audit.Verify() == null); string[] al = File.ReadAllLines(Audit.FilePath); T("recusas registradas", al.Any(x => x.Contains("recusado no Ally"))); string[] m2 = al.ToArray(); m2[4] = m2[4].Replace("\"ok\":true", "\"ok\":false").Replace("Teste", "Teste2"); File.WriteAllLines(Audit.FilePath, m2); T("alteracao detectada", Audit.Verify() == 5); File.WriteAllLines(Audit.FilePath, al.Where((x, i) => i != 6)); T("remocao detectada", Audit.Verify() == 7); File.WriteAllLines(Audit.FilePath, al);
  WorkStore.Remove(ws); T("pasta removida", Err(Call("work.dir", "path", "")) == "pasta_nao_autorizada"); T("original externo intacto", File.ReadAllText(Path.Combine(b, "fora", "x.txt")) == "fora");
  Console.WriteLine(ok + " passaram, " + bad + " falharam"); return bad; } }
