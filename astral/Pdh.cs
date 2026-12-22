// Eclipse Link - contadores do Windows por PDH: uma unica coleta para GPU, VRAM e temperatura.
// Substitui PerformanceCounter, que refaz a consulta inteira para cada instancia.
using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.InteropServices;
using Microsoft.Win32;

namespace EclipseLink
{
    public sealed class Pdh : IDisposable
    {
        [DllImport("pdh.dll", CharSet = CharSet.Unicode)] static extern uint PdhOpenQuery(string src, IntPtr user, out IntPtr q);
        [DllImport("pdh.dll", CharSet = CharSet.Unicode)] static extern uint PdhAddEnglishCounter(IntPtr q, string path, IntPtr user, out IntPtr c);
        [DllImport("pdh.dll")] static extern uint PdhCollectQueryData(IntPtr q);
        [DllImport("pdh.dll")] static extern uint PdhCloseQuery(IntPtr q);
        [DllImport("pdh.dll", CharSet = CharSet.Unicode, EntryPoint = "PdhGetFormattedCounterArrayW")] static extern uint GetArray(IntPtr c, uint fmt, ref uint size, out uint count, IntPtr buf);

        readonly IntPtr query;
        readonly Dictionary<string, IntPtr> counters = new Dictionary<string, IntPtr>();

        public Pdh() { if (PdhOpenQuery(null, IntPtr.Zero, out query) != 0) throw new InvalidOperationException("PDH indisponivel"); }

        public bool Add(string key, string path) { IntPtr c; if (PdhAddEnglishCounter(query, path, IntPtr.Zero, out c) != 0) return false; counters[key] = c; return true; }
        public bool Collect() { return PdhCollectQueryData(query) == 0; }

        /// Pares (instancia, valor) validos da ultima coleta. null = contador inexistente.
        public List<KeyValuePair<string, double>> Read(string key)
        {
            IntPtr c; if (!counters.TryGetValue(key, out c)) return null;
            uint size = 0, n; GetArray(c, 0x200 | 0x8000, ref size, out n, IntPtr.Zero); // DOUBLE | NOCAP100
            List<KeyValuePair<string, double>> r = new List<KeyValuePair<string, double>>();
            if (size == 0) return r;
            IntPtr buf = Marshal.AllocHGlobal((int)size);
            try
            {
                if (GetArray(c, 0x200 | 0x8000, ref size, out n, buf) != 0) return r;
                for (int i = 0; i < n; i++) // { char* nome; uint status; double valor } em 64 bits = 24 bytes
                {
                    IntPtr p = new IntPtr(buf.ToInt64() + i * 24L);
                    if (Marshal.ReadInt32(p, 8) > 1) continue;
                    r.Add(new KeyValuePair<string, double>(Marshal.PtrToStringUni(Marshal.ReadIntPtr(p)), BitConverter.Int64BitsToDouble(Marshal.ReadInt64(p, 16))));
                }
                return r;
            }
            finally { Marshal.FreeHGlobal(buf); }
        }

        public void Dispose() { PdhCloseQuery(query); }
    }

    /// GPU, VRAM e temperatura prontos para uso. Valores ausentes ficam null, nunca estimados.
    public sealed class GpuReader
    {
        Pdh q; bool failed;
        public double? Gpu, GameGpu, VramMb, GameVramMb, SharedMb, Temp;
        public static readonly double? VramTotalMb = ReadTotal();

        static double? ReadTotal()
        {
            try
            {
                long best = 0;
                using (RegistryKey k = Registry.LocalMachine.OpenSubKey(@"SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}"))
                    foreach (string n in k.GetSubKeyNames())
                        try { using (RegistryKey a = k.OpenSubKey(n)) { object v = a == null ? null : a.GetValue("HardwareInformation.qwMemorySize"); if (v is long) best = Math.Max(best, (long)v); } }
                        catch (System.Security.SecurityException) { }
                return best > 0 ? (double?)(best / 1048576.0) : null;
            }
            catch (Exception) { return null; }
        }

        public void Sample(int gamePid)
        {
            if (failed) return;
            try
            {
                if (q == null)
                {
                    q = new Pdh();
                    q.Add("eng", @"\GPU Engine(*engtype_3D)\Utilization Percentage");
                    q.Add("ded", @"\GPU Adapter Memory(*)\Dedicated Usage");
                    q.Add("shr", @"\GPU Adapter Memory(*)\Shared Usage");
                    q.Add("proc", @"\GPU Process Memory(*)\Dedicated Usage");
                    q.Add("temp", @"\Thermal Zone Information(*)\High Precision Temperature");
                    q.Collect(); // porcentagens precisam de duas coletas
                    Gpu = GameGpu = null;
                }
                else
                {
                    if (!q.Collect()) { Gpu = null; return; }
                    string pid = "pid_" + gamePid + "_";
                    // carga = motor 3D mais ocupado (somar placas ou motores diferentes daria mais que o real)
                    var eng = q.Read("eng");
                    Gpu = eng == null || eng.Count == 0 ? null : (double?)Math.Round(Math.Min(100, eng.GroupBy(x => x.Key.Substring(Math.Max(0, x.Key.IndexOf("luid")))).Max(g => g.Sum(x => x.Value))), 1);
                    GameGpu = gamePid == 0 || eng == null ? null : (double?)Math.Round(Math.Min(100, eng.Where(x => x.Key.StartsWith(pid)).Sum(x => x.Value)), 1);
                }
                var ded = q.Read("ded"); VramMb = ded == null || ded.Count == 0 ? null : (double?)Math.Round(ded.Max(x => x.Value) / 1048576);
                if (ded != null && ded.Count > 0)
                {
                    string main = ded.OrderByDescending(x => x.Value).First().Key;
                    var shr = q.Read("shr"); SharedMb = shr == null ? null : (double?)Math.Round(shr.Where(x => x.Key == main).Sum(x => x.Value) / 1048576);
                }
                var pr = q.Read("proc"); GameVramMb = gamePid == 0 || pr == null ? null : (double?)Math.Round(pr.Where(x => x.Key.StartsWith("pid_" + gamePid + "_")).Sum(x => x.Value) / 1048576);
                var t = q.Read("temp"); double max = t == null || t.Count == 0 ? 0 : t.Max(x => x.Value) / 10.0 - 273.15;
                Temp = max > 0 && max < 125 ? (double?)Math.Round(max, 1) : null;
            }
            catch (Exception e) { failed = true; Gpu = GameGpu = VramMb = GameVramMb = SharedMb = Temp = null; Core.Log("Contadores de GPU indisponiveis: " + e.Message); }
        }

        public void Reset() { if (q != null) { q.Dispose(); q = null; } }
    }
}
