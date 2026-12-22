// Eclipse Link - modulo de desempenho: CPU, RAM, GPU, bateria, temperatura (se o Windows permitir),
// deteccao do Minecraft e de travamentos. So amostra enquanto algum Mac estiver inscrito.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Management;
using System.Runtime.InteropServices;
using System.Threading;

namespace EclipseLink
{
    public sealed class GameInfo
    {
        public bool Running, Hung;
        public int Pid;
        public string Title;
        public long RamMb;
        public double Cpu;
    }

    public sealed class MetricsModule : ILinkModule
    {
        [StructLayout(LayoutKind.Sequential)] struct MEMSTATUS { public uint Length, Load; public ulong Total, Avail, PageTotal, PageAvail, VirtTotal, VirtAvail, Ext; }
        [StructLayout(LayoutKind.Sequential)] struct POWER { public byte AC, Flag, Percent, Saver; public int Life, FullLife; }
        [DllImport("kernel32.dll")] static extern bool GetSystemTimes(out long idle, out long kernel, out long user);
        [DllImport("kernel32.dll")] static extern bool GlobalMemoryStatusEx(ref MEMSTATUS m);
        [DllImport("kernel32.dll")] static extern bool GetSystemPowerStatus(out POWER p);
        [DllImport("user32.dll")] static extern bool IsHungAppWindow(IntPtr h);

        public string Prefix { get { return "metrics."; } }
        public static volatile GameInfo LastGame = new GameInfo();
        public static volatile bool GameMode;

        readonly HashSet<string> subscribers = new HashSet<string>();
        readonly object gate = new object();
        Thread worker;
        long pIdle, pKernel, pUser;
        int gameState; // 0 parado, 1 rodando, 2 travado
        TimeSpan lastGameCpu; DateTime lastGameAt; int lastGamePid;
        List<PerformanceCounter> gpuCounters; DateTime gpuRefreshed = DateTime.MinValue; bool gpuUnavailable;
        bool tempChecked; double? tempC; string tempNote = "Nao lido ainda";

        public object Handle(Session s, string type, Dictionary<string, object> msg)
        {
            if (type == "metrics.sub")
            {
                bool on = !"false".Equals(Core.Str(msg, "on"), StringComparison.OrdinalIgnoreCase);
                lock (gate)
                {
                    if (on) subscribers.Add(s.Sid); else subscribers.Remove(s.Sid);
                    if (on && (worker == null || !worker.IsAlive)) { worker = new Thread(Loop) { IsBackground = true, Name = "metrics", Priority = ThreadPriority.BelowNormal }; worker.Start(); }
                }
                return Core.D("ok", true);
            }
            return Core.D("ok", false, "error", "tipo_desconhecido");
        }

        public void SessionEnded(Session s) { lock (gate) subscribers.Remove(s.Sid); }

        void Loop()
        {
            GetSystemTimes(out pIdle, out pKernel, out pUser);
            while (true)
            {
                int interval = GameMode ? 5000 : 2000;
                Thread.Sleep(interval);
                List<Session> targets;
                lock (gate)
                {
                    HashSet<string> live = new HashSet<string>(Link.Sessions().Select(x => x.Sid));
                    subscribers.RemoveWhere(x => !live.Contains(x));
                    if (subscribers.Count == 0) { worker = null; return; }
                    targets = Link.Sessions().Where(x => subscribers.Contains(x.Sid)).ToList();
                }
                Dictionary<string, object> m = Sample(interval);
                foreach (Session s in targets) s.Push("metrics", new Dictionary<string, object>(m));
            }
        }

        public Dictionary<string, object> Sample(int interval)
        {
            long idle, kernel, user;
            GetSystemTimes(out idle, out kernel, out user);
            long total = (kernel - pKernel) + (user - pUser);
            double cpu = total > 0 ? 100.0 * (1 - (double)(idle - pIdle) / total) : 0;
            pIdle = idle; pKernel = kernel; pUser = user;
            MEMSTATUS mem = new MEMSTATUS(); mem.Length = (uint)Marshal.SizeOf(typeof(MEMSTATUS));
            GlobalMemoryStatusEx(ref mem);
            double ram = mem.Total > 0 ? 100.0 * (1 - (double)mem.Avail / mem.Total) : 0;
            POWER pw; object bat = null, charging = null;
            if (GetSystemPowerStatus(out pw) && pw.Percent <= 100) { bat = (int)pw.Percent; charging = pw.AC == 1; }
            GameInfo g = DetectGame();
            ReadTemperature();
            return Core.D("cpu", Math.Round(Math.Max(0, Math.Min(100, cpu)), 1), "ram", Math.Round(ram, 1),
                "ram_total_gb", Math.Round(mem.Total / 1073741824.0, 1), "gpu", Gpu(), "temp", tempC, "temp_note", tempNote,
                "bat", bat, "charging", charging, "mode", GameMode ? "jogo" : "normal", "interval", interval,
                "game", g.Running ? (object)Core.D("title", g.Title, "pid", g.Pid, "ram_mb", g.RamMb, "cpu", g.Cpu, "hung", g.Hung) : null);
        }

        object Gpu()
        {
            if (gpuUnavailable) return null;
            try
            {
                if (gpuCounters == null || DateTime.UtcNow - gpuRefreshed > TimeSpan.FromSeconds(30))
                {
                    if (gpuCounters != null) foreach (PerformanceCounter c in gpuCounters) c.Dispose();
                    PerformanceCounterCategory cat = new PerformanceCounterCategory("GPU Engine");
                    gpuCounters = cat.GetInstanceNames().Where(n => n.EndsWith("engtype_3D", StringComparison.Ordinal))
                        .Select(n => new PerformanceCounter("GPU Engine", "Utilization Percentage", n, true)).ToList();
                    foreach (PerformanceCounter c in gpuCounters) c.NextValue();
                    gpuRefreshed = DateTime.UtcNow;
                    return null; // primeira leitura de contador e sempre 0
                }
                double sum = 0;
                foreach (PerformanceCounter c in gpuCounters) try { sum += c.NextValue(); } catch { }
                return Math.Round(Math.Min(100, sum), 1);
            }
            catch (Exception e) { gpuUnavailable = true; Core.Log("GPU indisponivel: " + e.Message); return null; }
        }

        void ReadTemperature()
        {
            if (tempChecked) return;
            tempChecked = true;
            try
            {
                using (ManagementObjectSearcher q = new ManagementObjectSearcher(@"root\WMI", "SELECT CurrentTemperature FROM MSAcpi_ThermalZoneTemperature"))
                    foreach (ManagementObject o in q.Get())
                    {
                        double c = (Convert.ToDouble(o["CurrentTemperature"]) - 2732) / 10.0;
                        if (c > 0 && c < 120) { tempC = c; tempNote = "Zona termica ACPI (lida uma vez)"; return; }
                    }
                tempNote = "O firmware nao expoe temperatura ao Windows";
            }
            catch (ManagementException e) { tempNote = e.ErrorCode == ManagementStatus.AccessDenied ? "Requer executar o Astral como administrador" : "Indisponivel neste aparelho"; }
            catch (Exception) { tempNote = "Indisponivel neste aparelho"; }
        }

        GameInfo DetectGame()
        {
            GameInfo g = new GameInfo();
            Process found = null;
            foreach (string name in new[] { "javaw", "java" })
                foreach (Process p in Process.GetProcessesByName(name))
                {
                    string title = "";
                    try { title = p.MainWindowTitle ?? ""; } catch { }
                    if (found == null && title.IndexOf("Minecraft", StringComparison.OrdinalIgnoreCase) >= 0) { found = p; g.Title = title; continue; }
                    p.Dispose();
                }
            if (found != null)
            {
                using (found)
                {
                    g.Running = true; g.Pid = found.Id;
                    try { g.RamMb = found.WorkingSet64 / 1048576; } catch { }
                    try { g.Hung = found.MainWindowHandle != IntPtr.Zero && IsHungAppWindow(found.MainWindowHandle); } catch { }
                    try
                    {
                        TimeSpan cpuT = found.TotalProcessorTime; DateTime now = DateTime.UtcNow;
                        if (lastGamePid == g.Pid && now > lastGameAt)
                            g.Cpu = Math.Round(100.0 * (cpuT - lastGameCpu).TotalMilliseconds / ((now - lastGameAt).TotalMilliseconds * Environment.ProcessorCount), 1);
                        lastGameCpu = cpuT; lastGameAt = now; lastGamePid = g.Pid;
                    }
                    catch { }
                }
            }
            int state = !g.Running ? 0 : g.Hung ? 2 : 1;
            if (state != gameState)
            {
                string ev = state == 0 ? "stopped" : state == 2 ? "hung" : gameState == 2 ? "recovered" : "started";
                gameState = state;
                Core.Log("Minecraft: " + ev);
                foreach (Session s in Link.Sessions()) s.Push("game", Core.D("state", ev, "title", g.Title, "pid", g.Pid));
            }
            GameMode = g.Running;
            LastGame = g;
            return g;
        }
    }

    /// Relatorio de diagnostico enviado ao Mac sob pedido de uma sessao autenticada.
    public sealed class DiagModule : ILinkModule
    {
        public string Prefix { get { return "diag."; } }
        public void SessionEnded(Session s) { }
        public object Handle(Session s, string type, Dictionary<string, object> msg)
        {
            if (type != "diag.get") return Core.D("ok", false, "error", "tipo_desconhecido");
            GameInfo g = MetricsModule.LastGame;
            return Core.D("ok", true, "report", Core.D(
                "astral", Core.Version, "proto", Core.Proto, "device", Link.DeviceName, "type", Link.DeviceType,
                "os", Environment.OSVersion.VersionString, "cpus", Environment.ProcessorCount,
                "uptime_min", (long)(Environment.TickCount / 60000), "astral_uptime_min", (long)(DateTime.Now - Process.GetCurrentProcess().StartTime).TotalMinutes,
                "game_mode", MetricsModule.GameMode, "game", g.Running ? g.Title : null,
                "trusted", Trust.All().Count, "sessions", Link.Sessions().Count,
                "ip", Mdns.CurrentIp() == null ? null : Mdns.CurrentIp().ToString(),
                "log", Core.LogTail(60)));
        }
    }
}
