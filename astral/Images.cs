// Eclipse Link - imagens de referencia por um provedor de IA configurado pelo usuario no Ally.
// A chave do provedor fica so no Ally (DPAPI) e nunca e enviada ao Mac nem ao registro.
using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Threading;

namespace EclipseLink
{
    public sealed class ImageConfig { public string Kind, Url, Model, Key; }

    public sealed class ImagesModule : ILinkModule, IRevocable
    {
        static readonly HashSet<HttpWebRequest> live = new HashSet<HttpWebRequest>(); int epoch;
        /// Interrompe na hora o que estiver sendo enviado ou recebido de provedores externos.
        internal static void AbortLive() { List<HttpWebRequest> l; lock (live) l = new List<HttpWebRequest>(live); foreach (HttpWebRequest q in l) try { q.Abort(); } catch { } }
        public void Revoke(string id) { Interlocked.Increment(ref epoch); AbortLive(); }

        public string Prefix { get { return "image."; } }
        static string FilePath { get { return Path.Combine(Core.DataDir, "images.bin"); } }
        int busy;

        public static ImageConfig Load()
        {
            try
            {
                if (!File.Exists(FilePath)) return null;
                return Core.NewJson().Deserialize<ImageConfig>(Encoding.UTF8.GetString(ProtectedData.Unprotect(File.ReadAllBytes(FilePath), null, DataProtectionScope.CurrentUser)));
            }
            catch (Exception e) { Core.Log("Configuracao de imagens ilegivel: " + e.Message); return null; }
        }

        public static void Save(ImageConfig c)
        {
            if (c == null) { File.Delete(FilePath); Core.Log("Provedor de imagens removido."); Audit.Note("Ally", "provedor de imagens", "removido", true); return; }
            File.WriteAllBytes(FilePath, ProtectedData.Protect(LinkCrypto.Utf8(Core.ToJson(c)), null, DataProtectionScope.CurrentUser));
            Core.Log("Provedor de imagens configurado: " + new Uri(c.Url).Host + "."); Audit.Note("Ally", "provedor de imagens", new Uri(c.Url).Host + " | " + c.Model, true);
        }

        /// null = valido; senao, o motivo. Chave so trafega por HTTPS ou para a rede local.
        public static string Check(ImageConfig c)
        {
            Uri u;
            if (!Uri.TryCreate(c.Url, UriKind.Absolute, out u) || (u.Scheme != "https" && u.Scheme != "http")) return "Endereço inválido.";
            IPAddress ip; bool local = u.IsLoopback || u.Host.EndsWith(".local", StringComparison.OrdinalIgnoreCase);
            if (!local && IPAddress.TryParse(u.Host, out ip)) local = Mdns.IsPrivate(ip);
            if (u.Scheme == "http" && !local) return "Fora da rede local, use um endereço https.";
            if (c.Kind == "openai" && string.IsNullOrWhiteSpace(c.Model)) return "Informe o modelo de imagens.";
            return null;
        }

        public void SessionEnded(Session s) { }

        public object Handle(Session s, string type, Dictionary<string, object> msg)
        {
            ImageConfig c = Load();
            if (type == "image.status") return c == null ? Core.D("ok", true, "configured", false) : Core.D("ok", true, "configured", true, "host", new Uri(c.Url).Host, "model", c.Model, "kind", c.Kind);
            if (type != "image.generate") return Core.D("ok", false, "error", "tipo_desconhecido");
            string prompt = (Core.Str(msg, "prompt") ?? "").Trim(), size = Core.Str(msg, "size") ?? "1024x1024";
            if (c == null) return Core.D("ok", false, "error", "sem_provedor");
            if (prompt.Length == 0 || prompt.Length > 4000) return Core.D("ok", false, "error", "descricao_invalida");
            if (!System.Text.RegularExpressions.Regex.IsMatch(size, "^\\d{3,4}x\\d{3,4}$")) return Core.D("ok", false, "error", "tamanho_invalido");
            byte[] reference = null;
            string r64 = Core.Str(msg, "ref");
            if (r64 != null) { try { reference = Convert.FromBase64String(r64); } catch (FormatException) { } if (reference == null || reference.Length > 3 * 1048576 || Mime(reference) == null) return Core.D("ok", false, "error", "referencia_invalida"); }
            if (busy != 0) return Core.D("ok", false, "error", "geracao_em_andamento");
            Audit.Add(s.Device.Name, "envio externo: imagem", new Uri(c.Url).Host + " | " + prompt.Length + " caracteres" + (reference == null ? "" : " + imagem de referência"), true); // sem registro, sem envio
            if (Interlocked.CompareExchange(ref busy, 1, 0) != 0) return Core.D("ok", false, "error", "geracao_em_andamento");
            string id = LinkCrypto.Hex(LinkCrypto.Random(8)); int ep = epoch;
            new Thread(() =>
            {
                try
                {
                    byte[] img = Generate(c, prompt, size, reference);
                    if (ep != epoch) throw new InvalidOperationException("interrompida no Ally");
                    string mime = Mime(img);
                    if (mime == null) throw new InvalidDataException("O provedor não devolveu uma imagem reconhecida.");
                    string dir = Path.Combine(Core.InboxDir, "Imagens");
                    Directory.CreateDirectory(dir);
                    string file = Path.Combine(dir, "referencia-" + DateTime.Now.ToString("yyyyMMdd-HHmmss") + "-" + id.Substring(0, 4) + (mime == "image/png" ? ".png" : mime == "image/webp" ? ".webp" : ".jpg"));
                    File.WriteAllBytes(file, img); Core.MarkFromNetwork(file);
                    s.PutBlob(id, img);
                    Core.Log("Imagem de referencia gerada: " + Path.GetFileName(file));
                    s.Push("image.done", Core.D("id", id, "ok", true, "mime", mime, "saved", Path.GetFileName(file)));
                }
                catch (Exception e) { Core.Log("Geracao de imagem falhou: " + e.Message); s.Push("image.done", Core.D("id", id, "ok", false, "error", e.Message)); }
                finally { Interlocked.Exchange(ref busy, 0); }
            }) { IsBackground = true, Name = "images" }.Start();
            return Core.D("ok", true, "id", id, "host", new Uri(c.Url).Host);
        }

        static string Mime(byte[] b)
        {
            if (b == null || b.Length < 16) return null;
            if (b[0] == 0x89 && b[1] == 0x50 && b[2] == 0x4E && b[3] == 0x47) return "image/png";
            if (b[0] == 0xFF && b[1] == 0xD8) return "image/jpeg";
            if (b[0] == 'R' && b[1] == 'I' && b[8] == 'W' && b[9] == 'E') return "image/webp";
            return null;
        }

        static byte[] Generate(ImageConfig c, string prompt, string size, byte[] reference)
        {
            ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
            string b = c.Url.TrimEnd('/');
            Dictionary<string, object> r;
            if (c.Kind == "a1111")
            {
                string[] wh = size.Split('x');
                Dictionary<string, object> q0 = Core.D("prompt", prompt, "steps", 25, "width", int.Parse(wh[0]), "height", int.Parse(wh[1]));
                if (reference != null) { q0["init_images"] = new[] { Convert.ToBase64String(reference) }; q0["denoising_strength"] = 0.6; }
                r = Post(b + (reference == null ? "/sdapi/v1/txt2img" : "/sdapi/v1/img2img"), c.Key, q0);
                ArrayList im = r.ContainsKey("images") ? r["images"] as ArrayList : null;
                if (im == null || im.Count == 0) throw new InvalidDataException("Resposta sem imagem.");
                string t = Convert.ToString(im[0]);
                return Convert.FromBase64String(t.Substring(t.IndexOf(',') + 1));
            }
            r = reference == null ? Post(b + "/images/generations", c.Key, Core.D("model", c.Model, "prompt", prompt, "size", size, "n", 1)) : PostEdit(b + "/images/edits", c, prompt, size, reference);
            ArrayList data = r.ContainsKey("data") ? r["data"] as ArrayList : null;
            Dictionary<string, object> first = data == null || data.Count == 0 ? null : data[0] as Dictionary<string, object>;
            string b64 = Core.Str(first, "b64_json"), url = Core.Str(first, "url");
            if (b64 != null) return Convert.FromBase64String(b64);
            if (url == null || !url.StartsWith("https://", StringComparison.OrdinalIgnoreCase)) throw new InvalidDataException("Resposta sem imagem.");
            HttpWebRequest q = (HttpWebRequest)WebRequest.Create(url); q.Timeout = 60000; q.AllowAutoRedirect = false; // a imagem nao pode desviar o pedido para a rede interna
            lock (live) live.Add(q);
            try { using (WebResponse w = q.GetResponse()) return ReadAll(w.GetResponseStream()); } finally { lock (live) live.Remove(q); }
        }

        static Dictionary<string, object> PostEdit(string url, ImageConfig c, string prompt, string size, byte[] img)
        {
            string mime = Mime(img), bd = "----eclipse" + LinkCrypto.Hex(LinkCrypto.Random(12));
            using (MemoryStream m = new MemoryStream())
            {
                Action<string> w = x => { byte[] y = LinkCrypto.Utf8(x); m.Write(y, 0, y.Length); };
                foreach (string[] f in new[] { new[] { "model", c.Model }, new[] { "prompt", prompt }, new[] { "size", size }, new[] { "n", "1" } })
                    w("--" + bd + "\r\nContent-Disposition: form-data; name=\"" + f[0] + "\"\r\n\r\n" + f[1] + "\r\n");
                w("--" + bd + "\r\nContent-Disposition: form-data; name=\"image\"; filename=\"referencia." + mime.Substring(6) + "\"\r\nContent-Type: " + mime + "\r\n\r\n");
                m.Write(img, 0, img.Length); w("\r\n--" + bd + "--\r\n");
                return Send(url, c.Key, "multipart/form-data; boundary=" + bd, m.ToArray());
            }
        }

        internal static Dictionary<string, object> Post(string url, string key, object body) { return Send(url, key, "application/json", LinkCrypto.Utf8(Core.ToJson(body))); }

        static Dictionary<string, object> Send(string url, string key, string type, byte[] b)
        {
            HttpWebRequest q = (HttpWebRequest)WebRequest.Create(url);
            q.Method = "POST"; q.ContentType = type; q.Timeout = 240000; q.ReadWriteTimeout = 240000; q.AllowAutoRedirect = false;
            if (!string.IsNullOrEmpty(key)) q.Headers["Authorization"] = "Bearer " + key;
            lock (live) live.Add(q);
            try
            {
                using (Stream o = q.GetRequestStream()) o.Write(b, 0, b.Length);
                using (WebResponse w = q.GetResponse()) return Core.FromJson(Encoding.UTF8.GetString(ReadAll(w.GetResponseStream())));
            }
            catch (WebException e)
            {
                HttpWebResponse h = e.Response as HttpWebResponse;
                if (e.Status == WebExceptionStatus.RequestCanceled) throw new IOException("Interrompido no Ally.");
                if (h == null) throw new IOException("Provedor inacessível (" + e.Status + ").");
                int code = (int)h.StatusCode; h.Close();
                throw new IOException(code == 401 || code == 403 ? "O provedor recusou a chave (HTTP " + code + ")." : code == 429 ? "Limite ou saldo do provedor esgotado (HTTP 429)." : "O provedor respondeu HTTP " + code + ".");
            }
            finally { lock (live) live.Remove(q); }
        }

        static byte[] ReadAll(Stream s)
        {
            using (s) using (MemoryStream m = new MemoryStream())
            {
                byte[] b = new byte[65536]; int n;
                while ((n = s.Read(b, 0, b.Length)) > 0) { m.Write(b, 0, n); if (m.Length > 40 * 1048576) throw new InvalidDataException("Imagem grande demais."); }
                return m.ToArray();
            }
        }
    }
}
