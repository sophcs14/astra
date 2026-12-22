// Teste do Astral de verdade (mesmo codigo-fonte), com um Mac simulado em C#, dentro do isolamento do Windows. So 127.0.0.1 e arquivos ficticios.
// As autorizacoes sao respondidas pelo teste, nao por uma pessoa. Nenhuma tela e capturada: os pedidos de tela terminam recusados ou revogados.
using System; using System.Collections.Generic; using System.Diagnostics; using System.Drawing; using System.IO; using System.Linq; using System.Net; using System.Net.Sockets; using System.Reflection; using System.Security.Cryptography; using System.Text; using System.Text.RegularExpressions; using System.Threading; using System.Windows.Forms; using EclipseLink;

sealed class Mac
{
    public string Id = LinkCrypto.Hex(LinkCrypto.Random(16)), Pub, Sid, Wire = ""; public Identity Me; public byte[] K; public SessionKeys Keys; public long C, Ev; public string LastSession, LastRpc, LastEventsUrl;
    public readonly List<Dictionary<string, object>> Got = new List<Dictionary<string, object>>(); public volatile bool Ended;
    public static string Raw(ECDiffieHellman k) { ECParameters p = k.ExportParameters(false); byte[] r = new byte[65]; r[0] = 4; Buffer.BlockCopy(p.Q.X, 0, r, 1, 32); Buffer.BlockCopy(p.Q.Y, 0, r, 33, 32); return Convert.ToBase64String(r); }
    public Mac() { Me = new Identity { Id = Id, Key = ECDiffieHellman.Create(ECCurve.NamedCurves.nistP256) }; Pub = Raw(Me.Key); }

    public sealed class Resp { public int Code; public string Text = ""; public Dictionary<string, object> J { get { try { return Core.FromJson(Text); } catch (Exception) { return new Dictionary<string, object>(); } } } public string S(string k) { return Core.Str(J, k); } }
    public Resp Http(string m, string u, string body = null, string host = "127.0.0.1:8765", string origin = null)
    {
        try
        {
            using (TcpClient c = new TcpClient())
            {
                c.Connect(IPAddress.Loopback, 8765); NetworkStream s = c.GetStream(); s.ReadTimeout = 15000; byte[] b = Encoding.UTF8.GetBytes(body ?? ""), h = Encoding.ASCII.GetBytes(m + " " + u + " HTTP/1.1\r\nHost: " + host + "\r\n" + (origin == null ? "" : "Origin: " + origin + "\r\n") + "Content-Length: " + b.Length + "\r\n\r\n");
                s.Write(h, 0, h.Length); s.Write(b, 0, b.Length); string t; using (StreamReader r = new StreamReader(s, Encoding.UTF8)) t = r.ReadToEnd(); Wire += body + t;
                return new Resp { Code = int.Parse(Regex.Match(t, @"^HTTP/1\.1 (\d+)").Groups[1].Value), Text = t.Substring(t.IndexOf("\r\n\r\n") + 4) };
            }
        }
        catch (Exception e) { return new Resp { Text = e.Message }; }
    }

    public Resp Begin(string nE, string commitOver = null) { return Http("POST", "/pair/begin", Core.ToJson(Core.D("id", Id, "pub", Pub, "commit", commitOver ?? LinkCrypto.Commit(nE, Pub)))); }
    public Resp Pair(string nE) { return Http("POST", "/pair", Core.ToJson(Core.D("id", Id, "pub", Pub, "name", "Mac de teste", "type", "Mac", "n", nE))); }
    public Resp Confirm(byte[] k = null) { return Http("POST", "/pair/confirm", Core.ToJson(Core.D("id", Id, "mac", LinkCrypto.HmacB64(k ?? K, "eclipse-confirm|" + Link.Me.Id)))); }

    public Resp Open(byte[] wrongKey = null, bool noProof = false, bool noEph = false)
    {
        ECDiffieHellman eph = ECDiffieHellman.Create(ECCurve.NamedCurves.nistP256); string nE = Convert.ToBase64String(LinkCrypto.Random(16)), e = noEph ? null : Raw(eph); Dictionary<string, object> d = Core.D("id", Id, "n", nE, "e", e); if (!noProof) d["a"] = LinkCrypto.HmacB64(wrongKey ?? K, "eclipse-session|" + Id + "|" + nE + "|" + e);
        LastSession = Core.ToJson(d); Resp r = Http("POST", "/session", LastSession); if (r.Code != 200) return r;
        byte[] z = LinkCrypto.SharedKey(new Identity { Key = eph }, r.S("e")), m = new byte[64]; Buffer.BlockCopy(K, 0, m, 0, 32); Buffer.BlockCopy(z, 0, m, 32, 32); using (SHA256 s = SHA256.Create()) Keys = new SessionKeys(s.ComputeHash(m), nE, r.S("n"));
        Sid = r.S("sid"); C = 0; Ev = 0; if (!LinkCrypto.FixedEquals(r.S("proof"), Keys.Proof("astral|" + Sid))) r.Code = -1; return r;
    }
    public Resp Rpc(string t, params object[] kv)
    {
        Dictionary<string, object> d = Core.D(kv); d["t"] = t; long n = ++C, x; LastRpc = Keys.Seal("E", n, Core.ToJson(d)); Resp r = Http("POST", "/rpc?sid=" + Sid, LastRpc); if (r.Code == 200) r.Text = Keys.Open("R" + n, Core.FromJson(r.Text), out x); return r;
    }
    /// Canal de eventos. stuck: abre e nunca le, como um Mac travado.
    public TcpClient Listen(bool stuck = false)
    {
        Ended = false; LastEventsUrl = "/events?sid=" + Sid + "&k=" + ++Ev + "&p=" + Uri.EscapeDataString(Keys.Proof("events|" + Sid + "|" + Ev)); TcpClient c = new TcpClient(); if (stuck) c.ReceiveBufferSize = 4096; c.Connect(IPAddress.Loopback, 8765); NetworkStream s = c.GetStream(); SessionKeys k = Keys;
        byte[] h = Encoding.ASCII.GetBytes("GET " + LastEventsUrl + " HTTP/1.1\r\nHost: 127.0.0.1:8765\r\n\r\n"); s.Write(h, 0, h.Length); if (stuck) return c;
        new Thread(() => { try { using (StreamReader r = new StreamReader(s, Encoding.UTF8)) { string l; long x; while ((l = r.ReadLine()) != null) if (l.StartsWith("data: ")) { Dictionary<string, object> e = Core.FromJson(k.Open("A", Core.FromJson(l.Substring(6)), out x)); lock (Got) Got.Add(e); } } } catch (Exception) { } Ended = true; }) { IsBackground = true }.Start(); return c;
    }
    public Dictionary<string, object> Wait(Func<Dictionary<string, object>, bool> f, int ms = 6000) { Stopwatch q = Stopwatch.StartNew(); while (q.ElapsedMilliseconds < ms) { lock (Got) { Dictionary<string, object> e = Got.FirstOrDefault(f); if (e != null) return e; } Thread.Sleep(15); } return null; }
    public Dictionary<string, object> Wait(string t, int ms = 6000) { return Wait(e => Core.Str(e, "t") == t, ms); }
}

static class TesteSeguranca
{
    static readonly StringBuilder o = new StringBuilder(); static int ok, bad; static string dir, outFile;
    static void T(string n, bool c, object x = null) { if (c) ok++; else bad++; o.Append(c ? "PASSOU " : "FALHOU ").Append(n); if (!c && x != null) o.Append(" -> ").Append(x); o.Append("\r\n"); File.WriteAllText(outFile, o.ToString(), new UTF8Encoding(false)); }
    static FieldInfo F(Type t, string n) { return t.GetField(n, BindingFlags.Static | BindingFlags.Instance | BindingFlags.NonPublic | BindingFlags.Public); }
    static void Clear(string n) { object l = F(typeof(Link), n).GetValue(null); lock (l) l.GetType().GetMethod("Clear").Invoke(l, null); }
    static bool Until(Func<bool> f, int ms = 6000) { Stopwatch q = Stopwatch.StartNew(); while (q.ElapsedMilliseconds < ms) { if (f()) return true; Thread.Sleep(15); } return f(); }
    static int Slow() { Process[] p = Process.GetProcessesByName("Lento"); foreach (Process x in p) x.Dispose(); return p.Length; }
    static string Nonce() { return Convert.ToBase64String(LinkCrypto.Random(16)); }
    static Mac Paired() { Clear("begins"); Clear("denials"); Link.PairingEnabled = true; Mac m = new Mac(); string n = Nonce(); Link.Ask = (a, b, c, d) => true; m.Begin(n); m.Pair(n); m.K = LinkCrypto.SharedKey(m.Me, Link.Me.PublicRaw); if (m.Confirm().Code != 200) throw new Exception("pareamento de apoio falhou"); return m; }

    [STAThread]
    static int Main(string[] a)
    {
        dir = AppDomain.CurrentDomain.BaseDirectory; outFile = Path.Combine(dir, "saida.txt"); Core.DataRoot = Path.Combine(dir, "dados-seguranca"); if (Directory.Exists(Core.DataRoot)) Directory.Delete(Core.DataRoot, true); Core.TestMode = true;
        foreach (Action x in new Action[] { Cripto, Guardados, Pareamento, Sessao, Permissoes, Privacidade, Emergencia, Suspensao, Auditoria, Queda, Vetores, Telas })
            try { x(); } catch (Exception e) { T("execucao de " + x.Method.Name, false, e.ToString().Replace("\r\n", " ")); }
        o.Append("SEGURANCA: " + ok + " passaram, " + bad + " falharam\r\n"); File.WriteAllText(outFile, o.ToString(), new UTF8Encoding(false)); Environment.Exit(bad == 0 ? 0 : 1); return bad;
    }

    static void Cripto()
    {
        Mac a = new Mac(), b = new Mac(); byte[] k1 = LinkCrypto.SharedKey(a.Me, b.Pub), k2 = LinkCrypto.SharedKey(b.Me, a.Pub), k3 = LinkCrypto.SharedKey(new Mac().Me, b.Pub); T("cripto: os dois lados chegam a mesma chave, um terceiro nao", k1.SequenceEqual(k2) && !k1.SequenceEqual(k3));
        byte[] off = new byte[65]; off[0] = 4; off[1] = 9; off[40] = 7; bool no = false; try { LinkCrypto.SharedKey(a.Me, Convert.ToBase64String(off)); } catch (Exception) { no = true; } T("cripto: chave publica fora da curva recusada", no);
        SessionKeys s = new SessionKeys(k1, "x", "y"), t = new SessionKeys(k1, "x", "z"); string env = s.Seal("E", 5, "segredo"); long c; T("cripto: abre o que lacrou", s.Open("E", Core.FromJson(env), out c) == "segredo" && c == 5); T("cripto: o texto nao aparece no envelope", !env.Contains("segredo"));
        int caught = 0; foreach (string campo in new[] { "c", "iv", "d", "m" }) { Dictionary<string, object> e = Core.FromJson(env); if (campo == "c") e["c"] = 6; else { string v = Core.Str(e, campo); e[campo] = (v[0] == 'A' ? 'B' : 'A') + v.Substring(1); } try { s.Open("E", e, out c); } catch (Exception) { caught++; } } T("cripto: qualquer campo alterado e recusado", caught == 4, caught);
        caught = 0; try { s.Open("A", Core.FromJson(env), out c); } catch (Exception) { caught++; } try { t.Open("E", Core.FromJson(env), out c); } catch (Exception) { caught++; } T("cripto: outro sentido ou outra sessao recusados", caught == 2);
        byte[] q = s.SealBin("F|1", new byte[500]); q[20] ^= 1; no = false; try { s.OpenBin("F|1", q); } catch (Exception) { no = true; } T("cripto: imagem alterada recusada", no); T("cripto: mesma mensagem nunca gera o mesmo lacre", s.Seal("E", 5, "segredo") != env);
    }

    static void Guardados()
    {
        string d = Core.DataDir, json = Path.Combine(d, "trusted.json"), bin = Path.Combine(d, "confiaveis.bin"); Mac m = new Mac();
        File.WriteAllText(json, Core.ToJson(new[] { new TrustedDevice { Id = m.Id, Name = "Antigo", Pub = m.Pub, Confirmed = true }, new TrustedDevice { Id = "metade123", Name = "Metade", Pub = m.Pub } })); Trust.Load();
        T("guardados: lista da versao anterior migrada, sem pareamento pela metade", Trust.All().Count == 1 && Trust.Find(m.Id) != null && File.Exists(bin) && !File.Exists(json) && Directory.GetFiles(d, "trusted.json.migrado-*").Length == 1); T("guardados: lista protegida pelo Windows", !Encoding.UTF8.GetString(File.ReadAllBytes(bin)).Contains("Antigo"));
        byte[] good = File.ReadAllBytes(bin), x = (byte[])good.Clone(); x[x.Length / 2] ^= 1; File.WriteAllBytes(bin, x); Trust.Load(); T("guardados: lista adulterada nao aceita ninguem e fica guardada", Trust.Damaged && Trust.All().Count == 0 && Directory.GetFiles(d, "confiaveis.bin.danificado-*").Length == 1);
        File.Delete(bin); Trust.Load(); T("guardados: comeca vazia", !Trust.Damaged && Trust.All().Count == 0);
        Link.Me = Identity.LoadOrCreate(); string id = Link.Me.Id; T("guardados: identidade se mantem", Identity.LoadOrCreate().Id == id && !Identity.Replaced); T("guardados: chave privada nao fica em texto", !Encoding.UTF8.GetString(File.ReadAllBytes(Path.Combine(d, "identity.bin"))).Contains("\"d\""));
        Link.DeviceName = "AllyTeste"; Link.DeviceType = "Teste"; Link.PairingEnabled = false; foreach (ILinkModule l in new ILinkModule[] { new MetricsModule(), new DiagModule(), new ScreenModule(), new WorkModule() }) Link.Register(l);
        srv = new HttpServer(Link.Handle, Link.MaxBody); srv.Start(true); Link.Start(); wait = new Mac(); T("servidor responde", wait.Http("GET", "/hello").Code == 200);
    }
    static HttpServer srv; static Mac wait, mac;

    static void Pareamento()
    {
        Mac m = new Mac(); string n = Nonce(); T("pareamento desligado recusa", m.Begin(n).S("error") == "pairing_off"); Mac.Resp h = m.Http("GET", "/hello"); T("desligado: nao mostra nome, modelo, versao nem identificador", h.S("name") == null && h.S("id") == null && h.S("ver") == null && h.S("pub") == null, h.Text);
        Link.PairingEnabled = true; T("ligado por no maximo 10 minutos", Link.PairingMinutes == 10); F(typeof(Link), "pairingUntil").SetValue(null, DateTime.UtcNow.AddSeconds(-1)); T("a porta se fecha sozinha", !Link.PairingEnabled && m.Begin(n).S("error") == "pairing_off");
        Link.PairingEnabled = true; int asked = 0; string words = null, text = null; bool answer = true; Link.Ask = (a, b, c, d) => { asked++; text = b; words = c; return answer; };
        Mac.Resp g = m.Begin(Nonce()); T("sorteio diferente do compromisso recusado sem perguntar", m.Pair(n).S("error") == "compromisso_invalido" && asked == 0); g = m.Begin(n); answer = false; T("recusa no Ally impede", m.Pair(n).S("error") == "denied" && Trust.Find(m.Id) == null); answer = true; T("compromisso usado nao vale de novo", m.Pair(n).S("error") == "compromisso_invalido" && asked == 1);
        n = Nonce(); g = m.Begin(n); Mac.Resp p = m.Pair(n); m.K = LinkCrypto.SharedKey(m.Me, Link.Me.PublicRaw); T("palavras iguais nos dois lados", words == LinkCrypto.VerifyWords(m.K, n, g.S("n")), words); T("o Ally prova a chave", p.S("proof") == LinkCrypto.HmacB64(m.K, "astral-pair|" + m.Id)); T("a pergunta nao promete o registro do Astral", !text.Contains("registro do Astral"));
        T("aprovado mas nao confirmado ainda nao conecta", m.Open().Code == 403); T("confirmacao com chave errada recusada", m.Confirm(new byte[32]).Code == 403 && !Trust.Find(m.Id).Confirmed); T("confirmacao certa conclui", m.Confirm().Code == 200 && Trust.Find(m.Id).Confirmed); T("a porta fecha depois do primeiro aparelho", !Link.PairingEnabled);
        Link.PairingEnabled = true; Mac im = new Mac { Id = m.Id }; n = Nonce(); im.Begin(n); answer = false; im.Pair(n); T("chave trocada para o mesmo aparelho: aviso no comeco da pergunta", text.StartsWith("ATENÇÃO") && Trust.Find(m.Id).Pub == m.Pub);
        n = Nonce(); im.Begin(n); im.Pair(n); n = Nonce(); im.Begin(n); T("tres recusas bloqueiam novos pedidos", im.Pair(n).S("error") == "muitas_recusas"); Clear("begins"); Mac.Resp r = null; for (int i = 0; i < 11; i++) r = im.Begin(Nonce()); T("limite de tentativas por minuto", r.Code == 429); Link.PairingEnabled = false;
        TrustedDevice half = new TrustedDevice { Id = "pela-metade", Name = "x", Pub = m.Pub, Since = DateTime.Now.AddMinutes(-4).ToString("s") }; Trust.Upsert(half); Link.Tidy(DateTime.UtcNow); T("pareamento nao concluido e descartado em 3 minutos", Trust.Find("pela-metade") == null && Trust.Find(m.Id) != null); mac = m;
    }

    static void Sessao()
    {
        Mac m = mac; T("sem prova da chave no pedido: recusado", m.Open(null, true).Code == 400); T("chave errada: recusado", m.Open(new byte[32]).Code == 403); T("sem chave nova por conexao: recusado", m.Open(null, false, true).Code == 400); T("desconhecido: recusado", new Mac { K = m.K }.Open().Code == 403);
        T("sessao aberta, Ally prova a identidade", m.Open().Code == 200); T("pedido de sessao copiado nao vale de novo", m.Http("POST", "/session", m.LastSession).Code == 409); T("pedido criptografado atendido", m.Rpc("ping").S("ok") == "True"); T("pedido copiado nao vale de novo", m.Http("POST", "/rpc?sid=" + m.Sid, m.LastRpc).Code == 409);
        Dictionary<string, object> e = Core.FromJson(m.Keys.Seal("E", 99, "{\"t\":\"ping\"}")); e["d"] = "AAAA" + Core.Str(e, "d").Substring(4); T("pedido adulterado recusado", m.Http("POST", "/rpc?sid=" + m.Sid, Core.ToJson(e)).Code == 401); T("resposta nao sai em texto", !m.Wire.Contains("\"time\""));
        TcpClient es = m.Listen(); T("canal de eventos entrega e confere", m.Wait("hello") != null); T("canal copiado da rede nao toma o lugar", m.Http("GET", m.LastEventsUrl).Code == 409); es.Close(); Thread.Sleep(50); m.Got.Clear(); m.Listen(); T("canal reabre na mesma sessao", m.Wait("hello") != null);
        string old = m.Sid; SessionKeys ok1 = m.Keys; T("segunda sessao abre", m.Open().Code == 200); T("sessao sem prova nao derruba a anterior", Link.Sessions().Any(s => s.Sid == old)); m.Rpc("ping"); T("com prova, substitui a anterior", !Link.Sessions().Any(s => s.Sid == old) && Link.Sessions().Count == 1 && Core.Str(m.Wait("session.bye"), "reason") == "substituida");
        T("site com outro nome (DNS) recusado", m.Http("GET", "/hello", null, "ataque.example:8765").Code == 403); T("nome local aceito", m.Http("GET", "/hello", null, "eclipse-link.local:8765").Code == 200); T("outra pagina recusada", m.Http("GET", "/hello", null, "127.0.0.1:8765", "https://ataque.example").Code == 403); T("recusas contadas", Link.RefusedCount > 5 && Link.RefusedLast != null);
        T("endereco publico nunca atendido", !HttpServer.Local(IPAddress.Parse("8.8.8.8")) && !HttpServer.Local(IPAddress.Parse("172.32.0.1")) && HttpServer.Local(IPAddress.Parse("192.168.15.2")) && !HttpServer.Local(IPAddress.IPv6Any)); T("tipo desconhecido nao faz nada", m.Rpc("xyz").S("error") == "tipo_desconhecido");
    }

    static void Permissoes()
    {
        Mac m = mac; m.Open(); m.Got.Clear(); m.Listen(); int asked = 0; Func<bool> answer = () => false; Link.Ask = (a, b, c, d) => { asked++; return answer(); }; Func<int, string> frame = n => "/frame?sid=" + m.Sid + "&n=" + n + "&r=0&p=" + Uri.EscapeDataString(m.Keys.Proof("frame|" + m.Sid + "|" + n + "|0"));
        T("tela sem autorizacao: nenhum quadro", m.Http("GET", frame(1)).Code == 403); T("pedido de tela pergunta no Ally", m.Rpc("screen.request").S("state") == "asking" && m.Wait(e => Core.Str(e, "state") == "denied") != null && asked == 1); T("recusada: nenhum quadro", !ScreenModule.Active && m.Http("GET", frame(2)).Code == 403);
        T("retomar sem autorizacao anterior recusado", m.Rpc("screen.request", "resume", true).S("error") == "autorizacao_expirou"); T("analise de imagem exige a tela antes", m.Rpc("screen.ai").S("error") == "tela_nao_compartilhada");
        answer = () => { Link.Revoke(null); return true; }; m.Rpc("screen.request"); Until(() => asked == 2); Thread.Sleep(300); T("aprovacao dada durante uma revogacao nao vale", asked == 2 && !ScreenModule.Active); Clear("refusals");
        answer = () => false; for (int i = 0; i < 6; i++) { int b = asked; m.Rpc("screen.request"); Until(() => asked > b, i < 5 ? 3000 : 600); Thread.Sleep(120); } T("cinco recusas: o sexto pedido nem abre janela", asked == 7, asked); Clear("refusals");
        string root = Path.Combine(dir, "projeto-ficticio"); Directory.CreateDirectory(root); File.WriteAllText(Path.Combine(root, "a.txt"), "FICTICIO um"); WorkStore.Put(new Workspace { Id = "aaaaaaaaaaaa", Name = "ficticio", Path = root, Mode = WorkStore.Observe, Commands = { new WorkCommand { Id = "c1", Name = "lento", Exe = Path.Combine(dir, "Lento.exe"), Args = "" } } });
        T("pasta em observacao: nao executa nem altera", m.Rpc("work.run", "ws", "aaaaaaaaaaaa", "cmd", "c1", "req", "req-0001").S("error") == "modo_observacao" && m.Rpc("work.run", "ws", "aaaaaaaaaaaa", "mode", "autonomo", "cmd", "c1", "req", "req-0002").S("error") == "modo_observacao"); T("pasta nao autorizada recusada", m.Rpc("work.read", "ws", "outra", "path", "a.txt").S("error") == "pasta_nao_autorizada"); T("sair da pasta recusado", m.Rpc("work.read", "ws", "aaaaaaaaaaaa", "path", "../saida.txt").S("error") == "fora_da_pasta_autorizada");
        Type[] ver = Perfil.Tipos(false), tst = Perfil.Tipos(true); Type[] controle = { typeof(WorkModule), typeof(FilesModule), typeof(ImagesModule), typeof(ChatModule) };
        T("somente visualizacao: comandos, arquivos, envio de imagens e IA nao sao carregados", !ver.Any(t => controle.Contains(t)) && ver.Contains(typeof(ScreenModule)) && ver.Length == 4);
        T("modo de teste: sem tela", !tst.Contains(typeof(ScreenModule)) && !tst.Any(t => controle.Contains(t)));
        T("modulos carregados nao recebem mouse nem teclado", ver.All(t => typeof(ILinkModule).IsAssignableFrom(t)) && !typeof(ScreenModule).GetMethods(System.Reflection.BindingFlags.Static | System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Public).Any(x => x.Name == "SendInput" || x.Name == "mouse_event" || x.Name == "keybd_event"));
    }

    static void Privacidade()
    {
        Mac m = mac; m.Open(); m.Rpc("ping"); string t = m.Rpc("diag.get").Text; T("privacidade: registro nao sai por padrao", !Privacy.ShareLog && t.Contains("desligado") && !t.Contains("Sessao aberta"), t.Length); T("privacidade: titulo do jogo nao sai por padrao", !Privacy.ShareTitle); Privacy.ShareLog = true; T("privacidade: ligar vale na hora e fica salvo", m.Rpc("diag.get").Text.Contains("Sessao aberta") && Privacy.ShareLog && !Privacy.ShareTitle); Privacy.ShareLog = false;
        m.Got.Clear(); m.Listen(); m.Rpc("metrics.sub", "on", true); Dictionary<string, object> x = m.Wait("metrics", 9000); T("metricas chegam", x != null, string.Join(" / ", Core.LogTail(4))); T("privacidade: mudanca auditada", File.ReadAllText(Audit.FilePath).Contains("privacidade: enviar registro"));
        Session s = Link.Sessions()[0]; List<SecItem> l = Security.Check(); T("central mostra quem esta conectado", l.Any(i => i.Title == "Conexões" && i.Detail.Contains("Mac de teste"))); T("central mostra recusas", l.Any(i => i.Title.StartsWith("Tentativas recusadas") && i.Level == 1)); Link.PairingEnabled = true; T("central avisa porta aberta", Security.Check().Any(i => i.Title.Contains("aceitando") && i.Level == 1)); Link.PairingEnabled = false;
    }

    static void Emergencia()
    {
        Mac m = mac; Workspace w = WorkStore.Find("aaaaaaaaaaaa"); w.Mode = WorkStore.Auto; WorkStore.Put(w); m.Open(); m.Got.Clear(); m.Listen(); m.Rpc("ping"); string job = null; m.Rpc("work.run", "ws", w.Id, "cmd", "c1", "req", "req-0003"); Dictionary<string, object> r = m.Wait("work.result", 8000); job = Core.Str(r, "job"); T("comando autorizado roda", job != null && Until(() => Slow() == 1), Core.Str(r, "error")); T("saida chega pelo canal criptografado", m.Wait("work.out", 5000) != null);
        // o mesmo Mac trava: abre outro canal e nunca le
        TcpClient stuck = m.Listen(true); Session s = Link.Sessions()[0]; Thread.Sleep(200); string big = new string('x', 60000); for (int i = 0; i < 60; i++) s.Push("work.out", Core.D("text", big)); Thread.Sleep(300);
        Stopwatch q = Stopwatch.StartNew(); Link.StopAll(); long ms = q.ElapsedMilliseconds; bool dead = Until(() => Slow() == 0, 3000); long all = q.ElapsedMilliseconds; T("PARAR TUDO com o Mac travado: rapido (" + ms + " ms)", ms < 1500, ms); T("PARAR TUDO encerra o comando (" + all + " ms)", dead && all < 3000, all); T("PARAR TUDO derruba as sessoes", Link.Sessions().Count == 0 && m.Rpc("ping").Code == 401); stuck.Close();
        T("parado: nao conecta, nao pareia", m.Open().Code == 423 && m.Begin(Nonce()).Code == 423 && m.Confirm().Code == 423); T("parado: central avisa", Security.Check().Any(i => i.Title == "Conexões interrompidas")); T("parado: porta para novos fechada", !Link.PairingEnabled);
        Link.Paused = false; Link.LoadBlocks(); T("continua parado depois de reiniciar", Link.Paused); string f = Path.Combine(Core.DataDir, "bloqueios.json"), was = File.ReadAllText(f); File.WriteAllText(f, "{meio"); Link.Paused = false; Link.LoadBlocks(); T("registro de bloqueio ilegivel: comeca parado", Link.Paused); File.WriteAllText(f, was); Link.LoadBlocks();
        Link.Hold(m.Id, true); Link.Resume(); T("retomar nao libera quem foi desconectado a parte", m.Open().Code == 423 && Link.IsHeld(m.Id)); Link.LoadBlocks(); T("bloqueio individual sobrevive ao reinicio", Link.IsHeld(m.Id) && !Link.Paused); Link.Hold(m.Id, false); T("permitir de novo conecta", m.Open().Code == 200 && m.Rpc("ping").Code == 200);
        Job j = new Job { Id = "x", Name = "x", Push = (a, b) => { }, Ended = () => { } }; j.Kill("antes"); bool no = false; try { j.Start(Path.Combine(dir, "Lento.exe"), "", dir); } catch (WorkError) { no = true; } T("parada pedida antes de comecar impede o comando", no && Slow() == 0);
        j = new Job { Id = "y", Name = "y", Push = (a, b) => { }, Ended = () => { } }; j.Start(Path.Combine(dir, "Lento.exe"), "filho", dir); T("comando com filho no mesmo grupo", Until(() => Slow() == 2)); j.Kill("teste"); T("encerrar leva o filho junto", Until(() => Slow() == 0, 3000), Slow());
        Mac n = Paired(); n.Open(); n.Rpc("ping"); Link.Forget(n.Id); T("remover aparelho corta e esquece", n.Rpc("ping").Code == 401 && n.Open().Code == 403);
    }

    static void Suspensao()
    {
        Mac m = mac; m.Open(); m.Got.Clear(); m.Listen(); m.Wait("hello"); F(typeof(Link), "wokeAt").SetValue(null, DateTime.MinValue); int awake = 0; Action h = () => awake++; Link.Awake += h; Link.Tidy(DateTime.UtcNow.AddMinutes(-5)); T("salto no relogio e tratado como suspensao", awake == 1); T("o Mac e avisado do motivo", Core.Str(m.Wait("session.bye"), "reason") == Link.Slept && Until(() => m.Ended)); T("volta sozinho com sessao nova", m.Open().Code == 200 && m.Rpc("ping").Code == 200);
        Link.Woke("repetido"); T("aviso repetido nao derruba de novo", awake == 1 && m.Rpc("ping").Code == 200); Link.Sleeping(); T("aviso de suspensao encerra na hora", Link.Sessions().Count == 0); Link.Tidy(DateTime.UtcNow.AddSeconds(-12)); T("pausa normal nao conta como suspensao", awake == 1); Link.Awake -= h;
        TcpListener l = (TcpListener)F(typeof(HttpServer), "listener").GetValue(srv); l.Stop(); T("porta perdida e reaberta", Until(() => m.Http("GET", "/hello").Code == 200, 8000)); l = (TcpListener)F(typeof(HttpServer), "listener").GetValue(srv); T("reabre so em 127.0.0.1", ((IPEndPoint)l.LocalEndpoint).Address.Equals(IPAddress.Loopback)); T("e reconecta", m.Open().Code == 200 && m.Rpc("ping").Code == 200);
    }

    static void Auditoria()
    {
        string f = Audit.FilePath; Audit.Add("t", "a", "1", true); Audit.Add("t", "a", "2", true); Audit.Add("t", "a", "3", true); T("auditoria integra", Audit.Verify() == null, Audit.Verify()); string all = File.ReadAllText(f), all2 = all.TrimEnd('\n'); int n = all2.Split('\n').Length;
        File.WriteAllText(f, string.Join("\n", all2.Split('\n').Take(n - 1).ToArray()) + "\n"); T("corte da ultima linha detectado", Audit.Verify() == n, Audit.Verify()); Audit.Reload(); Audit.Add("t", "a", "4", true); T("o corte continua visivel depois de novos registros", Audit.Verify() != null && File.ReadAllText(f).Contains("auditoria não confere"));
        File.WriteAllText(f, all); Audit.Reload(); string seal = Path.Combine(Core.DataDir, "auditoria.ponta"); File.Delete(seal); Audit.Add("t", "a", "5", true); T("volta a ficar integra", Audit.Verify() == null); File.AppendAllText(f, "{\"t\":\"2026-12"); Audit.Reload(); Audit.Add("t", "a", "6", true); T("linha pela metade (queda de energia) nao trava o registro", Audit.Verify() == null && Directory.GetFiles(Core.DataDir, "auditoria-fragmento-*").Length == 1, Audit.Verify());
        File.Delete(f); T("registro apagado detectado", Audit.Verify() != null); Audit.Reload(); Audit.Add("t", "a", "7", true); T("e continua visivel", Audit.Verify() != null);
    }

    static void Queda()
    {
        string root = WorkStore.Find("aaaaaaaaaaaa").Path, A = Path.Combine(root, "a.txt"), N = Path.Combine(root, "novo.txt"), hist = Path.Combine(Core.DataDir, "historico", "aaaaaaaaaaaa"); Mac m = mac; m.Open(); m.Got.Clear(); m.Listen();
        Func<string, string> change = rq => { string sha = m.Rpc("work.read", "ws", "aaaaaaaaaaaa", "path", "a.txt").S("sha"); m.Got.Clear(); m.Rpc("work.change", "ws", "aaaaaaaaaaaa", "req", rq, "ops", new object[] { Core.D("op", "write", "path", "a.txt", "text", "FICTICIO dois", "base", sha), Core.D("op", "write", "path", "novo.txt", "text", "novo") }); Dictionary<string, object> r = m.Wait("work.result", 8000); string info = Path.Combine(hist, Core.Str(r, "change") ?? "?", "info.json"); File.WriteAllText(info, File.ReadAllText(info).Replace("\"aplicada\"", "\"aplicando\"")); return info; };
        string i1 = change("req-0010"); T("alteracao feita", File.ReadAllText(A) == "FICTICIO dois"); new WorkModule(); T("queda no meio: volta ao original e guarda o desfeito", File.ReadAllText(A) == "FICTICIO um" && !File.Exists(N) && File.ReadAllText(i1).Contains("\"interrompida\"") && Directory.GetFiles(Path.GetDirectoryName(i1), "*.desfeito").Length == 2);
        string i2 = change("req-0011"); File.WriteAllText(A, "editado depois"); new WorkModule(); T("queda no meio: trabalho mais novo nao e tocado", File.ReadAllText(A) == "editado depois" && File.ReadAllText(i2).Contains("interrompida_conferir")); File.WriteAllText(A, "FICTICIO um");
        string p = Path.Combine(Core.DataDir, "x.bin"); Core.WriteAtomic(p, new byte[] { 1 }); File.WriteAllBytes(p + ".tmp", new byte[] { 9, 9 }); T("gravacao interrompida nao estraga o arquivo", File.ReadAllBytes(p)[0] == 1); Core.WriteAtomic(p, new byte[] { 2 }); T("e a proxima gravacao funciona", File.ReadAllBytes(p)[0] == 2 && !File.Exists(p + ".tmp"));
    }

    /// Valores para a pagina do Eclipse conferir com a criptografia do navegador: prova que os dois lados falam a mesma lingua.
    static void Vetores()
    {
        Mac a = new Mac(), b = new Mac(); ECParameters p = a.Me.Key.ExportParameters(true); Func<byte[], string> u = x => Convert.ToBase64String(x).TrimEnd('=').Replace('+', '-').Replace('/', '_'); byte[] k = LinkCrypto.SharedKey(b.Me, a.Pub); SessionKeys s = new SessionKeys(k, "nE", "nA");
        File.WriteAllText(Path.Combine(dir, "vetores.json"), Core.ToJson(Core.D("jwk", Core.D("kty", "EC", "crv", "P-256", "d", u(p.D), "x", u(p.Q.X), "y", u(p.Q.Y)), "pub", b.Pub, "k", Convert.ToBase64String(k), "words", LinkCrypto.VerifyWords(k, "nE", "nA"), "commit", LinkCrypto.Commit("nE", a.Pub), "apub", a.Pub, "hmac", LinkCrypto.HmacB64(k, "eclipse-session|id|nE|e"), "proof", s.Proof("events|sid|1"), "env", s.Seal("A", 7, "{\"t\":\"olá\"}"), "bin", Convert.ToBase64String(s.SealBin("F|1", LinkCrypto.Utf8("imagem"))))));
        T("vetores de compatibilidade gerados", true);
    }

    static void Telas()
    {
        string d = Path.Combine(dir, "imagens"); Directory.CreateDirectory(d); Application.EnableVisualStyles(); Link.PairingEnabled = true; Form[] f = { new MainForm(), new SecurityForm(() => { }), new ApprovalForm("Novo dispositivo quer se conectar", "ATENÇÃO: já existe um aparelho com esta identificação e a chave dele mudou.\n\n\"MacBook (Eclipse)\" (Mac) quer parear com este ROG Xbox Ally X pelo Eclipse Link.\n\nConfira se o Mac mostra as mesmas palavras abaixo.\nDepois de pareado, ele poderá ver CPU, RAM, bateria e se o jogo está aberto.\nTela, arquivos e comandos sempre dependem de autorização sua.", "Lua · Sol · Cometa", 60, null) }; string[] n = { "principal", "central", "pedido" };
        for (int i = 0; i < f.Length; i++) { f[i].ShowInTaskbar = false; f[i].Show(); Application.DoEvents(); using (Bitmap b = new Bitmap(f[i].Width, f[i].Height)) { f[i].DrawToBitmap(b, new Rectangle(0, 0, b.Width, b.Height)); b.Save(Path.Combine(d, n[i] + ".png")); } } T("janelas desenhadas", Directory.GetFiles(d, "*.png").Length == 3); // desenho dos proprios formularios, nao da tela
        Button yes = f[2].Controls.OfType<Button>().First(x => x.Text == "Permitir"); T("Permitir comeca travado", !yes.Enabled); Stopwatch q = Stopwatch.StartNew(); while (!yes.Enabled && q.ElapsedMilliseconds < 4000) { Application.DoEvents(); Thread.Sleep(20); } T("e libera em cerca de 1 segundo", yes.Enabled && q.ElapsedMilliseconds > 500, q.ElapsedMilliseconds);
    }
}
