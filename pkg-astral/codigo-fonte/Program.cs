// Astral 1.0 - agente Eclipse Link para Windows (ROG Ally)
using System;
using System.Diagnostics;
using System.Management;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

namespace EclipseLink
{
    static class Program
    {
        [DllImport("user32.dll")] static extern bool SetProcessDPIAware();

        [STAThread]
        static void Main()
        {
            bool first;
            using (Mutex single = new Mutex(true, "Local\\EclipseLinkAstral", out first))
            {
                if (!first) { MessageBox.Show("O Astral já está aberto.", "Astral", MessageBoxButtons.OK, MessageBoxIcon.Information); return; }
                SetProcessDPIAware();
                Application.EnableVisualStyles();
                try { Process.GetCurrentProcess().PriorityClass = ProcessPriorityClass.BelowNormal; } catch { } // o jogo tem prioridade

                Link.DeviceName = Environment.MachineName;
                Link.DeviceType = DetectType();
                Trust.Load();
                Link.Me = Identity.LoadOrCreate();
                Link.Register(new MetricsModule());
                Link.Register(new DiagModule());
                Link.Register(new ScreenModule());
                Link.Register(new FilesModule());
                MainForm form = new MainForm();                Core.Log("Astral " + Core.Version + " iniciado em " + Link.DeviceName + " (" + Link.DeviceType + ").");

                try { new HttpServer(Link.Handle).Start(); }
                catch (SocketException)
                {
                    MessageBox.Show("A porta 8765 já está em uso. Feche o Astral 0.2 (ou outro auxiliar) e abra de novo.", "Astral", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                    return;
                }
                try { Mdns.Start(); }
                catch (Exception e) { Core.Log("mDNS indisponível (" + e.Message + "); o Eclipse usará a busca na rede."); }
                Link.Start();
                Application.Run(form);
            }
        }

        static string DetectType()
        {
            try
            {
                using (ManagementObjectSearcher q = new ManagementObjectSearcher("SELECT Model FROM Win32_ComputerSystem"))
                    foreach (ManagementObject o in q.Get())
                    {
                        string model = Convert.ToString(o["Model"]) ?? "";
                        int rc = model.IndexOf(" RC", StringComparison.Ordinal);
                        if (rc > 0) model = model.Substring(0, rc);
                        if (model.Trim().Length > 0) return model.Trim();
                    }
            }
            catch { }
            return "PC Windows";
        }
    }
}
