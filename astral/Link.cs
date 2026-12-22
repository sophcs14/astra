// Eclipse Link - central: descoberta (/hello), pareamento, sessoes autenticadas,
// RPC criptografado (Eclipse -> Astral) e eventos SSE criptografados (Astral -> Eclipse).
using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;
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

    /// Modulo com permissoes que o usuario do Ally pode revogar na hora.
    public interface IRevocable { void Revoke(string deviceId); }

    public sealed class Session
    {
        public string Sid, Nonce;
        public TrustedDevice Device;
        public SessionKeys Keys;
        public long LastIn = -1, OutCounter;
        public DateTime LastActive = DateTime.UtcNow;
        public volatile bool Closed, AiAllowed, Proven; // Proven: o outro lado ja provou ter a chave
        public readonly DateTime Born = DateTime.UtcNow;
        public string EndReason, From;
        public readonly ManualResetEvent Gone = new ManualResetEvent(false);
        public long LastFrameReq, LastEvents;
        readonly Dictionary<string, byte[]> blobs = new Dictionary<string, byte[]>();
        public void PutBlob(string id, byte[] b) { lock (blobs) { if (blobs.Count > 3) blobs.Clear(); blobs[id] = b; } }
        public byte[] TakeBlob(string id) { lock (blobs) { byte[] b; if (id == null || !blobs.TryGetValue(id, out b)) return null; blobs.Remove(id); return b; } }
        HttpRes sse;
        readonly object pushLock = new object();
        readonly LinkedList<string> pending = new LinkedList<string>();
        readonly AutoResetEvent more = new AutoResetEvent(false);

        /// Poe na fila um evento criptografado (descarta se a sessao caiu). Nunca espera a rede: um Mac travado nao atrasa PARAR TUDO.
        public bool Push(string type, Dictionary<string, object> data)
        {
            if (Closed) return false;
            Enqueue(type, data); return true;
        }

        void Enqueue(string type, Dictionary<string, object> data)
        {
            data["t"] = type;
            lock (pushLock)
            {
                OutCounter++;
                pending.AddLast("data: " + Keys.Seal("A", OutCounter, Core.ToJson(data)) + "\n\n");
                while (pending.Count > (sse == null ? 20 : 400)) pending.RemoveFirst();
            }
            more.Set();
        }

        /// Encerra na hora. O que estava na fila e descartado; so o aviso de despedida ainda sai.
        public void Finish(string why)
        {
            EndReason = why; Closed = true;
            if (Proven) { lock (pushLock) pending.Clear(); Enqueue("session.bye", Core.D("reason", why)); }
            Gone.Set(); more.Set();
        }

        /// Entrega a fila por esta conexao ate ela cair, ser trocada por outra ou a sessao acabar.
        public void Serve(HttpRes res)
        {
            lock (pushLock) sse = res; more.Set();
            try
            {
                while (true)
                {
                    string line = null;
                    lock (pushLock) { if (sse != res) return; if (pending.Count > 0) { line = pending.First.Value; pending.RemoveFirst(); } }
                    if (line != null) { if (!res.SseWrite(line)) { lock (pushLock) pending.AddFirst(line); return; } LastActive = DateTime.UtcNow; } // o que nao saiu vai na proxima conexao
                    else if (Closed) return;
                    else if (!more.WaitOne(15000)) { if (!res.SseWrite(": ping\n\n")) return; LastActive = DateTime.UtcNow; } // canal vivo: a sessao nao expira, por mais longa que seja
                }
            }
            finally { lock (pushLock) if (sse == res) sse = null; more.Set(); }
        }
    }

    public static class Link
    {
        public static Identity Me;
        public static string DeviceName, DeviceType;
        static DateTime pairingUntil = DateTime.MinValue;
        /// Ligar vale por 10 minutos; depois a porta para aparelhos novos se fecha sozinha.
        public static bool PairingEnabled { get { lock (pairLock) return DateTime.UtcNow < pairingUntil; } set { lock (pairLock) pairingUntil = value ? DateTime.UtcNow.AddMinutes(10) : DateTime.MinValue; } }
        public static int PairingMinutes { get { lock (pairLock) return Math.Max(0, (int)Math.Ceiling((pairingUntil - DateTime.UtcNow).TotalMinutes)); } }
        static readonly object pairLock = new object();
        /// Parada de emergencia: nenhuma sessao abre ate o usuario do Ally retomar.
        public static volatile bool Paused;
        public const string Slept = "o Ally suspendeu";
        public static event Action Awake;
        public static int RefusedCount; public static volatile string RefusedLast; static DateTime refusedNoted;
        static readonly HashSet<string> held = new HashSet<string>(); // desconectados no Ally: nao voltam sozinhos
        public static event Action ControlsChanged;
        static void NotifyControls() { Action h = ControlsChanged; if (h != null) try { h(); } catch { } NotifySessions(); }

        public static bool IsHeld(string id) { lock (held) return held.Contains(id); }

        /// Tela, analise por IA e arquivos de um dispositivo (null = todos). As metricas continuam.
        public static void Revoke(string deviceId)
        {
            foreach (Session s in Sessions()) if (deviceId == null || s.Device.Id == deviceId) { s.AiAllowed = false; s.Push("permissions", Core.D("revoked", true)); }
            List<Thread> all = new List<Thread>(); // ao mesmo tempo: um modulo lento nao atrasa a parada dos outros
            foreach (ILinkModule m in modules) { IRevocable r = m as IRevocable; if (r == null) continue; Thread t = new Thread(() => { try { r.Revoke(deviceId); } catch (Exception e) { Core.Log("Revogacao: " + e.Message); } }) { IsBackground = true, Name = "revogar" }; t.Start(); all.Add(t); }
            System.Diagnostics.Stopwatch sw = System.Diagnostics.Stopwatch.StartNew(); foreach (Thread t in all) if (!t.Join((int)Math.Max(1, 3000 - sw.ElapsedMilliseconds))) Core.Log("Uma permissao ainda esta sendo encerrada.");
            Core.Log("Permissoes revogadas no Ally" + (deviceId == null ? " para todos." : "."));
            Audit.Note("Ally", "permissões revogadas", deviceId ?? "todos", true);
            NotifyControls();
        }

        public static void Hold(string deviceId, bool on)
        {
            lock (held) { if (on) held.Add(deviceId); else held.Remove(deviceId); }
            SaveBlocks();
            if (on) { Revoke(deviceId); foreach (Session s in Everyone()) if (s.Device.Id == deviceId) Close(s, "desconectado no Ally"); }
            NotifyControls();
        }

        public static void StopAll()
        {
            Paused = true; PairingEnabled = false; // antes de fechar, para ninguem reabrir no meio
            SaveBlocks(); Revoke(null); // comandos, tela e envios param juntos
            foreach (Session s in Everyone()) Close(s, "interrompido no Ally");
            Core.Log("PARADA TOTAL acionada no Ally."); Audit.Note("Ally", "PARAR TUDO", "", true);
            NotifyControls();
        }

        /// Libera as conexoes. Quem foi desconectado um a um continua bloqueado ate "Permitir de novo".
        public static void Resume() { Paused = false; SaveBlocks(); Core.Log("Conexoes liberadas no Ally."); Audit.Note("Ally", "conexões liberadas", "", true); NotifyControls(); }

        static string BlocksPath { get { return System.IO.Path.Combine(Core.DataDir, "bloqueios.json"); } }
        static void SaveBlocks() { lock (held) try { Core.WriteAtomic(BlocksPath, LinkCrypto.Utf8(Core.ToJson(Core.D("paused", Paused, "held", held.ToArray())))); } catch (Exception e) { Core.Log("Bloqueio vale agora, mas nao foi salvo para o proximo inicio: " + e.Message); } }
        /// Na duvida (arquivo ilegivel), comeca parado.
        public static void LoadBlocks()
        {
            lock (held)
            {
                held.Clear(); Paused = false; if (!System.IO.File.Exists(BlocksPath)) return;
                try
                {
                    Dictionary<string, object> d = Core.FromJson(System.IO.File.ReadAllText(BlocksPath)); System.Collections.IList l = d["held"] as System.Collections.IList; if (l == null || !(d["paused"] is bool)) throw new FormatException("conteudo invalido");
                    foreach (object o in l) held.Add(Convert.ToString(o)); Paused = (bool)d["paused"];
                }
                catch (Exception e) { Paused = true; Core.KeepDamaged(BlocksPath); Core.Log("Lista de bloqueios ilegivel; o Astral comeca parado: " + e.Message); }
            }
        }

        /// O Windows avisou que vai suspender: o Mac fica sabendo na hora, em vez de esperar o tempo esgotar.
        public static void Sleeping() { foreach (Session s in Everyone()) Close(s, Slept); }

        static DateTime wokeAt;
        /// Depois de suspender, conexoes antigas nao servem mais. Fecha, refaz a descoberta e deixa o Mac voltar sozinho. Nenhuma permissao nova e dada.
        internal static void Woke(string how)
        {
            lock (pairLock) { if (DateTime.UtcNow - wokeAt < TimeSpan.FromSeconds(20)) return; wokeAt = DateTime.UtcNow; }
            Core.Log("O Ally voltou da suspensao (" + how + "). Reabrindo conexoes."); Sleeping(); Audit.Note("Astral", "retorno de suspensão", how, true);
            Action h = Awake; if (h != null) try { h(); } catch (Exception) { }
            Mdns.Refresh(); NotifyControls();
        }

        static void NoteRefused(HttpReq q, int code)
        {
            if (q.Path == "/frame") return; // fim normal de uma transmissao
            int n = Interlocked.Increment(ref RefusedCount); string who = Core.Clean(q.Path, 40) + " de " + (q.Remote == null ? "?" : q.Remote.Address.ToString()); RefusedLast = DateTime.Now.ToString("HH:mm:ss") + ", " + who;
            lock (pairLock) { if (DateTime.UtcNow - refusedNoted < TimeSpan.FromMinutes(1)) return; refusedNoted = DateTime.UtcNow; } // quem insiste nao enche o registro
            Audit.Note("rede", "tentativa recusada", who + " | codigo " + code + " | total " + n, false);
        }

        /// Pedidos repetidos ate o usuario ceder: depois de 5 recusas em 5 minutos, os proximos sao recusados sem abrir janela.
        internal static int MaxRefusals = 5;
        static readonly List<DateTime> refusals = new List<DateTime>();
        static bool Guarded(string title, Func<bool> ask)
        {
            lock (refusals) { refusals.RemoveAll(t => DateTime.UtcNow - t > TimeSpan.FromMinutes(5)); if (refusals.Count >= MaxRefusals) { Core.Log(title + " -> recusado sem perguntar (muitas recusas seguidas)."); return false; } }
            bool ok = ask(); lock (refusals) { if (ok) refusals.Clear(); else if (!Paused) refusals.Add(DateTime.UtcNow); } return ok;
        }
        static Func<string, string, string, int, bool> askUi = (a, b, c, d) => false, askDetailUi = (a, b, c, d) => false;
        /// Pergunta ao usuario do Ally (titulo, texto, palavras de verificacao, segundos) -> aprovado?
        public static Func<string, string, string, int, bool> Ask { get { return (a, b, c, d) => c != null ? askUi(a, b, c, d) : Guarded(a, () => askUi(a, b, c, d)); } set { askUi = value; } } // o pareamento (com palavras) tem limite proprio
        /// Igual, com um texto longo que o usuario pode ler inteiro (titulo, texto, detalhe, segundos).
        public static Func<string, string, string, int, bool> AskDetail { get { return (a, b, c, d) => Guarded(a, () => askDetailUi(a, b, c, d)); } set { askDetailUi = value; } }
        public static event Action SessionsChanged;

        static readonly object gate = new object();
        static readonly Dictionary<string, Session> sessions = new Dictionary<string, Session>();
        static readonly Dictionary<string, byte[]> kCache = new Dictionary<string, byte[]>();
        static readonly List<ILinkModule> modules = new List<ILinkModule>();
        static readonly List<DateTime> denials = new List<DateTime>();
        static int pairingBusy;

        public static void Register(ILinkModule m) { modules.Add(m); }

        /// Sessoes autenticadas. As que ainda nao provaram a chave so aparecem em Everyone().
        public static List<Session> Sessions() { lock (gate) return sessions.Values.Where(s => s.Proven).ToList(); }
        static List<Session> Everyone() { lock (gate) return sessions.Values.ToList(); }

        /// Primeira mensagem autenticada: so agora a sessao vale e substitui a anterior. Quem apenas conhece o id do Mac nao derruba ninguem.
        static bool Activate(Session s)
        {
            List<Session> old;
            lock (gate)
            {
                if (s.Proven) return true;
                if (!sessions.ContainsKey(s.Sid) || Paused || IsHeld(s.Device.Id)) return false;
                s.Proven = true; old = sessions.Values.Where(x => x != s && x.Proven && x.Device.Id == s.Device.Id).ToList();
            }
            foreach (Session o in old) Close(o, "substituida");
            Trust.Touch(s.Device.Id); Core.Log("Sessao aberta com " + s.Device.Name + " (" + s.From + ")."); Audit.Note(s.Device.Name, "conexão aberta", s.From, true);
            NotifySessions(); return true;
        }

        /// Antes de provar a chave, ninguem envia mais que alguns KB.
        public static int MaxBody(HttpReq r) { Session s = r.Path == "/rpc" ? Lookup(r.Q("sid")) : null; return s != null && s.Proven ? 6 * 1024 * 1024 : 16 * 1024; }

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
            HttpServer.Refused = NoteRefused;
            Thread t = new Thread(() => { DateTime last = DateTime.UtcNow; while (true) { Thread.Sleep(10000); try { Tidy(last); } catch (Exception e) { Core.Log("Manutencao: " + e.Message); } last = DateTime.UtcNow; } }) { IsBackground = true, Name = "link-janitor" };
            t.Start();
        }

        static bool wasPairing;
        /// A cada 10 s. Um salto no relogio indica suspensao que o Windows nao avisou (comum em espera moderna).
        internal static void Tidy(DateTime last)
        {
            TimeSpan gap = DateTime.UtcNow - last; if (gap > TimeSpan.FromSeconds(45)) Woke("parado por " + (int)gap.TotalSeconds + " s");
            foreach (Session s in Everyone())
                if (DateTime.UtcNow - s.LastActive > TimeSpan.FromSeconds(s.Proven ? 90 : 15)) Close(s, "inativa");
            foreach (TrustedDevice d in Trust.All()) if (!d.Confirmed && Expired(d)) { Trust.Remove(d.Id); Core.Log("Pareamento nao concluido no Mac foi descartado."); }
            bool p = PairingEnabled; if (wasPairing && !p) NotifyControls(); wasPairing = p; // a janela mostra que a porta fechou
        }

        static bool Expired(TrustedDevice d) { DateTime since; return !DateTime.TryParse(d.Since, out since) || Math.Abs((DateTime.Now - since).TotalMinutes) > 3; }

        public static void Close(Session s, string why)
        {
            lock (gate) { if (!sessions.Remove(s.Sid)) return; }
            s.Finish(why); if (!s.Proven) return; // o Mac fica sabendo na hora
            foreach (ILinkModule m in modules) try { m.SessionEnded(s); } catch { }
            Core.Log("Sessao encerrada com " + s.Device.Name + " (" + why + ")."); Audit.Note(s.Device.Name, "conexão encerrada", why, true);
            NotifySessions();
        }

        public static void Forget(string deviceId)
        {
            Revoke(deviceId); // comandos em andamento e recebimentos dele tambem param
            foreach (Session s in Everyone()) if (s.Device.Id == deviceId) Close(s, "dispositivo removido");
            TrustedDevice d = Trust.Find(deviceId); if (d != null) lock (gate) kCache.Remove(d.Id + "|" + d.Pub); // a chave sai da memoria junto
            Trust.Remove(deviceId); lock (held) held.Remove(deviceId); SaveBlocks();
            Core.Log("Dispositivo removido da lista de confiaveis."); Audit.Note("Ally", "dispositivo removido", deviceId, true);
        }

        public static void Handle(HttpReq req, HttpRes res)
        {
            switch (req.Method + " " + req.Path)
            {
                case "GET /hello": Hello(req, res); break;
                case "POST /pair/begin": PairBegin(req, res); break;
                case "POST /pair": Pair(req, res); break;
                case "POST /pair/confirm": PairConfirm(req, res); break;
                case "POST /session": OpenSession(req, res); break;
                case "GET /events": Events(req, res); break;
                case "POST /rpc": Rpc(req, res); break;
                case "GET /frame": Frame(req, res); break;
                case "GET /blob": Blob(req, res); break;
                default: res.Json(404, Core.D("error", "not_found")); break;
            }
        }

        /// Quem ainda nao e conhecido so ve que existe um Astral. Nome, modelo, versao e identificador aparecem apenas enquanto
        /// "Aceitar novos dispositivos" esta ligado. Um Mac pareado reconhece o Ally pela marca HMAC(K, sorteio dele), que muda a cada
        /// consulta e nao diz nada a mais ninguem. Marcas falsas completam quatro para nao revelar quantos aparelhos ha.
        static void Hello(HttpReq req, HttpRes res)
        {
            System.Net.IPAddress ip = Mdns.CurrentIp();
            Dictionary<string, object> r = Core.D("proto", Core.Proto, "app", "Astral", "ip", ip == null ? null : ip.ToString());
            string n = req.Q("n");
            if (n != null && Regex.IsMatch(n, "^[0-9a-f]{32}$"))
            {
                List<string> tags = new List<string>();
                foreach (TrustedDevice d in Trust.All().Where(x => x.Confirmed).Take(8)) try { tags.Add(LinkCrypto.HmacB64(KeyFor(d), "astral-hello|" + n)); } catch (Exception) { }
                while (tags.Count < 4) tags.Add(Convert.ToBase64String(LinkCrypto.Random(32)));
                tags.Sort(StringComparer.Ordinal); r["tags"] = tags.ToArray();
            }
            if (PairingEnabled && !Paused) { r["pairing"] = true; r["id"] = Me.Id; r["name"] = DeviceName; r["type"] = DeviceType; r["pub"] = Me.PublicRaw; r["ver"] = Core.Version; }
            res.Json(200, r);
        }

        sealed class PairTry { public string Commit, Nonce; public DateTime At; }
        static readonly Dictionary<string, PairTry> tries = new Dictionary<string, PairTry>();
        static readonly List<DateTime> begins = new List<DateTime>();

        /// Passo 1: o Mac envia o compromisso (hash) do sorteio dele e so entao recebe o nosso.
        /// O limite por minuto impede repetir o passo ate as palavras coincidirem.
        static void PairBegin(HttpReq req, HttpRes res)
        {
            Dictionary<string, object> b;
            try { b = Core.FromJson(req.Body); } catch { res.Json(400, Core.D("error", "json")); return; }
            string id = Core.Str(b, "id"), pub = Core.Str(b, "pub"), c = Core.Str(b, "commit");
            if (id == null || !Regex.IsMatch(id, "^[0-9a-zA-Z-]{8,64}$") || pub == null || c == null || c.Length != 44) { res.Json(400, Core.D("error", "campos")); return; }
            if (Paused) { res.Json(423, Core.D("error", "pausado_no_ally")); return; }
            if (!PairingEnabled) { res.Json(403, Core.D("error", "pairing_off")); return; }
            string n = Convert.ToBase64String(LinkCrypto.Random(16));
            lock (tries)
            {
                begins.RemoveAll(t => DateTime.UtcNow - t > TimeSpan.FromMinutes(1));
                if (begins.Count >= 10) { res.Json(429, Core.D("error", "muitas_tentativas")); return; }
                begins.Add(DateTime.UtcNow);
                foreach (string old in tries.Where(x => DateTime.UtcNow - x.Value.At > TimeSpan.FromSeconds(60)).Select(x => x.Key).ToList()) tries.Remove(old);
                tries[id] = new PairTry { Commit = c, Nonce = n, At = DateTime.UtcNow };
            }
            res.Json(200, Core.D("ok", true, "n", n));
        }

        static void Pair(HttpReq req, HttpRes res)
        {
            Dictionary<string, object> b;
            try { b = Core.FromJson(req.Body); } catch { res.Json(400, Core.D("error", "json")); return; }
            string id = Core.Str(b, "id"), name = Core.Clean(Core.Str(b, "name") ?? "Eclipse", 40), type = Core.Clean(Core.Str(b, "type") ?? "Mac", 24), pub = Core.Str(b, "pub"), nE = Core.Str(b, "n");
            if (id == null || pub == null || !Regex.IsMatch(id, "^[0-9a-zA-Z-]{8,64}$")) { res.Json(400, Core.D("error", "campos")); return; }
            if (nE == null) { res.Json(400, Core.D("error", "atualize_o_eclipse")); return; }

            // sem atalho para aparelho ja conhecido: sem as palavras no Ally, o Mac nao teria com o que comparar
            TrustedDevice known = Trust.Find(id);
            if (Paused) { res.Json(423, Core.D("error", "pausado_no_ally")); return; }
            if (!PairingEnabled) { res.Json(403, Core.D("error", "pairing_off")); return; }
            lock (denials)
            {
                denials.RemoveAll(t => DateTime.UtcNow - t > TimeSpan.FromMinutes(5));
                if (denials.Count >= 3) { res.Json(429, Core.D("error", "muitas_recusas")); return; }
            }
            PairTry tr; lock (tries) { if (tries.TryGetValue(id, out tr)) tries.Remove(id); } // vale uma unica vez
            if (tr == null || DateTime.UtcNow - tr.At > TimeSpan.FromSeconds(60) || !LinkCrypto.FixedEquals(tr.Commit, LinkCrypto.Commit(nE, pub))) { res.Json(400, Core.D("error", "compromisso_invalido")); return; }
            byte[] k; // a conta de chave, que custa CPU, so acontece para quem passou por tudo acima
            try { k = LinkCrypto.SharedKey(Me, pub); } catch { res.Json(400, Core.D("error", "chave")); return; }
            string proof = LinkCrypto.HmacB64(k, "astral-pair|" + id), words = LinkCrypto.VerifyWords(k, nE, tr.Nonce);
            if (Interlocked.CompareExchange(ref pairingBusy, 1, 0) != 0) { res.Json(409, Core.D("error", "ocupado")); return; }
            try
            {
                Core.Log("Pedido de pareamento: " + name + " (" + req.Remote.Address + ").");
                bool ok = Ask("Novo dispositivo quer se conectar",
                    (known == null || known.Pub == pub ? "" : "ATENÇÃO: já existe um aparelho com esta identificação e a chave dele mudou.\n\n") + "\"" + name + "\" (" + type + ") quer parear com este " + DeviceType + " pelo Eclipse Link.\n\n" +
                    "Confira se o Mac mostra as mesmas palavras abaixo.\nDepois de pareado, ele poderá ver CPU, RAM, bateria e se o jogo está aberto.\nTela, arquivos e comandos sempre dependem de autorização sua.",
                    words, 60);
                if (!ok) { lock (denials) denials.Add(DateTime.UtcNow); Core.Log("Pareamento recusado."); res.Json(403, Core.D("error", "denied")); return; }
                Trust.Upsert(new TrustedDevice { Id = id, Name = name, Type = type, Pub = pub, Since = DateTime.Now.ToString("s"), Confirmed = false });
                foreach (Session s in Everyone()) if (s.Device.Id == id) Close(s, "pareado de novo"); // chave antiga nao continua valendo
                Core.Log("Pareamento aprovado no Ally; aguardando confirmacao no Mac.");
                res.Json(200, Core.D("ok", true, "proof", proof));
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
            if (Paused) { res.Json(423, Core.D("error", "pausado_no_ally")); return; }
            if (!d.Confirmed && Expired(d)) { Trust.Remove(d.Id); res.Json(403, Core.D("error", "expirado")); return; }
            if (!d.Confirmed)
            {
                Core.Log("Pareamento concluido com " + d.Name + "."); Trust.Confirm(d.Id); Audit.Note(d.Name, "pareamento concluído", req.Remote.Address.ToString(), true);
                PairingEnabled = false; NotifyControls(); // a porta para novos aparelhos se fecha sozinha
            }
            res.Json(200, Core.D("ok", true));
        }

        static void OpenSession(HttpReq req, HttpRes res)
        {
            Dictionary<string, object> b;
            try { b = Core.FromJson(req.Body); } catch { res.Json(400, Core.D("error", "json")); return; }
            TrustedDevice d = Trust.Find(Core.Str(b, "id") ?? "");
            string nE = Core.Str(b, "n");
            if (d == null || !d.Confirmed) { res.Json(403, Core.D("error", "nao_pareado")); return; }
            if (Paused || IsHeld(d.Id)) { res.Json(423, Core.D("error", "pausado_no_ally")); return; }
            if (nE == null || nE.Length < 16 || nE.Length > 64) { res.Json(400, Core.D("error", "nonce")); return; }
            // o Mac prova a chave ja no pedido, e cada pedido vale uma vez: conhecer o id dele nao abre nem ocupa nada aqui
            string ask = Core.Str(b, "a"); if (ask == null) { res.Json(400, Core.D("error", "atualize_o_eclipse")); return; }
            if (!LinkCrypto.FixedEquals(ask, LinkCrypto.HmacB64(KeyFor(d), "eclipse-session|" + d.Id + "|" + nE + "|" + Core.Str(b, "e")))) { res.Json(403, Core.D("error", "prova")); return; }
            lock (used) { if (!used.Add(d.Id + "|" + nE)) { res.Json(409, Core.D("error", "replay")); return; } usedOrder.Enqueue(d.Id + "|" + nE); if (usedOrder.Count > 5000) used.Remove(usedOrder.Dequeue()); }
            foreach (Session old in Everyone().Where(x => !x.Proven).OrderByDescending(x => x.Born).Skip(7)) Close(old, "sem prova");
            string nA = Convert.ToBase64String(LinkCrypto.Random(16)), eA = null;
            byte[] k = KeyFor(d);
            string eE = Core.Str(b, "e");
            if (eE == null) { res.Json(400, Core.D("error", "atualize_o_eclipse")); return; } // sem chave nova por conexao, uma chave vazada no futuro abriria conversas antigas
            try { k = LinkCrypto.WithEphemeral(k, eE, out eA); } catch { res.Json(400, Core.D("error", "chave")); return; }
            Session s = new Session { Sid = LinkCrypto.Hex(LinkCrypto.Random(16)), Nonce = nA, Device = d, Keys = new SessionKeys(k, nE, nA), From = req.Remote.Address.ToString() };
            lock (gate) sessions[s.Sid] = s;
            if (Paused || IsHeld(d.Id)) { Close(s, "interrompido no Ally"); res.Json(423, Core.D("error", "pausado_no_ally")); return; }
            res.Json(200, Core.D("sid", s.Sid, "n", nA, "e", eA, "proof", s.Keys.Proof("astral|" + s.Sid)));
        }

        static readonly HashSet<string> used = new HashSet<string>(); static readonly Queue<string> usedOrder = new Queue<string>();

        static Session Lookup(string sid)
        {
            if (sid == null) return null;
            lock (gate) { Session s; return sessions.TryGetValue(sid, out s) ? s : null; }
        }

        static void Events(HttpReq req, HttpRes res)
        {
            Session s = Lookup(req.Q("sid")); string k = req.Q("k"); long seq;
            if (s == null || !LinkCrypto.FixedEquals(req.Q("p"), s.Keys.Proof("events|" + s.Sid + "|" + k)) || !long.TryParse(k, out seq)) { res.Json(401, Core.D("error", "session")); return; }
            lock (s) { if (seq <= s.LastEvents) { res.Json(409, Core.D("error", "replay")); return; } s.LastEvents = seq; } // um pedido copiado da rede nao toma o canal
            if (!Activate(s)) { res.Json(423, Core.D("error", "pausado_no_ally")); return; }
            res.StartSse();
            s.Push("hello", Core.D("name", DeviceName, "type", DeviceType, "ver", Core.Version, "host", Environment.MachineName.ToLowerInvariant() + ".local"));
            s.Serve(res);
        }

        static void Frame(HttpReq req, HttpRes res)
        {
            Session s = Lookup(req.Q("sid"));
            string n = req.Q("n"), r = req.Q("r");
            long seq; int net;
            if (s == null || !s.Proven || !LinkCrypto.FixedEquals(req.Q("p"), s.Keys.Proof("frame|" + s.Sid + "|" + n + "|" + r)) || !long.TryParse(n, out seq) || !int.TryParse(r, out net)) { res.Json(401, Core.D("error", "session")); return; }
            lock (s) { if (seq <= s.LastFrameReq) { res.Json(409, Core.D("error", "replay")); return; } s.LastFrameReq = seq; }
            s.LastActive = DateTime.UtcNow;
            byte[] f = ScreenModule.Frame(s, net);
            if (f == null) res.Json(403, Core.D("error", "sem_autorizacao")); else res.Bytes(s.Keys.SealBin("F|" + n, f));
        }

        static void Blob(HttpReq req, HttpRes res)
        {
            Session s = Lookup(req.Q("sid"));
            string id = req.Q("id");
            if (s == null || !s.Proven || !LinkCrypto.FixedEquals(req.Q("p"), s.Keys.Proof("blob|" + s.Sid + "|" + id))) { res.Json(401, Core.D("error", "session")); return; }
            byte[] b = s.TakeBlob(id);
            if (b == null) res.Json(404, Core.D("error", "not_found")); else res.Bytes(s.Keys.SealBin("B|" + id, b));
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
            if (Paused || !Activate(s)) { res.Json(423, Core.D("error", "pausado_no_ally")); return; }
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
