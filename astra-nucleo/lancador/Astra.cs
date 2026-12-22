// Astra.exe: abre a Astra numa janela propria (sem abas nem barra de endereco), com o servidor local e a IA local escondidos.
// So usa o que ja vem no Windows (.NET Framework e o Edge/WebView do sistema). Nao usa a rede. So o instalador (--instalar) cria atalhos e a entrada em Aplicativos instalados (HKCU, sem administrador).
// Ao fechar a janela, encerra o servidor e a IA que ele mesmo abriu.
//   Astra.exe               abre o app
//   Astra.exe --instalar    cria atalhos no Menu Iniciar e na Area de Trabalho (so atalhos; os arquivos ficam onde estao)
//   Astra.exe --desinstalar remove esses atalhos
using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Threading;
using System.Windows.Forms;
using System.Reflection;

[assembly: AssemblyTitle("Astra")]
[assembly: AssemblyProduct("Astra")]
[assembly: AssemblyDescription("Astra: projetos, IA local, Minecraft Studio, Game Studio 3D e estúdios")]
[assembly: AssemblyVersion("1.0.0.0")]
[assembly: AssemblyFileVersion("1.0.0.0")]
[assembly: AssemblyInformationalVersion("1.0.0")]

static class Astra
{
    static int Porta = 8737;
    static string Url { get { return "http://localhost:" + Porta + "/"; } }
    static bool Silencioso;

    static string Arg(string[] a, string nome) { int i = Array.IndexOf(a, nome); return i >= 0 && i + 1 < a.Length ? a[i + 1] : null; }

    [STAThread]
    static int Main(string[] args)
    {
        string dir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\');
        Silencioso = Array.IndexOf(args, "--silencioso") >= 0; // so para testes: sem caixas de mensagem
        int p; if (int.TryParse(Arg(args, "--porta"), out p) && p > 1024 && p < 65535) Porta = p; // so para testes
        if (args.Length > 0 && args[0] == "--instalar") return Atalhos(dir, true, Arg(args, "--menu"), Arg(args, "--area"));
        if (args.Length > 0 && args[0] == "--desinstalar") return Atalhos(dir, false, Arg(args, "--menu"), Arg(args, "--area"));

        bool novo;
        using (var unica = new Mutex(true, "Local\\AstraApp-" + Porta, out novo))
        {
            string perfil = Arg(args, "--perfil") ?? Path.Combine(dir, "dados", "janela"); // perfil do Edge (reserva); --perfil: so para testes
            string dadosJanela = Path.Combine(Path.GetDirectoryName(perfil), "webview"); // perfil da janela propria (WebView2)
            bool reserva = Array.IndexOf(args, "--edge") >= 0; // forca a janela do Edge (so para testes)
            if (!novo) { if (!reserva && Frente()) return 0; string e0 = AcharEdge(); if (e0 != null) { Directory.CreateDirectory(perfil); Janela(e0, perfil); } return 0; } // ja aberta: traz a janela para a frente

            Process servidor = null, ia = null;
            string ps = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System), @"WindowsPowerShell\v1.0\powershell.exe");
            string argServidor = "-NoProfile -ExecutionPolicy Bypass -File \"" + Path.Combine(dir, "servidor.ps1") + "\" -Porta " + Porta + " -Minutos 0 -Pai " + Process.GetCurrentProcess().Id;
            if (!Responde())
            {
                servidor = Escondido(ps, argServidor);
                if (Process.GetProcessesByName("ollama").Length == 0 && Process.GetProcessesByName("java").Length == 0 && Process.GetProcessesByName("javaw").Length == 0)
                    ia = Escondido(ps, "-NoProfile -ExecutionPolicy Bypass -File \"" + Path.Combine(dir, "ligar-modelo.ps1") + "\" -Pai " + Process.GetCurrentProcess().Id);
                var t = Stopwatch.StartNew();
                while (!Responde())
                {
                    if (servidor.HasExited || t.Elapsed.TotalSeconds > 40)
                    {
                        Encerrar(ia); Encerrar(servidor);
                        Aviso("O servidor da Astra não respondeu. Veja " + Path.Combine(dir, "dados", "registro.txt") + " ou abra \"Abrir Astra.cmd\" para ver a mensagem.");
                        return 3;
                    }
                    Thread.Sleep(300);
                }
            }
            int reinicios = 0;
            // servico automatico: se o servidor que este Astra.exe abriu cair com a janela aberta, ele volta sozinho (ate 5 vezes)
            Action vigiar = () => { if (servidor != null && servidor.HasExited && reinicios < 5 && !Responde()) { reinicios++; servidor = Escondido(ps, argServidor); } };
            if (!reserva && JanelaPropria(perfil, dadosJanela, vigiar)) { Encerrar(ia); Encerrar(servidor); return 0; }

            // Reserva: janela do Edge em modo app (sem abas nem barra de endereco)
            string edge = AcharEdge();
            if (edge == null) { Encerrar(ia); Encerrar(servidor); Aviso("Não encontrei o WebView2 nem o Microsoft Edge do Windows para desenhar a janela."); return 2; }
            Directory.CreateDirectory(perfil);
            Process janela = Janela(edge, perfil);
            // O Edge pode entregar a janela a um processo dele que ja estava aberto (ex.: ficou em segundo plano) e sair na hora.
            // Por isso a janela conta como aberta enquanto o processo dela vive OU o perfil (dados\janela\lockfile) esta em uso.
            var espera = Stopwatch.StartNew();
            while (true)
            {
                bool aberta = (janela != null && !janela.HasExited) || PerfilEmUso(perfil);
                if (!aberta && espera.Elapsed.TotalSeconds > 15) break;
                Thread.Sleep(1000);
                vigiar();
            }
            Thread.Sleep(800);
            Encerrar(ia); Encerrar(servidor);
            return 0;
        }
    }

    // Janela propria (WebView2). Metodo separado: se as DLLs do WebView2 faltarem, o erro cai aqui e a reserva (Edge) assume.
    [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.NoInlining)]
    static bool JanelaPropria(string perfilEdge, string dados, Action vigiar)
    {
        try
        {
            if (!PerfilEmUso(perfilEdge)) try { JanelaAstra.Migrar(perfilEdge, dados); } catch { }
            var a = Screen.PrimaryScreen.WorkingArea;
            return JanelaAstra.Rodar(Url, dados, vigiar, a.Width < 1500 || a.Height < 950);
        }
        catch (Exception) { return false; }
    }

    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int c);
    static bool Frente()
    {
        var eu = Process.GetCurrentProcess();
        foreach (var p in Process.GetProcessesByName(eu.ProcessName))
            if (p.Id != eu.Id && p.MainWindowHandle != IntPtr.Zero) { ShowWindow(p.MainWindowHandle, 9); SetForegroundWindow(p.MainWindowHandle); return true; }
        return false;
    }

    static Process Janela(string edge, string perfil)
    {
        var i = new ProcessStartInfo(edge, "--app=" + Url + " --user-data-dir=\"" + perfil + "\" --no-first-run --no-default-browser-check --disable-sync " + Tamanho());
        i.UseShellExecute = false;
        return Process.Start(i);
    }

    // Tela pequena (Ally: 1920x1080 com escala de 150% = 1280x720): janela maximizada. Tela grande: janela de 1360x860.
    static string Tamanho()
    {
        var a = Screen.PrimaryScreen.WorkingArea;
        return a.Width < 1500 || a.Height < 950 ? "--start-maximized" : "--window-size=1360,860";
    }

    static bool PerfilEmUso(string perfil)
    {
        string f = Path.Combine(perfil, "lockfile");
        if (!File.Exists(f)) return false;
        try { using (new FileStream(f, FileMode.Open, FileAccess.ReadWrite, FileShare.None)) return false; }
        catch (IOException) { return true; }
        catch (UnauthorizedAccessException) { return true; }
    }

    static Process Escondido(string exe, string argumentos)
    {
        var i = new ProcessStartInfo(exe, argumentos) { UseShellExecute = false, CreateNoWindow = true, WindowStyle = ProcessWindowStyle.Hidden };
        return Process.Start(i);
    }

    static void Encerrar(Process p)
    {
        if (p == null) return;
        try { if (!p.HasExited) Process.Start(new ProcessStartInfo(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System), "taskkill.exe"), "/PID " + p.Id + " /T /F") { UseShellExecute = false, CreateNoWindow = true }).WaitForExit(5000); } catch { }
    }

    static bool Responde()
    {
        try
        {
            var r = (HttpWebRequest)WebRequest.Create(Url + "favicon.ico");
            r.Timeout = 1200; r.Proxy = null;
            using (r.GetResponse()) return true;
        }
        catch (WebException e) { return e.Response != null; }
        catch { return false; }
    }

    static string AcharEdge()
    {
        foreach (var b in new[] { Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles) })
        {
            string e = Path.Combine(b, @"Microsoft\Edge\Application\msedge.exe");
            if (File.Exists(e)) return e;
        }
        return null;
    }

    const string ChaveDesinstalar = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\Astra";

    static int Atalhos(string dir, bool criar, string menu, string area)
    {
        string exe = Path.Combine(dir, "Astra.exe");
        bool teste = menu != null || area != null; // pastas de teste: nao mexe no registro do Windows
        string[] locais = {
            Path.Combine(menu ?? Environment.GetFolderPath(Environment.SpecialFolder.Programs), "Astra.lnk"),
            Path.Combine(area ?? Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "Astra.lnk") };
        if (!teste)
        {
            // so a conta do usuario (HKCU), sem administrador: a Astra aparece em Aplicativos instalados, com Desinstalar
            if (criar) using (var k = Microsoft.Win32.Registry.CurrentUser.CreateSubKey(ChaveDesinstalar))
            {
                k.SetValue("DisplayName", "Astra"); k.SetValue("DisplayVersion", "1.0.0"); k.SetValue("Publisher", "Astra (local)");
                k.SetValue("DisplayIcon", exe + ",0"); k.SetValue("InstallLocation", dir);
                k.SetValue("UninstallString", "\"" + exe + "\" --desinstalar"); k.SetValue("NoModify", 1); k.SetValue("NoRepair", 1);
            }
            else Microsoft.Win32.Registry.CurrentUser.DeleteSubKeyTree(ChaveDesinstalar, false);
        }
        foreach (var l in locais)
        {
            if (!criar) { if (File.Exists(l)) File.Delete(l); continue; } Directory.CreateDirectory(Path.GetDirectoryName(l));
            Type t = Type.GetTypeFromProgID("WScript.Shell");
            dynamic sh = Activator.CreateInstance(t);
            dynamic s = sh.CreateShortcut(l);
            s.TargetPath = exe; s.WorkingDirectory = dir; s.IconLocation = exe + ",0";
            s.Description = "Astra: projetos, IA local, Minecraft Studio, Game Studio 3D e estúdios";
            s.Save();
        }
        Aviso(criar ? "Pronto: a Astra está no Menu Iniciar e na Área de Trabalho." : "Atalhos da Astra removidos. Os arquivos e projetos continuam na pasta.");
        return 0;
    }

    static void Aviso(string t) { if (Silencioso) { Console.WriteLine(t); return; } MessageBox.Show(t, "Astra", MessageBoxButtons.OK, MessageBoxIcon.Information); }
}
