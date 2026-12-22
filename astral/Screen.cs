// Eclipse Link - transmissao de tela. Sempre exige aprovacao no Ally.
// O Mac pede cada quadro (GET /frame): so se captura quando ha quem assista e a rede da conta.
// Quadro repetido nao e reenviado. O jogo tem prioridade.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading;

namespace EclipseLink
{
    public sealed class ScreenModule : ILinkModule, IRevocable
    {
        sealed class Preset { public int Width, Quality, Fps, GameFps; }
        static readonly Dictionary<string, Preset> Presets = new Dictionary<string, Preset> {
            { "auto", new Preset { Width = 1600, Quality = 75, Fps = 20, GameFps = 10 } },
            { "eco", new Preset { Width = 854, Quality = 45, Fps = 8, GameFps = 4 } },
            { "balanced", new Preset { Width = 1280, Quality = 62, Fps = 15, GameFps = 8 } },
            { "high", new Preset { Width = 1920, Quality = 82, Fps = 24, GameFps = 15 } } };

        public string Prefix { get { return "screen."; } }
        public static event Action<string> Watching; // nome de quem assiste, ou null
        static ScreenModule instance;
        readonly object gate = new object(), frameGate = new object();
        Session viewer;
        string preset = "auto", graceDevice;
        DateTime graceUntil, lastPull;
        int asking;
        // estado do fluxo (protegido por frameGate)
        double scale = 0.8; int quality = 60; long lastSentAt; ulong lastHash; long seq;
        readonly Grabber grabber = new Grabber();

        public ScreenModule()
        {
            instance = this;
            new Thread(() =>
            {
                while (true)
                {
                    Thread.Sleep(5000);
                    try { KeepAwake(); } catch (Exception e) { Core.Log("Manter acordado: " + e.Message); }
                    Session s; DateTime p;
                    lock (gate) { s = viewer; p = lastPull; }
                    if (s != null && DateTime.UtcNow - p > TimeSpan.FromSeconds(30)) Stop("o Mac parou de assistir", true);
                }
            }) { IsBackground = true, Name = "screen-watch" }.Start();
        }

        [DllImport("kernel32.dll")] static extern uint SetThreadExecutionState(uint flags);
        static string AwakeFile { get { return Path.Combine(Core.DataDir, "pode-suspender"); } }
        /// Manter o Ally acordado enquanto monitora na tomada (opcao visivel na janela).
        public static bool AwakeOnPower
        {
            get { return !File.Exists(AwakeFile); }
            set { try { if (value) File.Delete(AwakeFile); else File.WriteAllText(AwakeFile, ""); } catch (IOException) { } }
        }

        void KeepAwake()
        {
            if (viewer != null) SetThreadExecutionState(3); // sistema e tela, so enquanto ha transmissao
            else if (Link.Sessions().Any() && AwakeOnPower && System.Windows.Forms.SystemInformation.PowerStatus.PowerLineStatus == System.Windows.Forms.PowerLineStatus.Online) SetThreadExecutionState(1);
        }

        public static bool Active { get { return instance != null && instance.viewer != null; } }
        public static bool ViewedBy(string deviceId) { Session v = instance == null ? null : instance.viewer; return v != null && v.Device.Id == deviceId; }
        public void Revoke(string id)
        {
            lock (gate) { if (id == null || graceDevice == id) graceDevice = null; epoch++; }
            Session v = viewer; if (v != null && (id == null || v.Device.Id == id)) Stop("interrompida no Ally", false);
        }
        int epoch; // aprovacao dada antes de uma revogacao nao vale depois dela

        public static void StopFromAlly() { if (instance != null) instance.Stop("interrompida no Ally", false); }

        public object Handle(Session s, string type, Dictionary<string, object> msg)
        {
            switch (type)
            {
                case "screen.request":
                    lock (gate) if (viewer == s) return Core.D("ok", true, "state", "granted");
                    bool resumed;
                    lock (gate) { resumed = graceDevice == s.Device.Id && DateTime.UtcNow < graceUntil; }
                    if (resumed) { Start(s); Core.Log("Transmissao retomada apos queda de conexao."); return Core.D("ok", true, "state", "granted"); }
                    if ("true".Equals(Core.Str(msg, "resume"), StringComparison.OrdinalIgnoreCase)) return Core.D("ok", false, "error", "autorizacao_expirou");
                    return AskAsync(s, "Compartilhar a tela?", "\"" + s.Device.Name + "\" quer ver a tela deste " + Link.DeviceType + " em tempo real.\n\nVale ate voce parar, inclusive se a rede cair por menos de 2 minutos. Pare quando quiser pela janela do Astral.",
                        ok => { if (ok) Start(s); else { s.Push("screen.state", Core.D("state", "denied")); Core.Log("Compartilhamento de tela recusado."); } });
                case "screen.ai":
                    lock (gate) if (viewer != s) return Core.D("ok", false, "error", "tela_nao_compartilhada");
                    if (s.AiAllowed) return Core.D("ok", true, "state", "granted");
                    return AskAsync(s, "Astra pode ver a tela?", "\"" + s.Device.Name + "\" quer que a Astra analise imagens da tela compartilhada.\n\nA analise usa o Ollama do Mac, sem enviar a imagem a internet. Vale para esta conexao.",
                        ok => { s.AiAllowed = ok; s.Push("screen.ai", Core.D("state", ok ? "granted" : "denied")); });
                case "screen.config":
                    string p = Core.Str(msg, "preset");
                    if (p == null || !Presets.ContainsKey(p)) return Core.D("ok", false, "error", "qualidade_invalida");
                    lock (frameGate) { preset = p; lastHash = 0; }
                    return Core.D("ok", true);
                case "screen.stop":
                    if (viewer == s) Stop("encerrada pelo Mac", false);
                    return Core.D("ok", true);
            }
            return Core.D("ok", false, "error", "tipo_desconhecido");
        }

        object AskAsync(Session s, string title, string text, Action<bool> then)
        {
            if (Interlocked.CompareExchange(ref asking, 1, 0) != 0) return Core.D("ok", false, "error", "pedido_em_andamento");
            int asked = epoch;
            ThreadPool.QueueUserWorkItem(_ =>
            {
                try { bool ok = Link.Ask(title, text, null, 45); if (!s.Closed) then(ok && asked == epoch); }
                catch (Exception e) { Core.Log("Pedido falhou: " + e.Message); }
                finally { Interlocked.Exchange(ref asking, 0); }
            });
            return Core.D("ok", true, "state", "asking");
        }

        public void SessionEnded(Session s) { if (viewer == s) Stop("conexao encerrada", s.EndReason == "inativa" || s.EndReason == "substituida" || s.EndReason == Link.Slept); }

        void Start(Session s)
        {
            lock (gate) { viewer = s; graceDevice = null; lastPull = DateTime.UtcNow; }
            lock (frameGate) { lastHash = 0; scale = 0.8; quality = 60; }
            Core.Log("Tela compartilhada com " + s.Device.Name + "."); Audit.Note(s.Device.Name, "tela: início", "", true);
            Action<string> h = Watching; if (h != null) h(s.Device.Name);
            s.Push("screen.state", Core.D("state", "granted"));
        }

        void Stop(string why, bool grace)
        {
            Session s;
            lock (gate)
            {
                s = viewer; viewer = null;
                if (!grace) graceDevice = null;
                else if (s != null) { graceDevice = s.Device.Id; graceUntil = lastPull.AddMinutes(2); } // conta do ultimo quadro visto, inclusive se o Ally suspendeu
            }
            if (s == null) return;
            lock (frameGate) grabber.Release();
            s.Push("screen.state", Core.D("state", "stopped", "reason", why));
            Core.Log("Compartilhamento de tela parado (" + why + ")."); Audit.Note(s.Device.Name, "tela: fim", why, true);
            Action<string> h = Watching; if (h != null) h(null);
        }

        /// Um quadro: [4 bytes tamanho do JSON][JSON][JPEG]. null se a transmissao nao esta autorizada.
        public static byte[] Frame(Session s, int netMs) { return instance == null ? null : instance.NextFrame(s, netMs); }

        byte[] NextFrame(Session s, int netMs)
        {
            bool stale;
            lock (gate) { if (viewer != s) return null; stale = DateTime.UtcNow - lastPull > TimeSpan.FromMinutes(2); if (!stale) lastPull = DateTime.UtcNow; }
            if (stale) { Stop("autorizacao expirou apos a pausa", false); return null; }
            lock (frameGate)
            {
                Stopwatch sw = Stopwatch.StartNew();
                Preset p = Presets[preset];
                bool game = MetricsModule.GameMode, busy = game && MetricsModule.LastCpu > 88;
                if (preset == "auto" && netMs >= 0)
                {
                    if (netMs > 130) { quality = Math.Max(35, quality - 6); scale = Math.Max(0.45, scale * 0.92); }
                    else if (netMs < 55) { quality = Math.Min(p.Quality, quality + 2); scale = Math.Min(game ? 0.8 : 1.0, scale + 0.02); }
                }
                int q = preset == "auto" ? quality : p.Quality, width = preset == "auto" ? (int)(p.Width * scale) / 16 * 16 : p.Width;
                int gap = 1000 / (busy ? Math.Min(4, p.GameFps) : game ? p.GameFps : p.Fps);
                bool same = false, locked = false; int w = 0, h = 0; bool black = false; byte[] jpg = null; double capMs = 0;
                while (true)
                {
                    int wait = gap - (int)(Environment.TickCount & 0x7fffffff) + (int)lastSentAt;
                    if (wait > 0 && wait <= gap) Thread.Sleep(wait);
                    if (viewer != s || s.Closed) return null;
                    lastSentAt = Environment.TickCount & 0x7fffffff;
                    double c0 = sw.Elapsed.TotalMilliseconds;
                    ulong hash;
                    try { hash = grabber.Grab(width, out w, out h, out black); }
                    catch (System.ComponentModel.Win32Exception) { locked = same = true; lastHash = 0; Thread.Sleep(900); break; } // bloqueio ou aviso protegido do Windows: nunca capturado
                    if (hash != lastHash) { lastHash = hash; jpg = grabber.Encode(q); capMs = sw.Elapsed.TotalMilliseconds - c0; break; }
                    if (sw.ElapsedMilliseconds > 900) { same = true; break; }
                }
                byte[] head = LinkCrypto.Utf8(Core.ToJson(Core.D("seq", ++seq, "w", w, "h", h, "q", q, "same", same, "black", black, "locked", locked, "game", game, "busy", busy, "cap", Math.Round(capMs, 1), "srv", sw.ElapsedMilliseconds)));
                byte[] o = new byte[4 + head.Length + (jpg == null ? 0 : jpg.Length)];
                o[0] = (byte)(head.Length >> 24); o[1] = (byte)(head.Length >> 16); o[2] = (byte)(head.Length >> 8); o[3] = (byte)head.Length;
                Buffer.BlockCopy(head, 0, o, 4, head.Length);
                if (jpg != null) Buffer.BlockCopy(jpg, 0, o, 4 + head.Length, jpg.Length);
                return o;
            }
        }

        /// Captura ja reduzida pelo GDI, reutilizando a memoria entre quadros.
        sealed class Grabber
        {
            [StructLayout(LayoutKind.Sequential)] struct POINT { public int X, Y; }
            [StructLayout(LayoutKind.Sequential)] struct CURSORINFO { public int Size, Flags; public IntPtr Cursor; public POINT Pos; }
            [DllImport("user32.dll")] static extern IntPtr GetDC(IntPtr h);
            [DllImport("user32.dll")] static extern int ReleaseDC(IntPtr h, IntPtr dc);
            [DllImport("user32.dll")] static extern bool GetCursorInfo(ref CURSORINFO c);
            [DllImport("user32.dll")] static extern bool DrawIconEx(IntPtr dc, int x, int y, IntPtr icon, int cx, int cy, int step, IntPtr brush, int flags);
            [DllImport("gdi32.dll")] static extern int SetStretchBltMode(IntPtr dc, int mode);
            [DllImport("gdi32.dll", SetLastError = true)] static extern bool StretchBlt(IntPtr d, int x, int y, int w, int h, IntPtr s, int sx, int sy, int sw, int sh, int rop);

            static readonly ImageCodecInfo jpeg = ImageCodecInfo.GetImageEncoders().First(c => c.FormatID == ImageFormat.Jpeg.Guid);
            Bitmap bmp; int[] pixels;

            public void Release() { if (bmp != null) { bmp.Dispose(); bmp = null; pixels = null; } }

            public ulong Grab(int maxW, out int w, out int h, out bool black)
            {
                Rectangle b = System.Windows.Forms.Screen.PrimaryScreen.Bounds;
                w = Math.Min(maxW, b.Width); h = Math.Max(1, (int)((long)b.Height * w / b.Width));
                if (bmp == null || bmp.Width != w || bmp.Height != h) { Release(); bmp = new Bitmap(w, h, PixelFormat.Format32bppRgb); pixels = new int[w * h]; }
                using (Graphics g = Graphics.FromImage(bmp))
                {
                    IntPtr d = g.GetHdc(), s = GetDC(IntPtr.Zero);
                    try
                    {
                        SetStretchBltMode(d, w == b.Width ? 3 : 4); // 4 = HALFTONE (texto legivel ao reduzir)
                        if (!StretchBlt(d, 0, 0, w, h, s, b.X, b.Y, b.Width, b.Height, 0x00CC0020)) throw new System.ComponentModel.Win32Exception();
                        CURSORINFO c = new CURSORINFO(); c.Size = Marshal.SizeOf(typeof(CURSORINFO));
                        if (GetCursorInfo(ref c) && c.Flags == 1) DrawIconEx(d, (c.Pos.X - b.X) * w / b.Width, (c.Pos.Y - b.Y) * h / b.Height, c.Cursor, 24 * w / b.Width + 6, 24 * w / b.Width + 6, 0, IntPtr.Zero, 3);
                    }
                    finally { ReleaseDC(IntPtr.Zero, s); g.ReleaseHdc(d); }
                }
                BitmapData data = bmp.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.ReadOnly, PixelFormat.Format32bppRgb);
                try { Marshal.Copy(data.Scan0, pixels, 0, pixels.Length); } finally { bmp.UnlockBits(data); }
                ulong x = 14695981039346656037UL; int any = 0;
                for (int i = 0; i < pixels.Length; i++) { int v = pixels[i]; any |= v; x = (x ^ (uint)v) * 1099511628211UL; }
                black = (any & 0x00F0F0F0) == 0;
                return x == 0 ? 1 : x;
            }

            public byte[] Encode(int quality)
            {
                using (MemoryStream ms = new MemoryStream(160000))
                using (EncoderParameters ep = new EncoderParameters(1))
                {
                    ep.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, (long)quality);
                    bmp.Save(ms, jpeg, ep);
                    return ms.ToArray();
                }
            }
        }
    }
}
