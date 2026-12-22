// Eclipse Link - medidas reais do Minecraft.
// 1) MeterReceiver: FPS/TPS do mod "Eclipse Meter" (UDP so em 127.0.0.1).
// 2) GameLog: atrasos que o proprio jogo registra ("Can't keep up!"), sem precisar de mod.
// 3) MeterInstaller: copia/remove o mod, sempre por acao do usuario no Ally.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Management;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

namespace EclipseLink
{
    public static class MeterReceiver
    {
        public const int MeterPort = 8766;
        static readonly object gate = new object();
        static readonly List<Dictionary<string, object>> window = new List<Dictionary<string, object>>();
        static Dictionary<string, object> last;
        static DateTime lastAt = DateTime.MinValue;

        public static void Start()
        {
            Listen(IPAddress.Loopback);
            // o Java do Forge prefere IPv6: medidores ate a 1.1 enviavam para ::1. Os dois enderecos sao so deste computador.
            try { Listen(IPAddress.IPv6Loopback); } catch (SocketException e) { Core.Log("Medidor sem IPv6 local: " + e.Message); }
        }

        static void Listen(IPAddress ip)
        {
            UdpClient u = new UdpClient(new IPEndPoint(ip, MeterPort));
            new Thread(() =>
            {
                IPEndPoint from = new IPEndPoint(ip, 0);
                while (true)
                {
                    try
                    {
                        byte[] d = u.Receive(ref from);
                        if (d.Length > 4000) continue;
                        Dictionary<string, object> m = Core.FromJson(Encoding.UTF8.GetString(d));
                        if (Core.Num(m, "v", 0) != 1) continue;
                        lock (gate) { last = m; lastAt = DateTime.UtcNow; window.Add(m); if (window.Count > 30) window.RemoveAt(0); }
                    }
                    catch (SocketException) { }
                    catch (ArgumentException) { }
                    catch (InvalidOperationException) { }
                }
            }) { IsBackground = true, Name = "meter" }.Start();
        }

        static double? Val(Dictionary<string, object> m, string k, double max)
        {
            object v;
            if (!m.TryGetValue(k, out v) || v == null) return null;
            try { double x = Convert.ToDouble(v, System.Globalization.CultureInfo.InvariantCulture); return x >= 0 && x <= max ? (double?)x : null; } catch { return null; }
        }

        /// Resume tudo o que chegou desde a ultima chamada, sem perder picos. null = sem medidor ativo.
        public static Dictionary<string, object> Drain()
        {
            List<Dictionary<string, object>> w;
            lock (gate)
            {
                if (DateTime.UtcNow - lastAt > TimeSpan.FromSeconds(4)) { window.Clear(); return null; }
                w = window.Count > 0 ? window.ToList() : new List<Dictionary<string, object>> { last };
                window.Clear();
            }
            Func<string, double, List<double>> all = (k, max) => w.Select(m => Val(m, k, max)).Where(x => x.HasValue).Select(x => x.Value).ToList();
            List<double> fps = all("fps", 2000), low = all("fps_low1", 2000), fm = all("frame_max", 600000), tps = all("tps", 20), ms = all("mspt", 600000), mm = all("mspt_max", 600000), gc = all("gc_ms", 600000);
            Dictionary<string, object> l = w[w.Count - 1];
            List<double> p50 = all("frame_p50", 600000), p95 = all("frame_p95", 600000), p99 = all("frame_p99", 600000), o50 = all("frame_50", 100000), own = all("meter_us", 1e6);
            // culpado do pior segundo, nao do ultimo
            Dictionary<string, object> ws = w.Where(m => Core.Str(m, "stall_by") != null).OrderByDescending(m => Val(m, "frame_max", 600000) ?? 0).FirstOrDefault(), wt = w.Where(m => Core.Str(m, "tick_by") != null).OrderByDescending(m => Val(m, "mspt_max", 600000) ?? 0).FirstOrDefault();
            Func<List<double>, Func<List<double>, double>, object> f = (x, g) => x.Count == 0 ? null : (object)Math.Round(g(x), 1);
            Dictionary<string, object> res = Core.D("fps", f(fps, x => x.Average()), "fps_min", f(fps, x => x.Min()), "fps_low1", f(low, x => x.Min()), "frame_max", f(fm, x => x.Max()),
                "tps", tps.Count == 0 ? null : (object)tps[tps.Count - 1], "mspt", f(ms, x => x.Average()), "mspt_max", f(mm, x => x.Max()),
                "gc_ms", f(gc, x => x.Sum()), "heap_mb", Val(l, "heap_mb", 1e6), "heap_max_mb", Val(l, "heap_max_mb", 1e7), "secs", w.Count,
                "frame_p50", f(p50, x => x.Average()), "frame_p95", f(p95, x => x.Average()), "frame_p99", f(p99, x => x.Average()), "frame_50", f(o50, x => x.Sum()), "meter_us", f(own, x => x.Average()),
                "stall_by", Text(ws, "stall_by"), "stall_by_pct", ws == null ? null : Val(ws, "stall_by_pct", 100), "tick_by", Text(wt, "tick_by"), "tick_by_pct", wt == null ? null : Val(wt, "tick_by_pct", 100));
            foreach (string k in new[] { "rd", "sd", "cap", "w", "h", "chunks", "ents", "mods" }) res[k] = Val(l, k, 1e6);
            foreach (string k in new[] { "shader", "dim", "top" }) res[k] = Text(l, k);
            foreach (string k in new[] { "vsync", "paused" }) { object b; res[k] = l.TryGetValue(k, out b) && b is bool ? b : null; }
            return res;
        }

        static string Text(Dictionary<string, object> m, string k)
        {
            string s = m == null ? null : Core.Str(m, k);
            if (s == null) return null;
            return s.Length > 160 ? s.Substring(0, 160) : s;
        }
    }

    public sealed class GameLog
    {
        static readonly Regex behind = new Regex(@"Can't keep up!.*?Running (\d+)ms or (\d+) ticks behind", RegexOptions.Compiled);
        string path; long pos; int pid; DateTime nextTry;

        /// Linhas novas desde a ultima leitura: {behind_ms, ticks} somados, ou null.
        public Dictionary<string, object> Poll(int gamePid)
        {
            if (gamePid != pid) { pid = gamePid; path = null; nextTry = DateTime.MinValue; }
            if (pid == 0) return null;
            try
            {
                if (path == null)
                {
                    if (DateTime.UtcNow < nextTry) return null;
                    nextTry = DateTime.UtcNow.AddSeconds(30);
                    path = Find(pid);
                    if (path == null) return null;
                    pos = new FileInfo(path).Length; // so eventos novos
                    return null;
                }
                using (FileStream s = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
                {
                    if (s.Length < pos) pos = 0;
                    long n = Math.Min(s.Length - pos, 262144);
                    if (n <= 0) return null;
                    s.Position = s.Length - n;
                    byte[] b = new byte[n];
                    int got = s.Read(b, 0, b.Length);
                    int end = got; while (end > 0 && b[end - 1] != 10) end--; // so linhas completas
                    pos = s.Length - n + end;
                    long ms = 0, ticks = 0;
                    foreach (Match m in behind.Matches(Encoding.UTF8.GetString(b, 0, end))) { ms += long.Parse(m.Groups[1].Value); ticks += long.Parse(m.Groups[2].Value); }
                    return ticks == 0 ? null : Core.D("behind_ms", ms, "ticks", ticks);
                }
            }
            catch (IOException) { path = null; return null; }
            catch (UnauthorizedAccessException) { path = null; return null; }
        }

        static string Find(int pid)
        {
            using (ManagementObjectSearcher q = new ManagementObjectSearcher("SELECT CommandLine FROM Win32_Process WHERE ProcessId=" + pid))
                foreach (ManagementObject o in q.Get())
                {
                    Match m = Regex.Match(Convert.ToString(o["CommandLine"]) ?? "", "--gameDir(?:\\s+|=)(?:\"([^\"]+)\"|(\\S+))");
                    string dir = m.Success ? (m.Groups[1].Success ? m.Groups[1].Value : m.Groups[2].Value) : null;
                    if (dir == null) continue; // linha de comando pode conter tokens: nunca registrar
                    string f = Path.Combine(dir, "logs", "latest.log");
                    if (File.Exists(f)) return f;
                }
            return null;
        }
    }

    public static class MeterInstaller
    {
        public const string JarName = "eclipse-meter-forge-1.20.1.jar";

        /// Perfis do Modrinth cujo ultimo log mostra Forge 47.x para Minecraft 1.20.1.
        public static List<string> Profiles()
        {
            List<string> r = new List<string>();
            string root = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "ModrinthApp", "profiles");
            if (!Directory.Exists(root)) return r;
            foreach (string d in Directory.GetDirectories(root)) if (Compatible(d)) r.Add(d);
            return r;
        }

        public static bool Compatible(string dir)
        {
            if (!Directory.Exists(Path.Combine(dir, "mods"))) return false;
            try
            {
                string log = Path.Combine(dir, "logs", "latest.log");
                if (File.Exists(log))
                    using (StreamReader s = new StreamReader(new FileStream(log, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete)))
                        for (int i = 0; i < 60 && !s.EndOfStream; i++)
                        {
                            string l = s.ReadLine();
                            if (Regex.IsMatch(l, @"--fml\.forgeVersion,\s*47\.") && Regex.IsMatch(l, @"--fml\.mcVersion,\s*1\.20\.1")) return true;
                        }
            }
            catch (IOException) { }
            return false;
        }

        public static bool Installed(string dir) { return File.Exists(Path.Combine(dir, "mods", JarName)); }

        public static void Install(string dir)
        {
            using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream(JarName))
            {
                if (s == null) throw new InvalidOperationException("Medidor ausente neste executavel");
                using (FileStream o = new FileStream(Path.Combine(dir, "mods", JarName), FileMode.Create, FileAccess.Write)) s.CopyTo(o);
            }
            Core.Log("Eclipse Meter instalado em " + Path.GetFileName(dir) + "."); Audit.Note("Ally", "medidor instalado", dir, true);
        }

        public static void Remove(string dir)
        {
            File.Delete(Path.Combine(dir, "mods", JarName));
            Core.Log("Eclipse Meter removido de " + Path.GetFileName(dir) + "."); Audit.Note("Ally", "medidor removido", dir, true);
        }
    }
}
