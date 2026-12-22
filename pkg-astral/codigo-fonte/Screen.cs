// Eclipse Link - transmissao de tela. Sempre exige aprovacao no Ally a cada pedido.
// Controle de fluxo por confirmacao (ack): um quadro por vez, qualidade e resolucao se adaptam ao tempo de resposta.
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Linq;
using System.Threading;
using System.Windows.Forms;

namespace EclipseLink
{
    public sealed class ScreenModule : ILinkModule
    {
        public string Prefix { get { return "screen."; } }
        public static event Action<string> Watching; // nome de quem assiste, ou null
        static ScreenModule instance;
        readonly object gate = new object();
        Session viewer;
        long ackSeq = -1;
        readonly AutoResetEvent acked = new AutoResetEvent(false);
        int asking;

        public ScreenModule() { instance = this; }

        public static void StopFromAlly() { if (instance != null) instance.Stop("interrompida no Ally"); }

        public object Handle(Session s, string type, Dictionary<string, object> msg)
        {
            switch (type)
            {
                case "screen.request":
                    lock (gate) if (viewer == s) return Core.D("ok", true, "state", "granted");
                    if (Interlocked.CompareExchange(ref asking, 1, 0) != 0) return Core.D("ok", false, "error", "pedido_em_andamento");
                    ThreadPool.QueueUserWorkItem(_ =>
                    {
                        try
                        {
                            bool ok = Link.Ask("Compartilhar a tela?", "\"" + s.Device.Name + "\" quer ver a tela deste " + Link.DeviceType + " em tempo real.\n\nVoce pode parar a qualquer momento pela janela do Astral.", null, 45);
                            if (!ok || s.Closed) { s.Push("screen.state", Core.D("state", "denied")); Core.Log("Compartilhamento de tela recusado."); return; }
                            Start(s);
                        }
                        finally { Interlocked.Exchange(ref asking, 0); }
                    });
                    return Core.D("ok", true, "state", "asking");
                case "screen.ack":
                    Interlocked.Exchange(ref ackSeq, Core.Num(msg, "seq", -1));
                    acked.Set();
                    return Core.D("ok", true);
                case "screen.stop":
                    if (viewer == s) Stop("encerrada pelo Mac");
                    return Core.D("ok", true);
            }
            return Core.D("ok", false, "error", "tipo_desconhecido");
        }

        public void SessionEnded(Session s) { if (viewer == s) Stop("sessao encerrada"); }

        void Start(Session s)
        {
            lock (gate)
            {
                if (viewer != null) Stop("substituida");
                viewer = s;
            }
            Core.Log("Tela compartilhada com " + s.Device.Name + ".");
            Action<string> h = Watching; if (h != null) h(s.Device.Name);
            s.Push("screen.state", Core.D("state", "granted"));
            new Thread(() => Stream(s)) { IsBackground = true, Name = "screen", Priority = ThreadPriority.BelowNormal }.Start();
        }

        void Stop(string why)
        {
            Session s;
            lock (gate) { s = viewer; viewer = null; }
            if (s == null) return;
            acked.Set();
            s.Push("screen.state", Core.D("state", "stopped", "reason", why));
            Core.Log("Compartilhamento de tela parado (" + why + ").");
            Action<string> h = Watching; if (h != null) h(null);
        }

        void Stream(Session s)
        {
            long seq = 0; int quality = 55; double scale = 1.0;
            ImageCodecInfo jpeg = ImageCodecInfo.GetImageEncoders().First(c => c.FormatID == ImageFormat.Jpeg.Guid);
            while (viewer == s && !s.Closed)
            {
                bool game = MetricsModule.GameMode;
                int maxW = (int)((game ? 960 : 1280) * scale), minGap = game ? 333 : 125; // jogo: ~3 qps, normal: ~8 qps
                DateTime t0 = DateTime.UtcNow;
                string img; int w, h, bytes;
                try { img = Capture(jpeg, maxW, quality, out w, out h, out bytes); }
                catch (Exception e) { Core.Log("Falha na captura: " + e.Message); Thread.Sleep(1000); continue; }
                seq++;
                acked.Reset();
                if (!s.Push("screen.frame", Core.D("seq", seq, "w", w, "h", h, "q", quality, "game", game, "img", img))) { Thread.Sleep(500); continue; }
                bool gotAck = false;
                while (viewer == s && (DateTime.UtcNow - t0).TotalMilliseconds < 3000)
                {
                    if (Interlocked.Read(ref ackSeq) >= seq) { gotAck = true; break; }
                    acked.WaitOne(250);
                }
                double rtt = (DateTime.UtcNow - t0).TotalMilliseconds;
                if (!gotAck) { quality = Math.Max(25, quality - 15); scale = Math.Max(0.5, scale * 0.8); }
                else if (rtt > 600 || bytes > 220000) { quality = Math.Max(25, quality - 8); scale = Math.Max(0.5, scale * 0.9); }
                else if (rtt < 200 && bytes < 120000) { quality = Math.Min(70, quality + 4); scale = Math.Min(1.0, scale + 0.05); }
                int wait = minGap - (int)rtt;
                if (wait > 0) Thread.Sleep(wait);
            }
        }

        static string Capture(ImageCodecInfo jpeg, int maxW, int quality, out int w, out int h, out int bytes)
        {
            Rectangle b = System.Windows.Forms.Screen.PrimaryScreen.Bounds;
            using (Bitmap full = new Bitmap(b.Width, b.Height, PixelFormat.Format24bppRgb))
            {
                using (Graphics g = Graphics.FromImage(full)) g.CopyFromScreen(b.Location, Point.Empty, b.Size);
                double r = Math.Min(1.0, (double)maxW / b.Width);
                w = Math.Max(1, (int)(b.Width * r)); h = Math.Max(1, (int)(b.Height * r));
                using (Bitmap small = new Bitmap(w, h, PixelFormat.Format24bppRgb))
                {
                    using (Graphics g = Graphics.FromImage(small)) { g.InterpolationMode = InterpolationMode.Bilinear; g.DrawImage(full, 0, 0, w, h); }
                    using (MemoryStream ms = new MemoryStream())
                    {
                        EncoderParameters ep = new EncoderParameters(1);
                        ep.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, (long)quality);
                        small.Save(ms, jpeg, ep);
                        bytes = (int)ms.Length;
                        return Convert.ToBase64String(ms.GetBuffer(), 0, (int)ms.Length);
                    }
                }
            }
        }
    }
}
