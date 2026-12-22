// Roda dentro do mesmo AppContainer do Astral. "sonda" confere o isolamento perguntando ao Windows; "cliente" faz os pedidos da fase 1.
// So usa 127.0.0.1. Nao tenta alcancar a rede local nem a internet, nem para provar que estao bloqueadas.
using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

static class ClienteIsolado
{
    [DllImport("advapi32.dll", SetLastError = true)] static extern bool GetTokenInformation(IntPtr t, int cls, IntPtr buf, int len, out int need);
    [DllImport("user32.dll")] static extern IntPtr GetThreadDesktop(uint id);
    [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool GetUserObjectInformation(IntPtr h, int i, StringBuilder s, int len, out int need);
    static readonly StringBuilder o = new StringBuilder(); static int falhas;
    static void T(string n, bool ok, object x) { if (!ok) falhas++; o.Append(ok ? "PASSOU " : "FALHOU ").Append(n); if (!ok) o.Append(" -> ").Append(x); o.Append("\r\n"); }

    static int Main(string[] a)
    {
        string dir = AppDomain.CurrentDomain.BaseDirectory;
        try { if (a.Length > 1 && a[0] == "sonda") Sonda(dir, a[1]); else if (a.Length > 0 && a[0] == "cliente") Cliente(dir); else if (a.Length > 0) return 0; else return 2; }
        catch (Exception e) { T("execucao", false, e.GetType().Name + ": " + e.Message); }
        File.WriteAllText(Path.Combine(dir, "saida.txt"), o.ToString(), new UTF8Encoding(false)); return falhas == 0 ? 0 : 1;
    }

    static byte[] Token(int cls)
    {
        int n; IntPtr t = System.Security.Principal.WindowsIdentity.GetCurrent().Token; GetTokenInformation(t, cls, IntPtr.Zero, 0, out n); IntPtr p = Marshal.AllocHGlobal(Math.Max(n, 8));
        try { if (!GetTokenInformation(t, cls, p, n, out n)) throw new System.ComponentModel.Win32Exception(); byte[] b = new byte[n]; Marshal.Copy(p, b, 0, n); return b; } finally { Marshal.FreeHGlobal(p); }
    }
    static bool Negado(Action f, out string x) { try { f(); x = "permitido"; return false; } catch (UnauthorizedAccessException) { x = null; return true; } catch (Exception e) { x = e.GetType().Name + ": " + e.Message; return false; } }

    static void Sonda(string dir, string area)
    {
        string x; int n;
        T("o Windows confirma: dentro de um AppContainer", BitConverter.ToInt32(Token(29), 0) == 1, "nao isolado"); // TokenIsAppContainer
        T("nenhuma capacidade (sem internet e sem rede local)", BitConverter.ToInt32(Token(30), 0) == 0, "tem capacidades"); // TokenCapabilities
        T("sem elevacao de administrador", BitConverter.ToInt32(Token(20), 0) == 0, "elevado"); // TokenElevation
        StringBuilder s = new StringBuilder(256); GetUserObjectInformation(GetThreadDesktop(GetCurrentThreadId()), 2, s, 512, out n); T("area de trabalho separada da sua", s.ToString() == area, s);
        // so arquivos ficticios, criados pelo roteiro: um dentro da pasta liberada, outro em uma pasta vizinha nao liberada
        string fora = Path.GetFullPath(Path.Combine(dir, "..", "isolado-ficticio"));
        T("le o arquivo ficticio de dentro", File.ReadAllText(Path.Combine(dir, "ficticio.txt")).Contains("FICTICIO"), "conteudo diferente");
        T("nao le o arquivo ficticio de fora", Negado(() => File.ReadAllBytes(Path.Combine(fora, "ficticio.txt")), out x), x);
        T("nao lista a pasta ficticia de fora", Negado(() => Directory.GetFileSystemEntries(fora), out x), x);
        T("nao grava na pasta ficticia de fora", Negado(() => File.WriteAllText(Path.Combine(fora, "gravado.txt"), "FICTICIO"), out x), x);
        bool abriu = false; string pq = ""; try { using (Process p = Process.Start(new ProcessStartInfo(Path.Combine(dir, "ClienteIsolado.exe"), "nada") { UseShellExecute = false })) abriu = p != null; } catch (Exception e) { pq = e.Message; } T("nao consegue abrir outro programa", !abriu, "abriu " + pq);
        TcpListener l = new TcpListener(IPAddress.Loopback, 0); l.Start(); bool ok = false; string er = ""; try { using (TcpClient c = new TcpClient()) { ok = c.ConnectAsync(IPAddress.Loopback, ((IPEndPoint)l.LocalEndpoint).Port).Wait(4000) && c.Connected; } } catch (Exception e) { er = e.GetBaseException().Message; } l.Stop();
        T("localhost funciona dentro do isolamento", ok, er);
    }

    struct Resp { public int C; public string T, Cors; }
    static Resp Pede(string m, string u, string body = null, string origem = null)
    {
        try
        {
            using (TcpClient c = new TcpClient())
            {
                if (!c.ConnectAsync(IPAddress.Loopback, 8765).Wait(4000)) return new Resp { T = "sem resposta" };
                NetworkStream s = c.GetStream(); s.ReadTimeout = s.WriteTimeout = 8000; byte[] b = Encoding.UTF8.GetBytes(body ?? "");
                byte[] h = Encoding.ASCII.GetBytes(m + " " + u + " HTTP/1.1\r\nHost: 127.0.0.1:8765\r\n" + (origem == null ? "" : "Origin: " + origem + "\r\n") + "Content-Length: " + b.Length + "\r\nConnection: close\r\n\r\n");
                s.Write(h, 0, h.Length); try { s.Write(b, 0, b.Length); } catch (IOException) { }
                string t; using (StreamReader r = new StreamReader(s, Encoding.UTF8)) { StringBuilder z = new StringBuilder(); char[] k = new char[4096]; int n; try { while ((n = r.Read(k, 0, k.Length)) > 0) z.Append(k, 0, n); } catch (IOException) { } t = z.ToString(); }
                Match q = Regex.Match(t, @"^HTTP/1\.1 (\d{3})"), g = Regex.Match(t, @"(?i)\r\nAccess-Control-Allow-Origin: ([^\r]+)"); int i = t.IndexOf("\r\n\r\n", StringComparison.Ordinal);
                return new Resp { C = q.Success ? int.Parse(q.Groups[1].Value) : 0, T = i < 0 ? t : t.Substring(i + 4), Cors = g.Success ? g.Groups[1].Value : null };
            }
        }
        catch (Exception e) { return new Resp { T = e.GetBaseException().Message }; }
    }

    static void Cliente(string dir)
    {
        Stopwatch sw = Stopwatch.StartNew(); Resp r = new Resp(); while (sw.ElapsedMilliseconds < 25000 && (r = Pede("GET", "/hello")).C == 0) Thread.Sleep(250);
        T("Astral responde em 127.0.0.1", r.C == 200 && r.T.Contains("\"app\":\"Astral\""), r.C + " " + r.T); if (r.C == 0) return;
        string n = "0123456789abcdef0123456789abcdef"; Func<string, string[]> marcas = t => Regex.Matches(Regex.Match(t, "\"tags\":\\[([^\\]]*)\\]").Groups[1].Value, "\"[^\"]+\"").Cast<Match>().Select(m => m.Value).ToArray();
        string[] a = marcas(Pede("GET", "/hello?n=" + n).T), b = marcas(Pede("GET", "/hello?n=" + n).T); T("quatro marcas, sem repeticao entre consultas", a.Length == 4 && b.Length == 4 && !a.Intersect(b).Any(), a.Length + "/" + b.Length);
        r = Pede("GET", "/hello", null, "http://site-qualquer.example"); T("pagina de outro site recusada", r.C == 403, r.C);
        r = Pede("GET", "/hello", null, "http://127.0.0.1:8735"); T("pagina do Eclipse aceita", r.C == 200 && r.Cors == "http://127.0.0.1:8735", r.C + " " + r.Cors);
        r = Pede("POST", "/session", "{\"id\":\"desconhecido1\",\"n\":\"AAAAAAAAAAAAAAAAAAAAAA==\"}"); T("sessao de aparelho nao pareado recusada", r.C == 403, r.C);
        r = Pede("POST", "/rpc?sid=x", "{}"); T("pedido sem sessao recusado", r.C == 401, r.C);
        foreach (string u in new[] { "/events?sid=x&p=y", "/frame?sid=x&n=1&r=1&p=y", "/blob?sid=x&id=1&p=y" }) { r = Pede("GET", u); T(u.Split('?')[0] + " sem sessao recusado", r.C == 401, r.C); }
        r = Pede("POST", "/pair", "{\"id\":\"desconhecido1\",\"pub\":\"x\",\"n\":\"y\",\"name\":\"teste\"}"); T("pareamento sem o primeiro passo recusado", r.C == 400 && r.T.Contains("compromisso_invalido"), r.C + " " + r.T);
        r = Pede("POST", "/pair/confirm", "{\"id\":\"desconhecido1\",\"mac\":\"x\"}"); T("confirmacao de desconhecido recusada", r.C == 404, r.C);
        int[] v = Enumerable.Range(0, 11).Select(i => Pede("POST", "/pair/begin", "{\"id\":\"desconhecido1\",\"pub\":\"x\",\"commit\":\"" + new string('A', 44) + "\"}").C).ToArray(); T("limite de 10 tentativas por minuto", v.Take(10).All(i => i == 200) && v[10] == 429, string.Join(",", v));
        // recusa sem ler o corpo: o Windows pode derrubar a conexao antes de a resposta chegar, o que tambem e recusa
        r = Pede("POST", "/session", new string('x', 17000)); T("corpo grande sem autenticacao recusado", r.C == 413 || r.C == 0, r.C + " " + r.T); r = Pede("GET", "/hello"); T("continua respondendo depois das recusas", r.C == 200, r.C + " " + r.T);
        string log = Path.Combine(dir, "dados-teste", "astral.log"); string tx = ""; if (File.Exists(log)) using (StreamReader f = new StreamReader(new FileStream(log, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))) tx = f.ReadToEnd(); T("registro confirma o modo de teste", tx.Contains("MODO DE TESTE"), "ausente");
        Thread.Sleep(1500); // tempo para a conferencia de portas feita de fora
    }
}
