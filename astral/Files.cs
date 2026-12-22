// Eclipse Link - recebimento de arquivos do Mac. Um pedido (com 1 a 20 arquivos) = uma aprovacao no Ally.
// Se a conexao cair, o envio continua de onde parou (ate 10 min). Integridade: SHA-256 da sequencia de SHA-256 das partes.
using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using System.Threading;

namespace EclipseLink
{
    public sealed class FilesModule : ILinkModule, IRevocable
    {
        sealed class Incoming
        {
            public string Fid, Name, PartPath, DeviceId, Saved;
            public long Size, Written;
            public int Next;
            public bool Accepted;
            public FileStream Stream;
            public SHA256 Tree = SHA256.Create();
            public DateTime Touched = DateTime.UtcNow;
        }

        public string Prefix { get { return "file."; } }
        public static event Action<string> Received;
        const long MaxSize = 4L * 1024 * 1024 * 1024;
        readonly Dictionary<string, Incoming> transfers = new Dictionary<string, Incoming>();
        readonly object gate = new object();

        public FilesModule()
        {
            self = this;
            foreach (string f in Directory.GetFiles(Core.InboxDir, "*.part")) // sobras de um fechamento inesperado
                if (Regex.IsMatch(Path.GetFileName(f), "^[0-9a-f]{16}\\.part$")) try { File.Delete(f); } catch { }
            new Thread(() =>
            {
                while (true)
                {
                    Thread.Sleep(30000);
                    List<Incoming> old;
                    lock (gate) old = transfers.Values.Where(t => DateTime.UtcNow - t.Touched > TimeSpan.FromMinutes(10) || Trust.Find(t.DeviceId) == null).ToList();
                    foreach (Incoming t in old) Abort(t);
                }
            }) { IsBackground = true, Name = "files-reaper" }.Start();
        }

        static string SafeName(string name)
        {
            name = (name ?? "").Replace('\\', '/');
            name = Core.Clean(name.Substring(name.LastIndexOf('/') + 1), 400); // caracteres invisiveis podem disfarcar a extensao
            foreach (char c in Path.GetInvalidFileNameChars()) name = name.Replace(c, '_');
            name = name.Trim().Trim('.');
            if (name.Length > 120) name = name.Substring(name.Length - 120);
            if (name.Length == 0 || Regex.IsMatch(name, "^(con|prn|aux|nul|com\\d|lpt\\d)(\\.|$)", RegexOptions.IgnoreCase)) name = "arquivo_" + name;
            return name;
        }

        static string Human(long b) { return b >= 1048576 ? (b / 1048576.0).ToString("0.0") + " MB" : (b / 1024.0).ToString("0") + " KB"; }

        public object Handle(Session s, string type, Dictionary<string, object> msg)
        {
            if (type == "file.offer") return Offer(s, msg);
            Incoming t = Get(s, Core.Str(msg, "fid"));
            if (t == null) return Core.D("ok", false, "error", "transferencia_inexistente");
            lock (t)
            {
                t.Touched = DateTime.UtcNow;
                if (type == "file.cancel") { Abort(t); return Core.D("ok", true); }
                if (!t.Accepted) return Core.D("ok", false, "error", "nao_autorizado");
                switch (type)
                {
                    case "file.status": return Core.D("ok", true, "next", t.Next, "saved", t.Saved);
                    case "file.chunk":
                        long i = Core.Num(msg, "i", -1);
                        if (t.Saved != null || i < t.Next) return Core.D("ok", true, "next", t.Next); // parte repetida apos queda
                        if (i != t.Next) return Core.D("ok", false, "error", "fora_de_ordem", "next", t.Next);
                        byte[] data = Convert.FromBase64String(Core.Str(msg, "data") ?? "");
                        if (t.Written + data.Length > t.Size) { Abort(t); return Core.D("ok", false, "error", "excedeu_tamanho"); }
                        t.Stream.Write(data, 0, data.Length);
                        byte[] d; using (SHA256 h = SHA256.Create()) d = h.ComputeHash(data);
                        t.Tree.TransformBlock(d, 0, d.Length, null, 0);
                        t.Written += data.Length; t.Next++;
                        return Core.D("ok", true, "next", t.Next);
                    case "file.done":
                        if (t.Saved != null) return Core.D("ok", true, "saved", t.Saved);
                        t.Tree.TransformFinalBlock(new byte[0], 0, 0);
                        string got = LinkCrypto.Hex(t.Tree.Hash);
                        t.Stream.Dispose(); t.Stream = null;
                        if (t.Written != t.Size || !LinkCrypto.FixedEquals(got, Core.Str(msg, "tree"))) { Abort(t); return Core.D("ok", false, "error", "verificacao_falhou"); }
                        string dest = Unique(Path.Combine(Core.InboxDir, t.Name));
                        Core.MarkFromNetwork(t.PartPath); File.Move(t.PartPath, dest); // a marca acompanha o arquivo
                        Audit.Note(s.Device.Name, "arquivo recebido", Path.GetFileName(dest) + " | " + t.Size + " bytes", true);
                        t.Saved = Path.GetFileName(dest); // mantido por 10 min para o Mac poder repetir o pedido
                        Core.Log("Arquivo recebido e verificado: " + t.Saved);
                        Action<string> r = Received; if (r != null) try { r(dest); } catch { }
                        return Core.D("ok", true, "saved", t.Saved);
                }
            }
            return Core.D("ok", false, "error", "tipo_desconhecido");
        }

        object Offer(Session s, Dictionary<string, object> msg)
        {
            object raw; msg.TryGetValue("files", out raw);
            IEnumerable arr = raw as ArrayList;
            if (arr == null) return Core.D("ok", false, "error", "atualize_o_eclipse");
            List<Incoming> batch = new List<Incoming>();
            foreach (object o in arr)
            {
                Dictionary<string, object> f = o as Dictionary<string, object>;
                long size = Core.Num(f, "size", -1);
                if (size < 0 || size > MaxSize) return Core.D("ok", false, "error", "tamanho_invalido");
                batch.Add(new Incoming { Fid = LinkCrypto.Hex(LinkCrypto.Random(8)), Name = SafeName(Core.Str(f, "name")), Size = size, DeviceId = s.Device.Id });
            }
            if (batch.Count == 0 || batch.Count > 20) return Core.D("ok", false, "error", "quantidade_invalida");
            long total = batch.Sum(x => x.Size);
            if (Core.FreeSpace(Core.InboxDir) < total + 500L * 1048576) return Core.D("ok", false, "error", "sem_espaco_no_ally");
            lock (gate)
            {
                if (transfers.Values.Any(x => x.DeviceId == s.Device.Id && x.Saved == null)) return Core.D("ok", false, "error", "envio_em_andamento");
                foreach (Incoming t in batch) transfers[t.Fid] = t;
            }
            string id = batch[0].Fid;
            ThreadPool.QueueUserWorkItem(_ =>
            {
                bool ok = false;
                try
                {
                    string list = string.Join("\n", batch.Take(4).Select(x => x.Name + " (" + Human(x.Size) + ")").ToArray()) + (batch.Count > 4 ? "\n... e mais " + (batch.Count - 4) : "");
                    ok = Link.Ask(batch.Count == 1 ? "Receber arquivo?" : "Receber " + batch.Count + " arquivos?", "\"" + s.Device.Name + "\" quer enviar:\n" + list + "\nTotal: " + Human(total) + ". Pasta: Downloads\\Eclipse Link.", null, 60);
                    lock (gate) if (ok && !batch.All(t => transfers.ContainsKey(t.Fid))) ok = false; // revogado enquanto perguntava
                    if (ok) foreach (Incoming t in batch) lock (t)
                    {
                        t.PartPath = Path.Combine(Core.InboxDir, t.Fid + ".part");
                        t.Stream = new FileStream(t.PartPath, FileMode.CreateNew, FileAccess.Write);
                        t.Touched = DateTime.UtcNow; t.Accepted = true;
                    }
                }
                catch (Exception e) { ok = false; Core.Log("Nao foi possivel preparar o recebimento: " + e.Message); }
                if (!ok) foreach (Incoming t in batch) Abort(t);
                s.Push("file.answer", Core.D("batch", id, "ok", ok));
            });
            return Core.D("ok", true, "batch", id, "fids", batch.Select(x => x.Fid).ToArray(), "state", "asking");
        }

        Incoming Get(Session s, string fid)
        {
            Incoming t;
            lock (gate) return fid != null && transfers.TryGetValue(fid, out t) && t.DeviceId == s.Device.Id ? t : null;
        }

        void Abort(Incoming t)
        {
            lock (gate) transfers.Remove(t.Fid);
            lock (t)
            {
                try { if (t.Stream != null) t.Stream.Dispose(); } catch { }
                t.Stream = null; t.Accepted = false;
                if (t.Saved != null) return;
                try { if (t.PartPath != null && File.Exists(t.PartPath)) File.Delete(t.PartPath); } catch { }
            }
        }

        static string Unique(string path)
        {
            if (!File.Exists(path)) return path;
            string dir = Path.GetDirectoryName(path), stem = Path.GetFileNameWithoutExtension(path), ext = Path.GetExtension(path);
            for (int i = 2; ; i++) { string p = Path.Combine(dir, stem + " (" + i + ")" + ext); if (!File.Exists(p)) return p; }
        }

        public void Revoke(string id)
        {
            List<Incoming> l; lock (gate) l = transfers.Values.Where(t => (id == null || t.DeviceId == id) && t.Saved == null).ToList();
            foreach (Incoming t in l) Abort(t);
        }

        public static bool Receiving(string id) { FilesModule f = self; if (f == null) return false; lock (f.gate) return f.transfers.Values.Any(t => t.DeviceId == id && t.Accepted && t.Saved == null); }
        static FilesModule self;

        public void SessionEnded(Session s) { } // mantem o que foi recebido para retomar
    }
}
