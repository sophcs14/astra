// Eclipse Link - provedor de conversa configurado no Ally e analise de processos autorizados.
using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Threading;

namespace EclipseLink
{
    /// Conversa por API compativel com OpenAI. A chave fica no Ally; so texto e enviado, nunca a imagem da tela.
    public sealed class ChatModule : ILinkModule, IRevocable
    {
        public string Prefix { get { return "ai."; } }
        static string FilePath { get { return Path.Combine(Core.DataDir, "conversa.bin"); } }
        int busy, epoch;
        public void SessionEnded(Session s) { }
        public void Revoke(string id) { Interlocked.Increment(ref epoch); ImagesModule.AbortLive(); }

        public static ImageConfig Load()
        {
            try { return File.Exists(FilePath) ? Core.NewJson().Deserialize<ImageConfig>(Encoding.UTF8.GetString(ProtectedData.Unprotect(File.ReadAllBytes(FilePath), null, DataProtectionScope.CurrentUser))) : null; }
            catch (Exception e) { Core.Log("Provedor de conversa ilegivel: " + e.Message); return null; }
        }
        public static void Save(ImageConfig c)
        {
            if (c == null) File.Delete(FilePath); else File.WriteAllBytes(FilePath, ProtectedData.Protect(LinkCrypto.Utf8(Core.ToJson(c)), null, DataProtectionScope.CurrentUser));
            Audit.Add("Ally", "provedor de conversa", c == null ? "removido" : new Uri(c.Url).Host + " | " + c.Model, true);
        }

        public object Handle(Session s, string type, Dictionary<string, object> m)
        {
            ImageConfig c = Load();
            if (type == "ai.status") return c == null ? Core.D("ok", true, "configured", false) : Core.D("ok", true, "configured", true, "host", new Uri(c.Url).Host, "model", c.Model);
            if (type != "ai.chat") return Core.D("ok", false, "error", "tipo_desconhecido");
            if (c == null) return Core.D("ok", false, "error", "sem_provedor");
            object raw; m.TryGetValue("messages", out raw); IList l = raw as IList; List<object> msgs = new List<object>(); int size = 0;
            if (l != null) foreach (object o in l)
            {
                Dictionary<string, object> d = o as Dictionary<string, object>; string role = Core.Str(d, "role"), text = Core.Str(d, "content");
                if (text == null || (role != "system" && role != "user" && role != "assistant")) return Core.D("ok", false, "error", "mensagem_invalida");
                size += text.Length; msgs.Add(Core.D("role", role, "content", text));
            }
            if (msgs.Count == 0 || msgs.Count > 60 || size > 400000) return Core.D("ok", false, "error", "mensagem_invalida");
            if (busy != 0) return Core.D("ok", false, "error", "resposta_em_andamento");
            Audit.Add(s.Device.Name, "envio externo: conversa", new Uri(c.Url).Host + " | " + c.Model + " | " + size + " caracteres", true); // sem registro, sem envio
            if (Interlocked.CompareExchange(ref busy, 1, 0) != 0) return Core.D("ok", false, "error", "resposta_em_andamento");
            string id = LinkCrypto.Hex(LinkCrypto.Random(8)); int ep = epoch; bool json = "true".Equals(Core.Str(m, "json"), StringComparison.OrdinalIgnoreCase);
            new Thread(() =>
            {
                Dictionary<string, object> r;
                try
                {
                    Dictionary<string, object> q = Core.D("model", c.Model, "messages", msgs.ToArray()); if (json) q["response_format"] = Core.D("type", "json_object");
                    Dictionary<string, object> a = ImagesModule.Post(c.Url.TrimEnd('/') + "/chat/completions", c.Key, q);
                    IList ch = a.ContainsKey("choices") ? a["choices"] as IList : null; Dictionary<string, object> f = ch == null || ch.Count == 0 ? null : ch[0] as Dictionary<string, object>, msg = f != null && f.ContainsKey("message") ? f["message"] as Dictionary<string, object> : null;
                    string t = Core.Str(msg, "content"); r = t == null ? Core.D("ok", false, "error", "resposta vazia") : Core.D("ok", true, "text", t);
                }
                catch (Exception e) { r = Core.D("ok", false, "error", e.Message); }
                finally { Interlocked.Exchange(ref busy, 0); }
                if (ep != epoch) return;
                r["id"] = id; s.Push("ai.done", r);
            }) { IsBackground = true, Name = "chat" }.Start();
            return Core.D("ok", true, "id", id, "host", new Uri(c.Url).Host);
        }
    }

    /// Lista e acompanha processos. Ver os aplicativos abertos exige aprovacao no Ally, uma vez por conexao.
    public sealed class ProcModule : ILinkModule, IRevocable
    {
        [StructLayout(LayoutKind.Sequential)] struct COUNTERS { public uint cb, Faults; public UIntPtr PeakWs, Ws, a, b, c, d, Pagefile, PeakPagefile; }
        public string Prefix { get { return "proc."; } }
        readonly object gate = new object(); readonly HashSet<string> allowed = new HashSet<string>();
        readonly Dictionary<string, HashSet<int>> watch = new Dictionary<string, HashSet<int>>(); Thread worker; int asking;

        public void SessionEnded(Session s) { lock (gate) { allowed.Remove(s.Sid); watch.Remove(s.Sid); } }
        public void Revoke(string id) { lock (gate) foreach (Session s in Link.Sessions()) if (id == null || s.Device.Id == id) { allowed.Remove(s.Sid); watch.Remove(s.Sid); } }

        public object Handle(Session s, string type, Dictionary<string, object> m)
        {
            bool ok; lock (gate) ok = allowed.Contains(s.Sid);
            if (type == "proc.request")
            {
                if (ok) return Core.D("ok", true, "state", "granted");
                if (Interlocked.CompareExchange(ref asking, 1, 0) != 0) return Core.D("ok", false, "error", "pedido_em_andamento");
                ThreadPool.QueueUserWorkItem(_ =>
                {
                    bool yes = false;
                    try { yes = Link.Ask("Ver os aplicativos abertos?", "\"" + s.Device.Name + "\" quer ver o nome dos programas abertos e o consumo deles, para o laboratório de desempenho.\n\nNão dá acesso ao conteúdo. Vale para esta conexão.", null, 60) && !s.Closed && !Link.Paused; if (yes) lock (gate) allowed.Add(s.Sid); Audit.Add(s.Device.Name, "ver aplicativos", "", yes); }
                    catch (Exception e) { yes = false; lock (gate) allowed.Remove(s.Sid); Core.Log("Pedido falhou: " + e.Message); }
                    finally { Interlocked.Exchange(ref asking, 0); }
                    s.Push("proc.state", Core.D("state", yes ? "granted" : "denied"));
                });
                return Core.D("ok", true, "state", "asking");
            }
            if (!ok) return Core.D("ok", false, "error", "nao_autorizado");
            if (type == "proc.list")
            {
                List<Dictionary<string, object>> l = new List<Dictionary<string, object>>();
                foreach (Process p in Process.GetProcesses()) using (p) try { if (p.SessionId == 0 || p.WorkingSet64 < 20 << 20) continue; l.Add(Core.D("pid", p.Id, "name", p.ProcessName, "window", p.MainWindowHandle != IntPtr.Zero, "ram_mb", p.WorkingSet64 >> 20)); } catch (Exception) { }
                return Core.D("ok", true, "items", l.OrderByDescending(x => (bool)x["window"]).ThenByDescending(x => (long)x["ram_mb"]).Take(60).ToArray());
            }
            if (type == "proc.watch")
            {
                object raw; m.TryGetValue("pids", out raw); IList a = raw as IList; HashSet<int> set = new HashSet<int>();
                if (a != null) foreach (object o in a) { int n; if (int.TryParse(Convert.ToString(o), out n) && n > 4 && set.Count < 5) set.Add(n); }
                lock (gate) { if (set.Count == 0) watch.Remove(s.Sid); else watch[s.Sid] = set; if (set.Count > 0 && worker == null) { worker = new Thread(Loop) { IsBackground = true, Name = "proc" }; worker.Start(); } }
                return Core.D("ok", true, "count", set.Count);
            }
            return Core.D("ok", false, "error", "tipo_desconhecido");
        }

        void Loop()
        {
            Dictionary<int, KeyValuePair<TimeSpan, DateTime>> last = new Dictionary<int, KeyValuePair<TimeSpan, DateTime>>();
            while (true)
            {
                Dictionary<string, int[]> w; lock (gate) { if (watch.Count == 0) { worker = null; return; } w = watch.ToDictionary(x => x.Key, x => x.Value.ToArray()); }
                Dictionary<int, Dictionary<string, object>> got = new Dictionary<int, Dictionary<string, object>>();
                foreach (int pid in w.Values.SelectMany(x => x).Distinct())
                {
                    try
                    {
                        using (Process p = Process.GetProcessById(pid))
                        {
                            Dictionary<string, object> d = Core.D("pid", pid, "name", p.ProcessName, "ws_mb", Math.Round(p.WorkingSet64 / 1048576.0, 1), "private_mb", Math.Round(p.PrivateMemorySize64 / 1048576.0, 1), "threads", p.Threads.Count, "cpu", null, "handles", null);
                            try { d["handles"] = p.HandleCount; TimeSpan c = p.TotalProcessorTime; DateTime n = DateTime.UtcNow; KeyValuePair<TimeSpan, DateTime> o; if (last.TryGetValue(pid, out o)) d["cpu"] = Math.Round(100 * (c - o.Key).TotalMilliseconds / Math.Max(1, (n - o.Value).TotalMilliseconds * Environment.ProcessorCount), 1); last[pid] = new KeyValuePair<TimeSpan, DateTime>(c, n); } catch (System.ComponentModel.Win32Exception) { } // protegido pelo Windows: fica sem CPU, nunca com valor inventado
                            got[pid] = d;
                        }
                    }
                    catch (ArgumentException) { got[pid] = Core.D("pid", pid, "gone", true); last.Remove(pid); }
                    catch (InvalidOperationException) { got[pid] = Core.D("pid", pid, "gone", true); last.Remove(pid); }
                }
                foreach (Session s in Link.Sessions()) { int[] pids; if (w.TryGetValue(s.Sid, out pids)) s.Push("proc", Core.D("items", pids.Where(got.ContainsKey).Select(x => got[x]).ToArray())); }
                Thread.Sleep(3000);
            }
        }
    }
}
