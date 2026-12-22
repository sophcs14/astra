using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Threading;

// Funcoes do Windows usadas pelo controle da Astra. Nada aqui usa rede.
public static class AstraNativo {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] struct MOUSEINPUT { public int dx, dy; public uint data, flags, time; public IntPtr extra; }
  [StructLayout(LayoutKind.Sequential)] struct KEYBDINPUT { public ushort vk, scan; public uint flags, time; public IntPtr extra; }
  [StructLayout(LayoutKind.Explicit)] struct UNI { [FieldOffset(0)] public MOUSEINPUT m; [FieldOffset(0)] public KEYBDINPUT k; }
  [StructLayout(LayoutKind.Sequential)] struct INPUT { public uint type; public UNI u; }
  [StructLayout(LayoutKind.Sequential)] struct MSG { public IntPtr h; public uint msg; public IntPtr w, l; public uint t; public int x, y; }

  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr h, ref Point p);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a, uint b, bool f);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] public static extern void SwitchToThisWindow(IntPtr h, bool alt);
  [DllImport("user32.dll", EntryPoint="GetWindowThreadProcessId")] public static extern uint GetWindowThreadProcessId(IntPtr h, IntPtr pid);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  /// <summary>Tecla direto na fila da janela (sem foco). So para a janela autorizada.</summary>
  public static void TeclaJanela(IntPtr h, int vk, int ms) { uint sc = MapVirtualKey((uint)vk, 0); PostMessage(h, 0x0100, (IntPtr)vk, (IntPtr)(1 | (sc << 16))); Thread.Sleep(ms); PostMessage(h, 0x0101, (IntPtr)vk, (IntPtr)(1 | (sc << 16) | (3u << 30))); }
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool PrintWindow(IntPtr h, IntPtr hdc, uint f);
  [DllImport("user32.dll")] static extern uint SendInput(uint n, INPUT[] i, int sz);
  [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte sc, uint f, UIntPtr e);
  [DllImport("user32.dll")] static extern bool RegisterHotKey(IntPtr h, int id, uint mod, uint vk);
  [DllImport("user32.dll")] static extern int GetMessage(out MSG m, IntPtr h, uint a, uint b);
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int vk);

  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  static AstraNativo() { try { SetProcessDPIAware(); } catch { } } // coordenadas e capturas em pixels reais (telas com escala 125-200%)
  public static uint DonoJanela(IntPtr h) { uint p; GetWindowThreadProcessId(h, out p); return p; }
  public static uint DonoFrente() { return DonoJanela(GetForegroundWindow()); }

  public static bool Frente(IntPtr h) {
    if (IsIconic(h)) ShowWindow(h, 9);
    keybd_event(0x12, 0, 0, UIntPtr.Zero); keybd_event(0x12, 0, 2, UIntPtr.Zero); // ALT libera a troca de janela
    for (int i = 0; i < 6; i++) {   // o Windows recusa trocar a janela de primeiro plano quando outro app esta em foco: tenta ALT, depois prende a fila de entrada da janela da frente
      SetForegroundWindow(h); Thread.Sleep(120); if (GetForegroundWindow() == h) return true;
      uint eu = GetCurrentThreadId(), dela = GetWindowThreadProcessId(GetForegroundWindow(), IntPtr.Zero);
      if (dela != 0 && dela != eu) { AttachThreadInput(eu, dela, true); BringWindowToTop(h); SetForegroundWindow(h); AttachThreadInput(eu, dela, false); }
      else SwitchToThisWindow(h, true);
      if (i >= 2 && GetForegroundWindow() != h) { ShowWindow(h, 6); Thread.Sleep(80); ShowWindow(h, 9); SetForegroundWindow(h); }   // minimizar e restaurar: o Windows entrega o foco
      Thread.Sleep(150); if (GetForegroundWindow() == h) return true;
      keybd_event(0x12, 0, 0, UIntPtr.Zero); keybd_event(0x12, 0, 2, UIntPtr.Zero);
    }
    return GetForegroundWindow() == h;
  }

  // Captura so a area interna da janela indicada (nao a tela inteira).
  public static Bitmap Capturar(IntPtr h) {
    RECT r; GetWindowRect(h, out r); int w = r.R - r.L, a = r.B - r.T;
    if (w <= 0 || a <= 0) return null;
    var bmp = new Bitmap(w, a, PixelFormat.Format32bppArgb);
    using (var g = Graphics.FromImage(bmp)) { IntPtr dc = g.GetHdc(); bool ok = PrintWindow(h, dc, 2); g.ReleaseHdc(dc);
      if (!ok) g.CopyFromScreen(r.L, r.T, 0, 0, new Size(w, a)); }
    return bmp;
  }

  // Resumo barato da imagem: brilho medio, % de pixels escuros, variacao, e assinatura 16x9 para comparar quadros.
  public static double[] Analisar(Bitmap b, out string assinatura) {
    var p = new Bitmap(b, new Size(64, 36)); double soma = 0, soma2 = 0; int escuros = 0, n = 64 * 36;
    var sig = new char[16 * 9];
    double[] blocos = new double[16 * 9];
    for (int y = 0; y < 36; y++) for (int x = 0; x < 64; x++) {
      var c = p.GetPixel(x, y); double l = 0.299 * c.R + 0.587 * c.G + 0.114 * c.B;
      soma += l; soma2 += l * l; if (l < 16) escuros++; blocos[(y / 4) * 16 + x / 4] += l / 16.0; }
    p.Dispose(); var f = new Bitmap(b, new Size(160, 90)); var fs = new char[160 * 90];
    for (int y = 0; y < 90; y++) for (int x = 0; x < 160; x++) { var c = f.GetPixel(x, y); fs[y * 160 + x] = (char)(48 + (int)((0.299 * c.R + 0.587 * c.G + 0.114 * c.B) / 4)); }
    assinatura = new string(fs); f.Dispose();
    double m = soma / n; return new double[] { m, 100.0 * escuros / n, Math.Sqrt(Math.Max(0, soma2 / n - m * m)) };
  }

  [DllImport("user32.dll")] static extern uint MapVirtualKey(uint c, uint t);
  // Jogos com GLFW/DirectInput (Minecraft) leem o scancode; manda os dois.
  public static void Tecla(ushort vk, bool solta) {
    var i = new INPUT[1]; i[0].type = 1; i[0].u.k.vk = vk; i[0].u.k.scan = (ushort)MapVirtualKey(vk, 0);
    uint ext = (vk >= 0x21 && vk <= 0x28) ? 1u : 0u; i[0].u.k.flags = (solta ? 2u : 0u) | 8u | ext;
    SendInput(1, i, Marshal.SizeOf(typeof(INPUT))); }
  public static void Texto(string s) {
    foreach (char ch in s) { var i = new INPUT[2];
      i[0].type = 1; i[0].u.k.scan = ch; i[0].u.k.flags = 4;
      i[1].type = 1; i[1].u.k.scan = ch; i[1].u.k.flags = 4 | 2;
      SendInput(2, i, Marshal.SizeOf(typeof(INPUT))); Thread.Sleep(15); } }
  public static void Clique(int x, int y, bool direito) {
    SetCursorPos(x, y); Thread.Sleep(30); var i = new INPUT[2];
    i[0].type = 0; i[0].u.m.flags = direito ? 0x8u : 0x2u; i[1].type = 0; i[1].u.m.flags = direito ? 0x10u : 0x4u;
    SendInput(2, i, Marshal.SizeOf(typeof(INPUT))); }
  public static bool TeclaApertada(int vk) { return (GetAsyncKeyState(vk) & 0x8000) != 0; }

  // Vigia da parada de emergencia: Ctrl+Alt+Pause (ou Ctrl+Alt+End). Devolve quando a tecla for apertada.
  public static int EsperarAtalho() {
    bool a = RegisterHotKey(IntPtr.Zero, 1, 0x2 | 0x1 | 0x4000, 0x13);
    bool b = RegisterHotKey(IntPtr.Zero, 2, 0x2 | 0x1 | 0x4000, 0x23);
    if (!a && !b) return -1; MSG m;
    while (GetMessage(out m, IntPtr.Zero, 0, 0) > 0) if (m.msg == 0x0312) return (int)m.w;
    return 0; }
}
