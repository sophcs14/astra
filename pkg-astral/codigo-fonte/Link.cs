// Eclipse Link - central: descoberta (/hello), pareamento, sessoes autenticadas,
// RPC criptografado (Eclipse -> Astral) e eventos SSE criptografados (Astral -> Eclipse).
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;

namespace EclipseLink
{
    /// Modulo plugavel: recebe mensagens cujo tipo comeca com Prefix (ex.: "screen.").
    public interface ILinkModule
    {
        string Prefix { get; }
        object Handle(Session s, string type, Dictionary<string, object> msg);
        void SessionEnded(Session s);
    }

    public sealed class Session
    {
        public string Sid, Nonce;
        public TrustedDevice Device;
        public SessionKeys Keys;
        public long LastIn = -1, OutCounter;
        public DateTime LastActive = DateTime.UtcNow;
        public volatile bool Closed;
        public HttpRes Sse;
        readonly object pushLock = new object();
        readonly Queue<string> pending = new Queue<string>();

        /// Envia um evento criptografado ao Eclipse (descarta se a sessao caiu).
        public bool Push(string type, Dictionary<string, object> data)
        {
            if (Closed) return false;
            data["t"] = type;
            lock (pushLock)
            {
                OutCounter++;
                string line = "data: " + Keys.Seal("A", OutCounter, Core.ToJson(data)) + "\n\n";
                if (Sse == null) { pending.Enqueue(line); while (pending.Count > 20) pending.Dequeue(); return true; }
                if (!Sse.SseWrite(line)) { Sse = null; return false; }
                return true;
            }
        }

        public void AttachSse(HttpRes res)
        {
            lock (pushLock)
            {
                Sse = res;
                while (pending.Count > 0) if (!res.SseWrite(pending.Dequeue())) { Sse = null; break; }
            }
        }

        public bool Heartbeat()
        {
            lock (pushLock) { HttpRes r = Sse; return r != null && r.SseWrite(": ping\n\n"); }
        }
    }

    public static class Link
    {
        public static Identity Me;
        public static string DeviceName, DeviceType;
        public static volatile bool PairingEnabled = true;
        /// Pergunta ao usuario do Ally (titulo, texto, palavras de verificacao, segundos) -> aprovado?
        public static Func<string, string, string, int, bool> Ask = (a, b, c, d) => false;
        public static event Action SessionsChanged;

        static readonly object gate = new object();
        static readonly Dictionary<string, Session> sessions = new Dictionary<string, Session>();
        static readonly Dictionary<string, byte[]> kCache = new Dictionary<string, byte[]>();
        static readonly List<ILinkModule> modules = new List<ILinkModule>();
        static readonly List<DateTime> denials = new List<DateTime>();
        static int pairingBusy;

        public static void Register(ILinkModule m) { modules.Add(m); }

        public static List<Session> Sessions() { lock (gate) return sessions.Values.ToList(); }

        static void NotifySessions() { Action h = SessionsChanged; if (h != null) try { h(); } catch { } }

        static byte[] KeyFor(TrustedDevice d)
        {
            lock (gate)
            {
                byte[] k;
                string cacheKey = d.Id + "|" + d.Pub;
                if (!kCache.TryGetValue(cacheKey, out k)) { k = LinkCrypto.SharedKey(Me, d.Pub); kCache[cacheKey] = k; }
                return k;
            }
        }

        public static void Start()
        {
            Thread t = new Thread(Janitor) { IsBackground = true, Name = "link-janitor" };
            t.Start();
        }

        static void Janitor()
        {
            while (true)
            {
                Thread.Sleep(10000);
                foreach (Session s in Sessions())
                    if (DateTime.UtcNow - s.LastActive > TimeSpan.FromSeconds(90)) Close(s, "inativa");
            }
        }

        public static void Close(Session s, string why)
        {
            lock (gate) { if (!sessions.Remove(s.Sid)) return; }
            s.Closed = true;
            foreach (ILinkModule m in modules) try { m.SessionEnded(s); } catch { }
            Core.Log("Sessao encerrada com " + s.Device.Name + " (" + why + ").");
            NotifySessions();
        }

        public static void Forget(string deviceId)
        {
            foreach (Session s in Sessions()) if (s.Device.Id == deviceId) Close(s, "dispositivo removido");
            Trust.Remove(deviceId);
            Core.Log("Dispositivo removido da lista de confiaveis.");
        }

        public static void Handle(HttpReq req, HttpRes res)
        {
            switch (req.Method + " " + req.Path)
            {
                case "GET /hello": Hello(res); break;
                case "POST /pair": Pair(req, res); break;
                case "POST /pair/confirm": PairConfirm(req, res); break;
                case "POST /session": OpenSession(req, res); break;
                case "GET /events": Events(req, res); break;
                case "POST /rpc": Rpc(req, res); break;
                default: res.Json(404, Core.D("error", "not_found")); break;
            }
        }

        static void Hello(HttpRes res)
        {
            res.Json(200, Core.D("proto", Core.Proto, "app", "Astral", "ver", Core.Version, "id", Me.Id, "name", DeviceName,
                "type", DeviceType, "host", Environment.MachineName.ToLowerInvariant() + ".local", "pub", Me.PublicRaw, "pairing", PairingEnabled));
        }

        static void Pair(HttpReq req, HttpRes res)
        {
            Dictionary<string, object> b;
            try { b = Core.FromJson(req.Body); } catch { res.Json(400, Core.D("error", "json")); return; }
            string id = Core.Str(b, "id"), name = Core.Str(b, "name") ?? "Eclipse", type = Core.Str(b, "type") ?? "Mac", pub = Core.Str(b, "pub");
            if (id == null || pub == null || id.Length > 64) { res.Json(400, Core.D("error", "campos")); return; }
            if (name.Length > 40) name = name.Substring(0, 40);
            byte[] k;
            try { k = LinkCrypto.SharedKey(Me, pub); } catch { res.Json(400, Core.D("error", "chave")); return; }
            string proof = LinkCrypto.HmacB64(k, "astral-pair|" + id), words = LinkCrypto.VerifyWords(k);

            TrustedDevice known = Trust.Find(id);
            if (known != null && known.Pub == pub && known.Confirmed) { res.Json(200, Core.D("ok", true, "already", true, "proof", proof)); return; }
            if (!PairingEnabled) { res.Json(403, Core.D("error", "pairing_off")); return; }
            lock (denials)
            {
                denials.RemoveAll(t => DateTime.UtcNow - t > TimeSpan.FromMinutes(5));
                if (denials.Count >= 3) { res.Json(429, Core.D("error", "muitas_recusas")); return; }
            }
            if (Interlocked.CompareExchange(ref pairingBusy, 1, 0) != 0) { res.Json(409, Core.D("error", "ocupado")); return; }
            try
            {
                Core.Log("Pedido de pareamento: " + name + " (" + req.Remote.Address + ").");
                bool ok = Ask("Novo dispositivo quer se conectar",
                    "\"" + name + "\" (" + type + ") quer parear com este " + DeviceType + " pelo Eclipse Link.\n\n" +
                    "Confira se o Mac mostra as mesmas palavras abaixo.\nDepois de pareado, ele podera ver CPU, RAM e jogo.\nTela e arquivos sempre pedirao nova autorizacao.",
                    words, 60);
                if (!ok) { lock (denials) denials.Add(DateTime.UtcNow); Core.Log("Pareamento recusado."); res.Json(403, Core.D("error", "denied")); return; }
                Trust.Upsert(new TrustedDevice { Id = id, Name = name, Type = type, Pub = pub, Since = DateTime.Now.ToString("s"), Confirmed = false });
                Core.Log("Pareamento aprovado no Ally; aguardando confirmacao no Mac.");
                res.Json(200, Core.D("ok", true, "proof", proof, "words", words));
            }
            finally { Interlocked.Exchange(ref pairingBusy, 0); }
        }

        static void PairConfirm(HttpReq req, HttpRes res)
        {
            Dictionary<string, object> b;
            try { b = Core.FromJson(req.Body); } catch { res.Json(400, Core.D("error", "json")); return; }
            TrustedDevice d = Trust.Find(Core.Str(b, "id") ?? "");
            if (d == null) { res.Json(404, Core.D("error", "desconhecido")); return; }
            if (!LinkCrypto.FixedEquals(Core.Str(b, "mac"), LinkCrypto.HmacB64(KeyFor(d), "eclipse-confirm|" + Me.Id))) { res.Json(403, Core.D("error", "prova")); return; }
            Trust.Confirm(d.Id);
            Core.Log("Pareamento concluido com " + d.Name + ".");
            res.Json(200, Core.D("ok", true));
        }

        static void OpenSession(HttpReq req, HttpRes res)
        {
            Dictionary<string, object> b;
            try { b = Core.FromJson(req.Body); } catch { res.Json(400, Core.D("error", "json")); return; }
            TrustedDevice d = Trust.Find(Core.Str(b, "id") ?? "");
            string nE = Core.Str(b, "n");
            if (d == null || !d.Confirmed) { res.Json(403, Core.D("error", "nao_pareado")); return; }
            if (nE == null || nE.Length < 16 || nE.Length > 64) { res.Json(400, Core.D("error", "nonce")); return; }
            foreach (Session old in Sessions()) if (old.Device.Id == d.Id) Close(old, "substituida");
            string nA = Convert.ToBase64String(LinkCrypto.Random(16));
            Session s = new Session { Sid = LinkCrypto.Hex(LinkCrypto.Random(16)), Nonce = nA, Device = d, Keys = new SessionKeys(KeyFor(d), nE, nA) };
            lock (gate) sessions[s.Sid] = s;
            Trust.Touch(d.Id);
            Core.Log("Sessao aberta com " + d.Name + " (" + req.Remote.Address + ").");
            NotifySessions();
            res.Json(200, Core.D("sid", s.Sid, "n", nA, "proof", s.Keys.Proof("astral|" + s.Sid), "name", DeviceName));
        }

        static Session Lookup(string sid)
        {
            if (sid == null) return null;
            lock (gate) { Session s; return sessions.TryGetValue(sid, out s) ? s : null; }
        }

        static void Events(HttpReq req, HttpRes res)
        {
            Session s = Lookup(req.Q("sid"));
            if (s == null || !LinkCrypto.FixedEquals(req.Q("p"), s.Keys.Proof("events|" + s.Sid))) { res.Json(401, Core.D("error", "session")); return; }
            res.StartSse();
            s.AttachSse(res);
            s.Push("hello", Core.D("name", DeviceName, "type", DeviceType, "ver", Core.Version));
            while (!s.Closed)
            {
                Thread.Sleep(15000);
                if (s.Sse != res || !s.Heartbeat()) break;
            }
        }

        static void Rpc(HttpReq req, HttpRes res)
        {
            Session s = Lookup(req.Q("sid"));
            if (s == null) { res.Json(401, Core.D("error", "session")); return; }
            long c;
            Dictionary<string, object> msg;
            try { msg = Core.FromJson(s.Keys.Open("E", Core.FromJson(req.Body), out c)); }
            catch { res.Json(401, Core.D("error", "auth")); return; }
            lock (s) { if (c <= s.LastIn) { res.Json(409, Core.D("error", "replay")); return; } s.LastIn = c; }
            s.LastActive = DateTime.UtcNow;
            string type = Core.Str(msg, "t") ?? "";
            object reply;
            try { reply = Dispatch(s, type, msg); }
            catch (Exception e) { Core.Log("Erro em " + type + ": " + e.Message); reply = Core.D("ok", false, "error", e.Message); }
            res.Send(200, "application/json; charset=utf-8", s.Keys.Seal("R" + c, c, Core.ToJson(reply ?? Core.D("ok", true))));
        }

        static object Dispatch(Session s, string type, Dictionary<string, object> msg)
        {
            if (type == "ping") return Core.D("ok", true, "time", DateTime.UtcNow.ToString("o"));
            if (type == "device.forget") { ThreadPool.QueueUserWorkItem(_ => { Thread.Sleep(300); Forget(s.Device.Id); }); return Core.D("ok", true); }
            if (type == "session.close") { ThreadPool.QueueUserWorkItem(_ => Close(s, "encerrada pelo Mac")); return Core.D("ok", true); }
            foreach (ILinkModule m in modules)
                if (type.StartsWith(m.Prefix, StringComparison.Ordinal)) return m.Handle(s, type, msg);
            return Core.D("ok", false, "error", "tipo_desconhecido");
        }
    }
}
