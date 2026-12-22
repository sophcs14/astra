// Abre um programa dentro de um AppContainer do Windows, SEM nenhuma capacidade de rede, sem administrador.
// Quem impoe os limites e o Windows, nao o programa aberto:
//  - AppContainer sem capacidades: sem internet, sem rede local; localhost so entre programas do mesmo container;
//  - so le e grava na pasta do teste (mais o que o Windows libera a todo aplicativo isolado);
//  - grupo (job) limitado a 1 processo e politica que proibe filhos: nao consegue abrir outro programa;
//  - area de trabalho separada: a captura comum de tela ve uma area vazia, nao a sua;
//  - se este isolador fechar, o Windows encerra tudo o que ele abriu.
// Nunca abre o programa sem isolamento: se qualquer passo falhar, encerra com erro.
// Uso: Isolador.exe <pasta> sonda              -> so a sonda (nao abre o Astral)
//      Isolador.exe <pasta> astral <hash>      -> sonda; se passar, Astral --teste e cliente
//      Isolador.exe <pasta> testes <hash> <hash> -> sonda; se passar, TesteSeguranca e WorkTest, que podem abrir ate 12 programas, todos no mesmo isolamento
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Security.AccessControl;
using System.Security.Cryptography;
using System.Security.Principal;
using System.Text;
using System.Threading;

static class Isolador
{
    const string Nome = "EclipseLink.TesteIsolado";
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct SI { public int cb; public string r, desktop, title; public int x, y, cx, cy, xc, yc, fill, flags; public short show, r2; public IntPtr r3, i, o, e; }
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct SIX { public SI si; public IntPtr attrs; }
    [StructLayout(LayoutKind.Sequential)] struct PI { public IntPtr proc, thread; public int pid, tid; }
    [StructLayout(LayoutKind.Sequential)] struct CAPS { public IntPtr sid, caps; public uint count, reserved; }
    [StructLayout(LayoutKind.Sequential)] struct SA { public int len; public IntPtr sd; public int inherit; }
    [StructLayout(LayoutKind.Sequential)] struct BASIC { public long a, b; public uint Flags; public UIntPtr c, d; public uint Active; public UIntPtr e; public uint f, g; }
    [StructLayout(LayoutKind.Sequential)] struct EXT { public BASIC B; public ulong a, b, c, d, e, f; public UIntPtr g, h, i, j; }
    [DllImport("userenv.dll", CharSet = CharSet.Unicode)] static extern int CreateAppContainerProfile(string name, string display, string desc, IntPtr caps, uint n, out IntPtr sid);
    [DllImport("userenv.dll", CharSet = CharSet.Unicode)] static extern int DeleteAppContainerProfile(string name);
    [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool ConvertSidToStringSid(IntPtr sid, out IntPtr s);
    [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool ConvertStringSecurityDescriptorToSecurityDescriptor(string s, uint rev, out IntPtr sd, IntPtr size);
    [DllImport("advapi32.dll")] static extern IntPtr FreeSid(IntPtr sid);
    [DllImport("kernel32.dll")] static extern IntPtr LocalFree(IntPtr p);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool InitializeProcThreadAttributeList(IntPtr l, int n, int f, ref IntPtr size);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool UpdateProcThreadAttribute(IntPtr l, uint f, IntPtr attr, IntPtr v, IntPtr size, IntPtr a, IntPtr b);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool CreateProcess(string app, StringBuilder cmd, IntPtr pa, IntPtr ta, bool inherit, uint flags, IntPtr env, string dir, ref SIX si, out PI pi);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr CreateJobObject(IntPtr sa, string name);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool SetInformationJobObject(IntPtr job, int cls, ref EXT info, int size);
    [DllImport("kernel32.dll")] static extern bool TerminateJobObject(IntPtr job, uint code);
    [DllImport("kernel32.dll")] static extern uint WaitForSingleObject(IntPtr h, uint ms);
    [DllImport("kernel32.dll")] static extern bool GetExitCodeProcess(IntPtr h, out uint code);
    [DllImport("kernel32.dll")] static extern uint ResumeThread(IntPtr h);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
    [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr CreateDesktop(string name, IntPtr dev, IntPtr mode, uint flags, uint access, ref SA sa);
    [DllImport("user32.dll")] static extern bool CloseDesktop(IntPtr d);

    sealed class Aberto { public IntPtr Job, Proc; public int Pid; public string Nome; public bool Vivo { get { return WaitForSingleObject(Proc, 0) == 258; } } }
    static void Permissao(string sids, bool dar)
    {
        SecurityIdentifier id = new SecurityIdentifier(sids); DirectorySecurity d = Directory.GetAccessControl(pasta, AccessControlSections.Access); d.PurgeAccessRules(id);
        if (dar) d.AddAccessRule(new FileSystemAccessRule(id, FileSystemRights.Modify, InheritanceFlags.ContainerInherit | InheritanceFlags.ObjectInherit, PropagationFlags.None, AccessControlType.Allow)); Directory.SetAccessControl(pasta, d);
    }
    static string pasta, area; static IntPtr sid; static readonly List<Aberto> abertos = new List<Aberto>();

    static int Main(string[] a)
    {
        if (a.Length < 2 || (a[1] != "sonda" && (a[1] != "astral" || a.Length < 3) && (a[1] != "testes" || a.Length < 4))) { Console.WriteLine("uso: Isolador <pasta> sonda | astral <sha256>"); return 2; }
        if (new WindowsPrincipal(WindowsIdentity.GetCurrent()).IsInRole(WindowsBuiltInRole.Administrator)) { Console.WriteLine("RECUSADO: nao abra como administrador"); return 2; }
        pasta = Path.GetFullPath(a[0]).TrimEnd('\\'); string parar = Path.Combine(pasta, "parar.txt"); IntPtr mesa = IntPtr.Zero; bool perfil = false; string sids = null;
        Console.CancelKeyPress += (s, e) => { e.Cancel = true; File.WriteAllText(parar, "Ctrl+C"); };
        try
        {
            if (File.Exists(parar)) throw new Exception("parar.txt existe");
            int hr = CreateAppContainerProfile(Nome, "Teste isolado do Astral", "Sem rede, sem capacidades", IntPtr.Zero, 0, out sid);
            if (hr == unchecked((int)0x800700B7)) { DeleteAppContainerProfile(Nome); hr = CreateAppContainerProfile(Nome, "Teste isolado do Astral", "Sem rede, sem capacidades", IntPtr.Zero, 0, out sid); } // sobra de um teste interrompido
            if (hr != 0) throw new Exception("o Windows nao criou o AppContainer (0x" + hr.ToString("X8") + ")");
            perfil = true; IntPtr t; if (!ConvertSidToStringSid(sid, out t)) throw new Win32Exception(); string lido = Marshal.PtrToStringUni(t); LocalFree(t);
            // permissao so nesta pasta de teste
            sids = lido; Permissao(sids, true);
            area = "TesteIsolado" + Process.GetCurrentProcess().Id; SA sa = new SA(); sa.len = Marshal.SizeOf(typeof(SA));
            if (!ConvertStringSecurityDescriptorToSecurityDescriptor("D:(A;;GA;;;" + WindowsIdentity.GetCurrent().User + ")(A;;GA;;;" + sids + ")S:(ML;;NW;;;LW)", 1, out sa.sd, IntPtr.Zero)) throw new Win32Exception();
            mesa = CreateDesktop(area, IntPtr.Zero, IntPtr.Zero, 0, 0x10000000, ref sa); int erro = Marshal.GetLastWin32Error(); LocalFree(sa.sd); if (mesa == IntPtr.Zero) throw new Win32Exception(erro);

            string cliente = Path.Combine(pasta, "ClienteIsolado.exe");
            if (Esperar(Abrir(cliente, "sonda " + area), 30, parar) != 0) throw new Exception("a sonda reprovou o isolamento; o Astral nao foi aberto");
            Console.WriteLine("ISOLAMENTO APROVADO PELA SONDA");
            if (a[1] == "sonda") return 0;

            if (a[1] == "testes")
            {
                string seg = Path.Combine(pasta, "TesteSeguranca.exe"), work = Path.Combine(pasta, "WorkTest.exe"); Conferir(seg, a[2]); Conferir(work, a[3]);
                int r1 = Esperar(Abrir(seg, "", 12), 180, parar), r2 = Esperar(Abrir(work, "\"" + Path.Combine(pasta, "area") + "\" \"" + Path.Combine(pasta, "saida.txt") + "\" \"" + Path.Combine(pasta, "Lento.exe") + "\"", 12), 180, parar);
                return r1 == 0 && r2 == 0 ? 0 : 1;
            }
            string exe = Path.Combine(pasta, "Astral.exe"); Conferir(exe, a[2]);
            Aberto astral = Abrir(exe, "--teste"); Console.WriteLine("PID_ASTRAL " + astral.Pid); Console.Out.Flush();
            int r = Esperar(Abrir(cliente, "cliente"), 60, parar);
            if (!astral.Vivo) { Console.WriteLine("FALHOU o Astral fechou sozinho durante o teste"); r = 1; }
            return r;
        }
        catch (Exception e) { Console.WriteLine("INTERROMPIDO: " + e.Message); return 1; }
        finally
        {
            foreach (Aberto x in abertos) { TerminateJobObject(x.Job, 1); WaitForSingleObject(x.Proc, 5000); CloseHandle(x.Proc); CloseHandle(x.Job); }
            if (mesa != IntPtr.Zero) CloseDesktop(mesa);
            if (sids != null) try { Permissao(sids, false); Console.WriteLine("permissao temporaria removida"); } catch (Exception e) { Console.WriteLine("FALHOU remover a permissao temporaria -> " + e.Message); }
            if (perfil) { Console.WriteLine(DeleteAppContainerProfile(Nome) == 0 ? "AppContainer removido" : "AVISO: o perfil AppContainer " + Nome + " ficou registrado"); FreeSid(sid); }
        }
    }

    static void Conferir(string exe, string esperado)
    {
        string hash; using (SHA256 h = SHA256.Create()) using (FileStream f = File.OpenRead(exe)) hash = BitConverter.ToString(h.ComputeHash(f)).Replace("-", "");
        if (!hash.Equals(esperado, StringComparison.OrdinalIgnoreCase)) throw new Exception(Path.GetFileName(exe) + " nao e o revisado");
    }

    static int Esperar(Aberto x, int segundos, string parar)
    {
        Stopwatch sw = Stopwatch.StartNew();
        while (WaitForSingleObject(x.Proc, 200) == 258) { if (File.Exists(parar)) throw new Exception("pedido de parada"); if (sw.Elapsed.TotalSeconds > segundos) throw new Exception(x.Nome + " passou do tempo"); }
        uint c; GetExitCodeProcess(x.Proc, out c); string saida = Path.Combine(pasta, "saida.txt"); if (File.Exists(saida)) { Console.Write(File.ReadAllText(saida)); File.Delete(saida); } else Console.WriteLine("FALHOU " + x.Nome + " nao deixou resultado (codigo 0x" + c.ToString("X") + ")");
        return (int)c;
    }

    static Aberto Abrir(string exe, string args, int max = 1)
    {
        Aberto x = new Aberto { Nome = Path.GetFileName(exe), Job = CreateJobObject(IntPtr.Zero, null) }; EXT j = new EXT(); j.B.Flags = 0x2000 | 0x8 | 0x400; j.B.Active = (uint)max; // fecha junto, 1 processo (ou o limite dado), sem janela de erro
        if (x.Job == IntPtr.Zero || !SetInformationJobObject(x.Job, 9, ref j, Marshal.SizeOf(typeof(EXT)))) throw new Win32Exception();
        IntPtr size = IntPtr.Zero; InitializeProcThreadAttributeList(IntPtr.Zero, 3, 0, ref size); IntPtr l = Marshal.AllocHGlobal(size), mem = Marshal.AllocHGlobal(128);
        try
        {
            if (!InitializeProcThreadAttributeList(l, 3, 0, ref size)) throw new Win32Exception();
            CAPS c = new CAPS { sid = sid }; Marshal.StructureToPtr(c, mem, false); // caps = nulo, count = 0: nenhuma capacidade
            IntPtr pj = IntPtr.Add(mem, 64), pc = IntPtr.Add(mem, 80); Marshal.WriteIntPtr(pj, x.Job); Marshal.WriteInt32(pc, 1);
            Atributo(l, 0x20009, mem, Marshal.SizeOf(typeof(CAPS))); // SECURITY_CAPABILITIES
            Atributo(l, 0x2000D, pj, IntPtr.Size);                    // JOB_LIST: nasce dentro do grupo
            if (max == 1) Atributo(l, 0x2000E, pc, 4);                // CHILD_PROCESS_POLICY: filhos proibidos. Quando permitidos, nascem no mesmo isolamento
            SIX si = new SIX(); si.si.cb = Marshal.SizeOf(typeof(SIX)); si.si.desktop = area; si.attrs = l; PI pi;
            if (!CreateProcess(exe, new StringBuilder("\"" + exe + "\" " + args), IntPtr.Zero, IntPtr.Zero, false, 0x80000 | 0x8000000, IntPtr.Zero, pasta, ref si, out pi)) throw new Win32Exception(Marshal.GetLastWin32Error(), "o Windows nao abriu " + x.Nome + " isolado: " + new Win32Exception(Marshal.GetLastWin32Error()).Message);
            CloseHandle(pi.thread); x.Proc = pi.proc; x.Pid = pi.pid; abertos.Add(x); return x;
        }
        catch { CloseHandle(x.Job); throw; }
        finally { Marshal.FreeHGlobal(l); Marshal.FreeHGlobal(mem); }
    }
    static void Atributo(IntPtr l, int id, IntPtr v, int n) { if (!UpdateProcThreadAttribute(l, 0, new IntPtr(id), v, new IntPtr(n), IntPtr.Zero, IntPtr.Zero)) throw new Win32Exception(); }
}
