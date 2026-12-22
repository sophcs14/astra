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
        readonly GpuReader gpu = new GpuReader();
        TimeSpan ownCpu; DateTime ownAt; string lastError;
        public static volatile int LastCpu;
        readonly GameLog gameLog = new GameLog();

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
            try { gpu.Reset(); gpu.Sample(0); } catch (Exception e) { Core.Log("Contadores de GPU indisponiveis: " + e.Message); }
            using (Process me = Process.GetCurrentProcess()) { ownCpu = me.TotalProcessorTime; ownAt = DateTime.UtcNow; }
            while (true)
            {
                int interval = GameMode ? 3000 : 2000;
                Thread.Sleep(interval);
                List<Session> targets;
                lock (gate)
                {
                    HashSet<string> live = new HashSet<string>(Link.Sessions().Select(x => x.Sid));
                    subscribers.RemoveWhere(x => !live.Contains(x));
                    if (subscribers.Count == 0) { worker = null; return; }
                    targets = Link.Sessions().Where(x => subscribers.Contains(x.Sid)).ToList();
                }
                Dictionary<string, object> m;
                try { m = Sample(interval); } catch (Exception e) { if (e.Message != lastError) { lastError = e.Message; Core.Log("Leitura de metricas falhou: " + e.Message); } continue; } // uma leitura ruim nao derruba o Astral
                foreach (Session s in targets) s.Push("metrics", new Dictionary<string, object>(m));
            }
        }

        public Dictionary<string, object> Sample(int interval)
        {
            Stopwatch cost = Stopwatch.StartNew();
            long idle, kernel, user;
            GetSystemTimes(out idle, out kernel, out user);
            long total = (kernel - pKernel) + (user - pUser);
            double cpu = total > 0 ? 100.0 * (1 - (double)(idle - pIdle) / total) : 0;
            pIdle = idle; pKernel = kernel; pUser = user;
            LastCpu = (int)cpu;
            MEMSTATUS mem = new MEMSTATUS(); mem.Length = (uint)Marshal.SizeOf(typeof(MEMSTATUS));
            GlobalMemoryStatusEx(ref mem);
            double ram = mem.Total > 0 ? 100.0 * (1 - (double)mem.Avail / mem.Total) : 0;
            POWER pw; object bat = null, charging = null;
            if (GetSystemPowerStatus(out pw) && pw.Percent <= 100) { bat = (int)pw.Percent; charging = pw.AC == 1; }
            GameInfo g = DetectGame();
            gpu.Sample(g.Running ? g.Pid : 0);
            // impacto do proprio Astral, medido do mesmo jeito que o do jogo
            object self;
            using (Process me = Process.GetCurrentProcess())
            {
                TimeSpan c = me.TotalProcessorTime; DateTime now = DateTime.UtcNow;
                self = Core.D("cpu", Math.Round(100.0 * (c - ownCpu).TotalMilliseconds / Math.Max(1, (now - ownAt).TotalMilliseconds * Environment.ProcessorCount), 2), "ram_mb", me.WorkingSet64 / 1048576, "screen", ScreenModule.Active);
                ownCpu = c; ownAt = now;
            }
            Dictionary<string, object> r = Core.D("meter", MeterReceiver.Drain(), "behind", gameLog.Poll(g.Running ? g.Pid : 0), "cpu", Math.Round(Math.Max(0, Math.Min(100, cpu)), 1), "ram", Math.Round(ram, 1),
                "ram_total_gb", Math.Round(mem.Total / 1073741824.0, 1), "gpu", gpu.Gpu, "temp", gpu.Temp, "temp_note", gpu.Temp == null ? "indisponível neste aparelho" : "zona térmica mais quente",
                "vram", gpu.VramMb, "vram_total", GpuReader.VramTotalMb, "vram_shared", gpu.SharedMb, "self", self,
                "bat", bat, "charging", charging, "mode", GameMode ? "jogo" : "normal", "interval", interval,
                "game", g.Running ? (object)Core.D("title", Privacy.ShareTitle ? g.Title : null, "pid", g.Pid, "ram_mb", g.RamMb, "cpu", g.Cpu, "hung", g.Hung, "gpu", gpu.GameGpu, "vram_mb", gpu.GameVramMb) : null);
            r["sample_ms"] = Math.Round(cost.Elapsed.TotalMilliseconds, 1);
            return r;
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
                foreach (Session s in Link.Sessions()) s.Push("game", Core.D("state", ev, "title", Privacy.ShareTitle ? g.Title : null, "pid", g.Pid));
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
                "game_mode", MetricsModule.GameMode, "game", g.Running ? (Privacy.ShareTitle ? g.Title : "Minecraft") : null,
                "trusted", Trust.All().Count, "sessions", Link.Sessions().Count,
                "ip", Mdns.CurrentIp() == null ? null : Mdns.CurrentIp().ToString(),
                "log", Privacy.ShareLog ? Core.LogTail(60) : new[] { "O envio do registro está desligado na Central de segurança do Astral." }));
        }
    }
}
