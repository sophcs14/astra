// Astral 1.0 - agente Eclipse Link para Windows (ROG Ally)
using System;
using System.Diagnostics;
using System.Management;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

// As DLLs do Windows so sao procuradas em System32, nunca na pasta de onde o Astral foi aberto (ex.: Downloads).
[assembly: DefaultDllImportSearchPaths(DllImportSearchPath.System32)]

namespace EclipseLink
{
    static class Program
    {
        [DllImport("user32.dll")] static extern bool SetProcessDPIAware();

        [STAThread]
        static void Main(string[] args)
        {
            Core.TestMode = Array.IndexOf(args, "--teste") >= 0;
            if (Core.TestMode) Core.DataRoot = System.IO.Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "dados-teste"); // identidade e registros separados dos reais
            bool first;
            using (Mutex single = new Mutex(true, "Local\\EclipseLinkAstral", out first))
            {
                if (!first) { MessageBox.Show("O Astral já está aberto.", "Astral", MessageBoxButtons.OK, MessageBoxIcon.Information); return; }
                // um erro inesperado fica registrado; na janela, o Astral segue; fora dela, fecha e leva junto tela e comandos
                AppDomain.CurrentDomain.UnhandledException += (s, e) => Core.Log("Erro inesperado: " + e.ExceptionObject);
                Application.SetUnhandledExceptionMode(UnhandledExceptionMode.CatchException); Application.ThreadException += (s, e) => Core.Log("Erro na janela: " + e.Exception);
                SetProcessDPIAware();
                Application.EnableVisualStyles();
                try { Process.GetCurrentProcess().PriorityClass = ProcessPriorityClass.BelowNormal; } catch { } // o jogo tem prioridade

                Link.DeviceName = Environment.MachineName;
                Link.DeviceType = DetectType();
                Trust.Load();
                Link.LoadBlocks(); // PARAR TUDO e aparelhos desconectados continuam valendo depois de reiniciar
                Link.PairingEnabled = Trust.All().Count == 0 && !Trust.Damaged && !Link.Paused; // ja ha aparelho confiavel: novos so com o usuario ligando a opcao
                Link.Me = Identity.LoadOrCreate();
                foreach (ILinkModule m in Perfil.Modulos(Core.TestMode)) Link.Register(m);
                MainForm form = new MainForm();
                Core.Log("Astral " + Core.Version + " iniciado em " + Link.DeviceName + " (" + Link.DeviceType + ")." + (Core.TestMode ? " MODO DE TESTE: so neste aparelho, sem tela, arquivos ou comandos." : ""));

                try { new HttpServer(Link.Handle, Link.MaxBody).Start(Core.TestMode); }
                catch (SocketException)
                {
                    MessageBox.Show("A porta 8765 já está em uso. Feche o Astral 0.2 (ou outro auxiliar) e abra de novo.", "Astral", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                    return;
                }
                if (!Core.TestMode)
                {
                    try { MeterReceiver.Start(); } catch (Exception e) { Core.Log("Medidor do Minecraft indisponível: " + e.Message); }
                    try { Mdns.Start(); }
                    catch (Exception e) { Core.Log("mDNS indisponível (" + e.Message + "); o Eclipse usará a busca na rede."); }
                }
                Link.Start();
                Microsoft.Win32.SystemEvents.PowerModeChanged += (s, e) => { if (e.Mode == Microsoft.Win32.PowerModes.Suspend) Link.Sleeping(); else if (e.Mode == Microsoft.Win32.PowerModes.Resume) ThreadPool.QueueUserWorkItem(_ => Link.Woke("aviso do Windows")); };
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

    /// Perfil 1.3.1 "somente visualizacao": metricas, diagnostico, lista de aplicativos e tela (cada um com pedido no Ally).
    /// Sem controle remoto: comandos (work.), arquivos (file.), envio de imagens (image.) e IA (ai.) nao sao carregados.
    /// O codigo desses modulos continua no projeto, sem uso, para uma revisao futura.
    public static class Perfil
    {
        public const string Nome = "somente visualização";
        public static Type[] Tipos(bool teste)
        {
            if (teste) return new[] { typeof(MetricsModule), typeof(DiagModule) };
            return new[] { typeof(MetricsModule), typeof(DiagModule), typeof(ProcModule), typeof(ScreenModule) };
        }
        public static ILinkModule[] Modulos(bool teste) { return Array.ConvertAll(Tipos(teste), t => (ILinkModule)Activator.CreateInstance(t)); }
    }
}
