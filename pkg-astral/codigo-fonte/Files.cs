// Eclipse Link - recebimento de arquivos (projetos, mods, atualizacoes) do Mac para o Ally.
// Cada arquivo exige aprovacao no Ally. Salvo em Downloads\Eclipse Link, com verificacao SHA-256.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Threading;

namespace EclipseLink
{
    public sealed class FilesModule : ILinkModule
    {
        sealed class Incoming
        {
            public string Fid, Name, Sha, PartPath, SessionId;
            public long Size, Written;
            public int Next;
            public bool Accepted;
            public FileStream Stream;
        }

        public string Prefix { get { return "file."; } }
        public static event Action<string> Received;
        const long MaxSize = 2L * 1024 * 1024 * 1024;
        readonly Dictionary<string, Incoming> transfers = new Dictionary<string, Incoming>();
        readonly object gate = new object();

        static string SafeName(string name)
        {
            name = Path.GetFileName(name ?? "") ?? "";
            foreach (char c in Path.GetInvalidFileNameChars()) name = name.Replace(c, '_');
            name = name.Trim().TrimStart('.');
            if (name.Length == 0) name = "arquivo";
            if (name.Length > 120) name = name.Substring(name.Length - 120);
            return name;
        }

        static string Human(long b) { return b >= 1048576 ? (b / 1048576.0).ToString("0.0") + " MB" : (b / 1024.0).ToString("0") + " KB"; }

        public object Handle(Session s, string type, Dictionary<string, object> msg)
        {
            Incoming t;
            switch (type)
            {
                case "file.offer":
                    long size = Core.Num(msg, "size", -1);
                    string sha = (Core.Str(msg, "sha") ?? "").ToLowerInvariant();
                    if (size < 0 || size > MaxSize) return Core.D("ok", false, "error", "tamanho_invalido");
                    if (sha.Length != 64) return Core.D("ok", false, "error", "hash_invalido");
                    t = new Incoming { Fid = LinkCrypto.Hex(LinkCrypto.Random(8)), Name = SafeName(Core.Str(msg, "name")), Size = size, Sha = sha, SessionId = s.Sid };
                    lock (gate) { if (transfers.Values.Count(x => x.SessionId == s.Sid) >= 3) return Core.D("ok", false, "error", "muitas_transferencias"); transfers[t.Fid] = t; }
                    ThreadPool.QueueUserWorkItem(_ =>
                    {
                        bool ok = Link.Ask("Receber arquivo?", "\"" + s.Device.Name + "\" quer enviar:\n\n" + t.Name + " (" + Human(t.Size) + ")\n\nSera salvo em Downloads\\Eclipse Link.", null, 60);
                        if (ok && !s.Closed)
                        {
                            t.PartPath = Path.Combine(Core.InboxDir, t.Fid + ".part");
                            t.Stream = new FileStream(t.PartPath, FileMode.CreateNew, FileAccess.ReadWrite);
                            t.Accepted = true;
                            Core.Log("Recebendo " + t.Name + " de " + s.Device.Name + ".");
                        }
                        else { lock (gate) transfers.Remove(t.Fid); Core.Log("Arquivo recusado: " + t.Name); }
                        s.Push("file.answer", Core.D("fid", t.Fid, "ok", ok));
                    });
                    return Core.D("ok", true, "fid", t.Fid, "state", "asking");

                case "file.chunk":
                    t = Get(s, Core.Str(msg, "fid"));
                    if (t == null || !t.Accepted) return Core.D("ok", false, "error", "transferencia_inexistente");
                    if (Core.Num(msg, "i", -1) != t.Next) return Core.D("ok", false, "error", "fora_de_ordem", "next", t.Next);
                    byte[] data = Convert.FromBase64String(Core.Str(msg, "data") ?? "");
                    if (t.Written + data.Length > t.Size) { Abort(t); return Core.D("ok", false, "error", "excedeu_tamanho"); }
                    t.Stream.Write(data, 0, data.Length);
                    t.Written += data.Length; t.Next++;
                    return Core.D("ok", true, "next", t.Next, "written", t.Written);

                case "file.done":
                    t = Get(s, Core.Str(msg, "fid"));
                    if (t == null || !t.Accepted) return Core.D("ok", false, "error", "transferencia_inexistente");
                    t.Stream.Flush();
                    t.Stream.Position = 0;
                    string got;
                    using (SHA256 h = SHA256.Create()) got = LinkCrypto.Hex(h.ComputeHash(t.Stream));
                    t.Stream.Dispose(); t.Stream = null;
                    if (t.Written != t.Size || got != t.Sha) { Abort(t); return Core.D("ok", false, "error", "verificacao_falhou"); }
                    string dest = Unique(Path.Combine(Core.InboxDir, t.Name));
                    File.Move(t.PartPath, dest);
                    lock (gate) transfers.Remove(t.Fid);
                    Core.Log("Arquivo recebido e verificado: " + Path.GetFileName(dest));
                    Action<string> r = Received; if (r != null) try { r(dest); } catch { }
                    return Core.D("ok", true, "saved", Path.GetFileName(dest));

                case "file.cancel":
                    t = Get(s, Core.Str(msg, "fid"));
                    if (t != null) Abort(t);
                    return Core.D("ok", true);
            }
            return Core.D("ok", false, "error", "tipo_desconhecido");
        }

        Incoming Get(Session s, string fid)
        {
            Incoming t;
            lock (gate) return fid != null && transfers.TryGetValue(fid, out t) && t.SessionId == s.Sid ? t : null;
        }

        void Abort(Incoming t)
        {
            lock (gate) transfers.Remove(t.Fid);
            try { if (t.Stream != null) t.Stream.Dispose(); } catch { }
            try { if (t.PartPath != null && File.Exists(t.PartPath)) File.Delete(t.PartPath); } catch { }
            Core.Log("Transferencia cancelada: " + t.Name);
        }

        static string Unique(string path)
        {
            if (!File.Exists(path)) return path;
            string dir = Path.GetDirectoryName(path), stem = Path.GetFileNameWithoutExtension(path), ext = Path.GetExtension(path);
            for (int i = 2; ; i++) { string p = Path.Combine(dir, stem + " (" + i + ")" + ext); if (!File.Exists(p)) return p; }
        }

        public void SessionEnded(Session s)
        {
            List<Incoming> mine;
            lock (gate) mine = transfers.Values.Where(x => x.SessionId == s.Sid).ToList();
            foreach (Incoming t in mine) Abort(t);
        }
    }
}
