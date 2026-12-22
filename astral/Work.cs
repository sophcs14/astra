// Eclipse Link - trabalho remoto autorizado: pastas, alteracoes com backup, comandos, reversao e auditoria.
// Regras fixas: so pastas e comandos escolhidos no Ally; nunca como administrador; nunca ferramentas de seguranca do Windows.
// O modo de cada pasta e definido no Ally e e o LIMITE: o Mac pode pedir menos, nunca mais.
using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Pipes;
using System.Linq;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Security.Principal;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

namespace EclipseLink
{
    public sealed class WorkCommand { public string Id, Name, Exe, Args; public override string ToString() { return Name + "   [" + (Exe + " " + Args).Trim() + "]"; } }
    public sealed class Workspace { public string Id, Name, Path, Mode; public List<WorkCommand> Commands = new List<WorkCommand>(); public override string ToString() { return Name; } }

    public sealed class WorkError : Exception { public WorkError(string m) : base(m) { } }

    /// Pastas e comandos autorizados. So a janela do Ally altera esta lista.
    public static class WorkStore
    {
        public const string Observe = "observacao", Assist = "assistido", Auto = "autonomo", Lab = "experimental";
        static readonly object gate = new object();
        static List<Workspace> list;
        public static event Action Changed;
        static string FilePath { get { return Path.Combine(Core.DataDir, "pastas.bin"); } }

        static List<Workspace> Items()
        {
            if (list != null) return list;
            list = new List<Workspace>();
            try { if (File.Exists(FilePath)) list = Core.NewJson().Deserialize<List<Workspace>>(Encoding.UTF8.GetString(ProtectedData.Unprotect(File.ReadAllBytes(FilePath), null, DataProtectionScope.CurrentUser))) ?? list; }
            catch (Exception e) { Core.Log("Pastas autorizadas ilegiveis (nenhuma liberada): " + e.Message); Core.KeepDamaged(FilePath); list = new List<Workspace>(); }
            return list;
        }

        public static List<Workspace> All() { lock (gate) return Items().ToList(); }
        public static Workspace Find(string id) { lock (gate) return Items().FirstOrDefault(w => w.Id == id); }

        public static void Put(Workspace w)
        {
            string err = CheckRoot(w.Path); if (err != null) throw new WorkError(err);
            foreach (WorkCommand c in w.Commands) { err = CommandGuard.Check(c.Exe, c.Args); if (err != null) throw new WorkError(err); }
            lock (gate) { Items().RemoveAll(x => x.Id == w.Id); list.Add(w); Save(); }
            Audit.Add("Ally", "pasta", w.Name + " | " + w.Mode + " | " + w.Path + " | comandos: " + w.Commands.Count, true);
            Fire();
        }

        public static void Remove(string id)
        {
            Workspace w = Find(id); if (w == null) return;
            lock (gate) { Items().RemoveAll(x => x.Id == id); Save(); }
            WorkModule.StopJobs(j => j.Ws == id, "pasta desautorizada");
            Audit.Add("Ally", "pasta removida", w.Name, true); Fire();
        }

        static void Save() { Core.WriteAtomic(FilePath, ProtectedData.Protect(LinkCrypto.Utf8(Core.ToJson(list)), null, DataProtectionScope.CurrentUser)); }
        static void Fire() { Action h = Changed; if (h != null) try { h(); } catch { } }

        /// Pastas do sistema, raizes e pastas pessoais inteiras nunca podem ser liberadas.
        public static string CheckRoot(string path)
        {
            if (string.IsNullOrEmpty(path) || !Directory.Exists(path)) return "Pasta não encontrada.";
            string p = Path.GetFullPath(path).TrimEnd('\\') + "\\", win = Environment.GetFolderPath(Environment.SpecialFolder.Windows) + "\\";
            if (p.Length <= 3 || p.StartsWith("\\\\")) return "Escolha uma pasta de projeto neste aparelho, não um disco inteiro ou de rede.";
            foreach (Environment.SpecialFolder f in new[] { Environment.SpecialFolder.Windows, Environment.SpecialFolder.ProgramFiles, Environment.SpecialFolder.ProgramFilesX86, Environment.SpecialFolder.CommonApplicationData })
            { string s = Environment.GetFolderPath(f); if (s.Length > 0 && p.StartsWith(s + "\\", StringComparison.OrdinalIgnoreCase)) return "Pastas do sistema não podem ser liberadas."; }
            string home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
            foreach (string s in new[] { home, Path.Combine(home, "Downloads"), Path.Combine(home, "AppData"), Path.Combine(home, "AppData", "Roaming"), Path.Combine(home, "AppData", "Local"), Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), Core.DataDir, AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\') })
                if (s.Length > 0 && (s + "\\").StartsWith(p, StringComparison.OrdinalIgnoreCase)) return "Escolha só a pasta do projeto: esta contém outras pastas pessoais ou o próprio Astral.";
            if (p.StartsWith(Core.DataDir + "\\", StringComparison.OrdinalIgnoreCase)) return "A pasta de dados do Astral não pode ser liberada.";
            if ((File.GetAttributes(path) & FileAttributes.ReparsePoint) != 0) return "Atalhos de pasta não podem ser liberados.";
            return null;
        }
    }

    /// Recusa, mesmo com aprovacao, o que mexe em seguranca, inicializacao, registro ou privilegios do Windows.
    public static class CommandGuard
    {
        static readonly Regex banned = new Regex(@"(?i)(\bnetsh\b|\breg(edit|\.exe)?\s+(add|delete|import|save|restore)\b|\bregedit|\bbcdedit|\bschtasks|\bsc(\.exe)?\s+(stop|config|delete|create)\b|\bdiskpart|\bvssadmin|\bwbadmin|\bcipher\b|\btakeown|\bicacls|\bcacls\b|\brunas\b|-verb\s+runas|mppreference|mpcmdrun|\bwevtutil|\bshutdown\b|\bformat(\.com)?\s+[a-z]:|\bfsutil|netfirewall|\bbitsadmin|certutil|\bmshta|\brundll32|\bregsvr32|-e(nc|ncodedcommand)\b|executionpolicy|set-service|new-service|\bnet(1)?(\.exe)?\s+(user|localgroup|stop|share)\b|\bwmic\b|psexec)");
        public static string Check(string exe, string args)
        {
            string line = (exe ?? "") + " " + (args ?? "");
            if (string.IsNullOrWhiteSpace(exe)) return "Informe o programa.";
            if (line.Length > 4000 || line.Any(Hidden)) return "Comando inválido.";
            if (banned.IsMatch(line)) return "Este comando mexe em segurança, registro ou sistema e não é permitido.";
            return null;
        }
        /// Controles e caracteres invisiveis fariam a janela de aprovacao mostrar algo diferente do que sera executado.
        public static bool Hidden(char c) { return char.IsControl(c) || c == '\u2028' || c == '\u2029' || char.GetUnicodeCategory(c) == System.Globalization.UnicodeCategory.Format; }
        public static bool Elevated { get { using (WindowsIdentity i = WindowsIdentity.GetCurrent()) return new WindowsPrincipal(i).IsInRole(WindowsBuiltInRole.Administrator); } }
    }

    /// Registro encadeado por hash: apagar ou editar uma linha quebra a corrente. O ultimo hash fica a parte, protegido pelo Windows,
    /// para revelar tambem o corte das ultimas linhas. Um programa malicioso na mesma conta ainda poderia refazer os dois.
    public static class Audit
    {
        static readonly object gate = new object();
        static string prev;
        public static string FilePath { get { return Path.Combine(Core.DataDir, "auditoria.jsonl"); } }
        static string Hash(string s) { using (SHA256 h = SHA256.Create()) return LinkCrypto.Hex(h.ComputeHash(LinkCrypto.Utf8(s))); }

        public static void Add(string who, string action, string detail, bool ok)
        {
            lock (gate)
            {
                try
                {
                    if (prev == null && Begin()) Add("Astral", Broken, "as últimas linhas do registro anterior foram removidas ou trocadas", false);
                    if (detail != null && detail.Length > 600) detail = detail.Substring(0, 600) + "...";
                    Dictionary<string, object> d = Core.D("t", DateTime.Now.ToString("s"), "who", who, "act", action, "d", detail, "ok", ok, "p", prev);
                    string h = Hash(Core.ToJson(d)); d["h"] = h;
                    File.AppendAllText(FilePath, Core.ToJson(d) + "\n", new UTF8Encoding(false)); prev = h; // se a gravacao falhar, a corrente continua do ultimo que existe
                    Seal(h);
                }
                catch (Exception e) { Core.Log("Auditoria nao gravada: " + e.Message); throw new WorkError("auditoria_indisponivel"); } // sem registro, sem acao
            }
        }

        /// Para eventos de conexao: se o registro falhar, avisa no log mas nao impede PARAR TUDO nem o encerramento.
        public static void Note(string who, string action, string detail, bool ok) { try { Add(who, action, detail, ok); } catch (WorkError) { } }

        public static string[] Tail(int n)
        {
            if (!File.Exists(FilePath)) return new string[0];
            string[] l = File.ReadAllLines(FilePath); return l.Skip(Math.Max(0, l.Length - n)).Where(x => x.Length > 2).ToArray();
        }

        static string SealPath { get { return Path.Combine(Core.DataDir, "auditoria.ponta"); } }
        static void Seal(string h) { Core.WriteAtomic(SealPath, ProtectedData.Protect(LinkCrypto.Utf8(h), null, DataProtectionScope.CurrentUser)); }
        static string Sealed() { return File.Exists(SealPath) ? Encoding.UTF8.GetString(ProtectedData.Unprotect(File.ReadAllBytes(SealPath), null, DataProtectionScope.CurrentUser)) : null; }

        /// Uma queda de energia pode deixar a ultima linha pela metade: o pedaco e guardado e a corrente segue da ultima linha inteira.
        const string Broken = "auditoria não confere";
        static bool Begin()
        {
            if (File.Exists(FilePath))
            {
                byte[] b = File.ReadAllBytes(FilePath); int end = Array.LastIndexOf(b, (byte)10) + 1;
                if (end < b.Length)
                {
                    byte[] rest = new byte[b.Length - end], keep = new byte[end]; Buffer.BlockCopy(b, end, rest, 0, rest.Length); Buffer.BlockCopy(b, 0, keep, 0, end);
                    File.WriteAllBytes(Path.Combine(Core.DataDir, "auditoria-fragmento-" + DateTime.Now.ToString("yyyyMMdd-HHmmss") + ".txt"), rest); Core.WriteAtomic(FilePath, keep); Core.Log("Auditoria: a ultima linha ficou pela metade em uma queda; o pedaco foi guardado.");
                }
            }
            string[] t = Tail(1); Dictionary<string, object> d = t.Length == 0 ? null : Core.FromJson(t[0]); prev = Core.Str(d, "h") ?? "";
            string s; try { s = Sealed(); } catch (Exception) { s = "ilegivel"; } return s != null && s != prev && (d == null || s != Core.Str(d, "p")); // true: o fim nao e o que foi gravado
        }
        internal static void Reload() { lock (gate) prev = null; } // so os testes usam

        /// null = integra; senao, o numero da primeira linha alterada (ou da primeira que falta no fim).
        public static int? Verify()
        {
            lock (gate)
            {
                string p = "", before = ""; int i = 0;
                if (File.Exists(FilePath)) foreach (string l in File.ReadAllLines(FilePath))
                {
                    i++;
                    try { Dictionary<string, object> d = Core.FromJson(l); string h = Core.Str(d, "h"); d.Remove("h"); if (Core.Str(d, "p") != p || Hash(Core.ToJson(d)) != h || Core.Str(d, "act") == Broken) return i; before = p; p = h; } catch { return i; }
                }
                string s; try { s = Sealed(); } catch (Exception) { return i + 1; }
                return s == null || s == p || (i > 0 && s == before) ? (int?)null : i + 1; // queda entre gravar a linha e o selo deixa o selo uma linha atras
            }
        }
    }

    public sealed class WorkModule : ILinkModule, IRevocable
    {
        public string Prefix { get { return "work."; } }
        static WorkModule self;
        readonly object gate = new object();
        readonly Dictionary<string, Job> jobs = new Dictionary<string, Job>();
        readonly Dictionary<string, Dictionary<string, object>> results = new Dictionary<string, Dictionary<string, object>>();
        readonly Dictionary<string, object> locks = new Dictionary<string, object>();
        readonly string boot = LinkCrypto.Hex(LinkCrypto.Random(6)); // muda quando o Astral reinicia: os resultados antigos se perdem
        int epoch; // pedido aprovado antes de uma revogacao nao vale depois dela
        public static event Action JobsChanged;

        static string HistoryDir { get { return Path.Combine(Core.DataDir, "historico"); } }
        static string LabDir { get { return Path.Combine(Core.DataDir, "experimentos"); } }

        public WorkModule() { self = this; Directory.CreateDirectory(HistoryDir); Directory.CreateDirectory(LabDir); try { Recover(); } catch (Exception e) { Core.Log("Recuperacao de alteracoes: " + e.Message); } }

        /// O Astral caiu no meio de uma alteracao: completa a regra "tudo ou nada" voltando ao backup. So mexe em arquivo que esta
        /// exatamente como a alteracao o deixou; o que mudou depois fica como esta, e o texto desfeito e guardado no historico.
        static void Recover()
        {
            foreach (Workspace w in WorkStore.All()) foreach (Dictionary<string, object> m in History(w.Id).Cast<Dictionary<string, object>>().Where(x => Core.Str(x, "state") == "aplicando").ToList())
            {
                string id = Core.Str(m, "id"), dir = Path.Combine(HistoryDir, w.Id, id), lab = Core.Str(m, "lab"); int i = 0, back = 0, left = 0;
                Place p = new Place { Space = w, Lab = lab, Root = lab == null ? Path.GetFullPath(w.Path).TrimEnd('\\') : Path.Combine(LabDir, w.Id, lab, "copia") };
                foreach (object o in (IList)m["ops"])
                {
                    Dictionary<string, object> d = (Dictionary<string, object>)o; string op = Core.Str(d, "op"), before = Core.Str(d, "before"), after = Core.Str(d, "after"), bk = Path.Combine(dir, i + ".antes"); int k = i++;
                    try
                    {
                        string f = Resolve(p, Core.Str(d, "path"), true), to = op == "move" ? Resolve(p, Core.Str(d, "to"), true) : null; bool there = File.Exists(f);
                        if (before != null && (!File.Exists(bk) || ShaOf(bk) != before)) { left++; continue; }
                        if (op == "write") { if (!there) { if (before != null) left++; continue; } string now = ShaOf(f); if (now == before) continue; if (now != after) { left++; continue; } File.Copy(f, Path.Combine(dir, k + ".desfeito"), true); if (before == null) File.Delete(f); else Put(f, File.ReadAllBytes(bk)); back++; }
                        else if (op == "delete") { if (there) continue; Put(f, File.ReadAllBytes(bk)); back++; }
                        else if (op == "move") { if (there || !File.Exists(to)) continue; if (ShaOf(to) != before) { left++; continue; } File.Move(to, f); back++; }
                    }
                    catch (Exception e) { left++; Core.Log("Recuperacao de " + id + ": " + e.Message); }
                }
                m["state"] = left == 0 ? "interrompida" : "interrompida_conferir"; SaveMeta(dir, m);
                Audit.Note("Astral", "alteração interrompida", w.Name + " | " + id + " | desfeitos: " + back + " | para conferir: " + left, left == 0); Core.Log("Alteracao " + id + " foi interrompida por uma queda; arquivos desfeitos: " + back + ", para conferir: " + left + ".");
            }
        }
        public void SessionEnded(Session s) { } // tarefas longas seguem durante uma queda; PARAR TUDO, Desconectar e Revogar encerram
        public void Revoke(string device) { Interlocked.Increment(ref epoch); StopJobs(j => device == null || j.DeviceId == device, "permissão revogada no Ally"); }
        public static int Running { get { if (self == null) return 0; lock (self.gate) return self.jobs.Values.Count(j => j.State == "rodando" || j.State == "pausada"); } }
        public static string RunningNames { get { lock (self.gate) return string.Join(", ", self.jobs.Values.Where(j => j.State == "rodando" || j.State == "pausada").Select(j => j.Name).ToArray()); } }
        static void Fire() { Action h = JobsChanged; if (h != null) try { h(); } catch { } }

        public static void StopJobs(Func<Job, bool> which, string why)
        {
            if (self == null) return;
            List<Job> l; lock (self.gate) l = self.jobs.Values.Where(which).ToList();
            foreach (Job j in l) j.Kill(why);
        }

        public object Handle(Session s, string type, Dictionary<string, object> m)
        {
            try
            {
                switch (type)
                {
                    case "work.stopall": Audit.Add(s.Device.Name, "parada de emergência", "pelo Mac", true); Revoke(s.Device.Id); return Core.D("ok", true);
                    case "work.list": return Core.D("ok", true, "boot", boot, "admin", CommandGuard.Elevated, "spaces", WorkStore.All().Select(w => Core.D("id", w.Id, "name", w.Name, "mode", w.Mode, "commands", w.Commands.Select(c => Core.D("id", c.Id, "name", c.Name, "line", (c.Exe + " " + c.Args).Trim())).ToArray(), "labs", Labs(w.Id))).ToArray());
                    case "work.jobs": lock (gate) return Core.D("ok", true, "jobs", jobs.Values.Where(j => j.DeviceId == s.Device.Id).Select(j => j.Info()).ToArray());
                    case "work.job": return GetJob(s, m).Read(Core.Num(m, "from", 0));
                    case "work.cancel": { Job j = GetJob(s, m); Audit.Add(s.Device.Name, "cancelar", j.Name, true); j.Kill("cancelada pelo Mac"); return Core.D("ok", true); }
                    case "work.pause": case "work.resume": { Job j = GetJob(s, m); bool ok = j.Suspend(type == "work.pause"); Audit.Add(s.Device.Name, type == "work.pause" ? "pausar" : "retomar", j.Name, ok); return Core.D("ok", ok, "job", j.Info()); }
                    case "work.status": { Dictionary<string, object> r; lock (gate) results.TryGetValue(s.Device.Id + "|" + Core.Str(m, "req"), out r); bool run; lock (gate) run = locks.ContainsKey("r" + s.Device.Id + "|" + Core.Str(m, "req")); return r == null ? Core.D("ok", false, "error", run ? "andamento" : "pendente_ou_desconhecido", "boot", boot) : Core.D("ok", true, "result", r); }
                    case "work.audit": return Core.D("ok", true, "intact", Audit.Verify() == null, "lines", Audit.Tail((int)Math.Max(1, Math.Min(300, Core.Num(m, "n", 100)))));
                }
                Place p = Open(m);
                switch (type)
                {
                    case "work.dir": return Dir(p, Core.Str(m, "path"));
                    case "work.read": return Read(s, p, m);
                    case "work.search": Audit.Add(s.Device.Name, "buscar", p.Space.Name + " | " + Core.Clean(Core.Str(m, "q"), 100), true); return Search(p, Core.Str(m, "q"), Core.Str(m, "ext"));
                    case "work.history": return Core.D("ok", true, "items", History(p.Space.Id).Take(200).ToArray());
                    case "work.before": return Before(p, Core.Str(m, "id"), Core.Str(m, "path"));
                    case "work.labdiff": return Core.D("ok", true, "changes", LabDiff(p).Select(c => Core.D("op", c.Op, "path", c.Rel)).ToArray());
                    case "work.change": return Later(s, p, m, () => ChangeFromMac(s, p, m));
                    case "work.revert": return Later(s, p, m, () => Revert(s, p, m));
                    case "work.run": return Later(s, p, m, () => Run(s, p, m));
                    case "work.lab": return Later(s, p, m, () => MakeLab(s, p));
                    case "work.promote": return Later(s, p, m, () => Promote(s, p));
                    case "work.labdrop": return Later(s, p, m, () => DropLab(s, p));
                }
            }
            catch (WorkError e) { return Core.D("ok", false, "error", e.Message); }
            catch (UnauthorizedAccessException) { return Core.D("ok", false, "error", "sem_acesso"); }
            catch (IOException e) { return Core.D("ok", false, "error", e.Message); }
            return Core.D("ok", false, "error", "tipo_desconhecido");
        }

        /* ---------- lugar: pasta autorizada ou copia experimental dela ---------- */
        sealed class Place { public Workspace Space; public string Root, Mode, Lab; }

        Place Open(Dictionary<string, object> m)
        {
            Workspace w = WorkStore.Find(Core.Str(m, "ws") ?? ""); if (w == null) throw new WorkError("pasta_nao_autorizada");
            string ask = Core.Str(m, "mode") ?? w.Mode, lab = Core.Str(m, "lab"); string[] order = { WorkStore.Observe, WorkStore.Assist, WorkStore.Lab, WorkStore.Auto };
            int a = Array.IndexOf(order, ask), max = Array.IndexOf(order, w.Mode); if (a < 0 || max < 0) throw new WorkError("modo_invalido");
            Place p = new Place { Space = w, Root = Path.GetFullPath(w.Path).TrimEnd('\\'), Mode = order[Math.Min(a, max)] };
            if (lab != null)
            {
                if (!Regex.IsMatch(lab, "^[0-9a-f]{12}$")) throw new WorkError("experimento_invalido");
                p.Lab = lab; p.Root = Path.Combine(LabDir, w.Id, lab, "copia"); if (!Directory.Exists(p.Root)) throw new WorkError("experimento_inexistente");
            }
            else if (!Directory.Exists(p.Root)) throw new WorkError("pasta_nao_encontrada");
            return p;
        }

        /// Caminho real dentro da pasta, sem sair por "..", unidade, fluxo alternativo ou atalho de pasta.
        static string Resolve(Place p, string rel, bool needRoot = false)
        {
            rel = (rel ?? "").Replace('/', '\\');
            if (rel.Length > 400 || rel.StartsWith("\\") || rel.IndexOfAny(new[] { ':', '*', '?', '"', '<', '>', '|' }) >= 0 || rel.Any(CommandGuard.Hidden)) throw new WorkError("caminho_invalido");
            foreach (string seg in rel.Split('\\')) if (Regex.IsMatch(seg, @"(?i)^(con|prn|aux|nul|com\d|lpt\d)(\.|$)") || (seg.Length > 0 && (seg.EndsWith(" ") || (seg.EndsWith(".") && seg != "." && seg != "..")))) throw new WorkError("caminho_invalido");
            string full = Path.GetFullPath(Path.Combine(p.Root, rel)).TrimEnd('\\');
            if (!(full + "\\").StartsWith(p.Root + "\\", StringComparison.OrdinalIgnoreCase)) throw new WorkError("fora_da_pasta_autorizada");
            if (needRoot && full.Length <= p.Root.Length) throw new WorkError("caminho_invalido");
            for (string c = full; c.Length > p.Root.Length; c = Path.GetDirectoryName(c))
                if ((File.Exists(c) || Directory.Exists(c)) && (File.GetAttributes(c) & FileAttributes.ReparsePoint) != 0) throw new WorkError("atalho_nao_permitido");
            return full;
        }
        static string Rel(Place p, string full) { return full.Substring(p.Root.Length).TrimStart('\\').Replace('\\', '/'); }

        static readonly Regex secret = new Regex(@"(?i)(^|[\\/])(\.env(\..*)?|id_(rsa|dsa|ecdsa|ed25519).*|.*\.(pem|pfx|p12|key|kdbx|ppk)|credentials(\.json)?|\.npmrc|\.netrc|\.git-credentials|launcher_accounts.*\.json|secrets?\.(json|ya?ml|toml))$");
        // arquivos que executam algo: nunca alterados sem aprovacao, nem no modo autonomo
        static readonly Regex active = new Regex(@"(?i)(\.(exe|dll|com|scr|bat|cmd|ps1|psm1|psd1|vbs|vbe|wsf|msi|reg|lnk|url|hta|jar|sh|gradle|kts|command)$|(^|[\\/])(package\.json|pom\.xml|makefile|cmakelists\.txt|gradle\.properties|gradle-wrapper\.properties|build\.xml|setup\.py|conftest\.py|\.git([\\/].*)?)$)");

        /* ---------- leitura ---------- */
        static object Dir(Place p, string rel)
        {
            string d = Resolve(p, rel); if (!Directory.Exists(d)) throw new WorkError("nao_encontrado");
            List<object> o = new List<object>(); bool more = false;
            foreach (FileSystemInfo f in new DirectoryInfo(d).EnumerateFileSystemInfos().OrderBy(x => x is FileInfo).ThenBy(x => x.Name, StringComparer.CurrentCultureIgnoreCase))
            {
                if (o.Count >= 2000) { more = true; break; }
                if ((f.Attributes & FileAttributes.ReparsePoint) != 0) continue;
                FileInfo fi = f as FileInfo; o.Add(Core.D("n", f.Name, "d", fi == null, "s", fi == null ? 0 : fi.Length, "m", f.LastWriteTime.ToString("s")));
            }
            return Core.D("ok", true, "path", Rel(p, d), "items", o.ToArray(), "more", more);
        }

        static string ShaOf(string file) { using (SHA256 h = SHA256.Create()) using (FileStream f = new FileStream(file, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete)) return LinkCrypto.Hex(h.ComputeHash(f)); }

        object Read(Session s, Place p, Dictionary<string, object> m)
        {
            string f = Resolve(p, Core.Str(m, "path"), true); if (!File.Exists(f)) throw new WorkError("nao_encontrado");
            if (secret.IsMatch(Rel(p, f))) { Audit.Add(s.Device.Name, "ler", "recusado: " + Rel(p, f), false); throw new WorkError("arquivo_sensivel"); }
            Audit.Add(s.Device.Name, "ler", p.Space.Name + " | " + Rel(p, f), true);
            long size = new FileInfo(f).Length, tail = Core.Num(m, "tail", 0), from = 0; const int Max = 2 * 1048576;
            if (tail > 0) from = Math.Max(0, size - Math.Min(tail, Max)); else if (size > Max) throw new WorkError("arquivo_grande");
            byte[] b;
            using (FileStream x = new FileStream(f, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete)) { x.Position = from; b = new byte[(int)Math.Min(Max, x.Length - from)]; int n = 0, r; while (n < b.Length && (r = x.Read(b, n, b.Length - n)) > 0) n += r; if (n < b.Length) Array.Resize(ref b, n); }
            string text = from > 0 ? Encoding.UTF8.GetString(b) : Text(b);
            return Core.D("ok", true, "path", Rel(p, f), "size", size, "from", from, "sha", from == 0 ? Sha(b) : null, "text", text, "data", text == null ? Convert.ToBase64String(b) : null);
        }
        static string Sha(byte[] b) { using (SHA256 h = SHA256.Create()) return LinkCrypto.Hex(h.ComputeHash(b)); }

        /// Texto UTF-8 que volta exatamente igual; senao null (tratado como binario, para nunca corromper ao salvar).
        static string Text(byte[] b)
        {
            if (Array.IndexOf(b, (byte)0) >= 0) return null;
            try { string t = new UTF8Encoding(false, true).GetString(b); return t; } catch (ArgumentException) { return null; }
        }

        static IEnumerable<FileInfo> Walk(string root)
        {
            Stack<string> st = new Stack<string>(); st.Push(root);
            while (st.Count > 0)
            {
                string d = st.Pop(); FileSystemInfo[] l; try { l = new DirectoryInfo(d).GetFileSystemInfos(); } catch (UnauthorizedAccessException) { continue; } catch (IOException) { continue; }
                foreach (FileSystemInfo f in l) { if ((f.Attributes & FileAttributes.ReparsePoint) != 0) continue; FileInfo fi = f as FileInfo; if (fi != null) yield return fi; else st.Push(f.FullName); }
            }
        }

        static object Search(Place p, string q, string ext)
        {
            if (string.IsNullOrEmpty(q) || q.Length > 200) throw new WorkError("busca_invalida");
            List<object> hits = new List<object>(); Stopwatch sw = Stopwatch.StartNew(); int n = 0; bool part = false;
            foreach (FileInfo f in Walk(p.Root))
            {
                if (hits.Count >= 200 || sw.ElapsedMilliseconds > 8000) { part = true; break; }
                string rel = Rel(p, f.FullName); if (secret.IsMatch(rel) || rel.StartsWith(".git/") || f.Length > 1048576 || (!string.IsNullOrEmpty(ext) && !f.Extension.TrimStart('.').Equals(ext.TrimStart('.'), StringComparison.OrdinalIgnoreCase))) continue;
                n++; string t; try { t = Text(File.ReadAllBytes(f.FullName)); } catch (IOException) { continue; } catch (UnauthorizedAccessException) { continue; }
                if (f.Name.IndexOf(q, StringComparison.OrdinalIgnoreCase) >= 0) hits.Add(Core.D("path", rel, "line", 0, "text", "(nome do arquivo)"));
                if (t == null || t.IndexOf(q, StringComparison.OrdinalIgnoreCase) < 0) continue;
                string[] ls = t.Split('\n'); int c = 0;
                for (int i = 0; i < ls.Length && c < 5; i++) if (ls[i].IndexOf(q, StringComparison.OrdinalIgnoreCase) >= 0) { c++; string x = ls[i].Trim(); hits.Add(Core.D("path", rel, "line", i + 1, "text", x.Length > 200 ? x.Substring(0, 200) : x)); }
            }
            return Core.D("ok", true, "hits", hits.ToArray(), "files", n, "partial", part);
        }

        /* ---------- pedidos que podem esperar aprovacao ---------- */
        object Later(Session s, Place p, Dictionary<string, object> m, Func<Dictionary<string, object>> act)
        {
            if (p.Mode == WorkStore.Observe) { Audit.Add(s.Device.Name, "recusado pelo modo", Core.Str(m, "t") + " em " + p.Space.Name, false); throw new WorkError("modo_observacao"); }
            if (p.Mode == WorkStore.Lab && p.Lab == null && Core.Str(m, "t") != "work.lab") throw new WorkError("use_o_experimento");
            string req = Core.Str(m, "req"); if (req == null || !Regex.IsMatch(req, "^[0-9a-zA-Z-]{6,40}$")) throw new WorkError("req_invalido");
            string key = s.Device.Id + "|" + req; object lk;
            lock (gate)
            {
                Dictionary<string, object> old; if (results.TryGetValue(key, out old)) return Core.D("ok", true, "state", "pronto", "result", old); // pedido repetido apos queda: nao executa duas vezes
                if (locks.ContainsKey("r" + key)) return Core.D("ok", true, "state", "andamento");
                locks["r" + key] = null; if (!locks.TryGetValue(p.Space.Id, out lk)) locks[p.Space.Id] = lk = new object();
            }
            int ep = epoch;
            ThreadPool.QueueUserWorkItem(_ =>
            {
                Dictionary<string, object> r;
                try { lock (lk) { if (ep != epoch || Link.Paused) throw new WorkError("permissao_revogada"); current = ep; r = act(); r["ok"] = true; } }
                catch (WorkError e) { r = Core.D("ok", false, "error", e.Message); }
                catch (Exception e) { Core.Log("Trabalho remoto: " + e.Message); r = Core.D("ok", false, "error", e.Message); }
                lock (gate) { locks.Remove("r" + key); if (results.Count > 500) results.Clear(); results[key] = r; }
                Dictionary<string, object> ev = new Dictionary<string, object>(r); ev["req"] = req; PushTo(s.Device.Id, "work.result", ev);
            });
            return Core.D("ok", true, "state", "andamento", "req", req);
        }
        [ThreadStatic] static int current;

        static void PushTo(string device, string type, Dictionary<string, object> d) { foreach (Session x in Link.Sessions()) if (x.Device.Id == device) x.Push(type, new Dictionary<string, object>(d)); }

        void Approve(Session s, Place p, bool needed, string title, string text, string detail)
        {
            bool ok = true; detail = new string((detail ?? "").Select(c => c != '\r' && c != '\n' && c != '\t' && CommandGuard.Hidden(c) ? '\uFFFD' : c).ToArray()); // nada invisivel no que sera lido antes de aprovar
            if (needed) { PushTo(s.Device.Id, "work.asking", Core.D("title", title)); ok = Link.AskDetail(title, "\"" + s.Device.Name + "\" pede, em " + p.Space.Name + (p.Lab != null ? " (cópia experimental)" : "") + ":\n" + text, detail, 180); }
            if (ok && (current != epoch || Link.Paused || WorkStore.Find(p.Space.Id) == null)) throw new WorkError("permissao_revogada");
            Audit.Add(s.Device.Name, title, p.Space.Name + (p.Lab != null ? " [exp " + p.Lab + "]" : "") + " | " + text + (needed ? ok ? " | aprovado no Ally" : " | recusado no Ally" : " | autorizado pelo modo " + p.Mode), ok);
            if (!ok) throw new WorkError("recusado_no_ally");
        }

        /* ---------- alteracoes: tudo ou nada, com backup e reversao ---------- */
        sealed class Change { public string Op, Rel, Full, ToRel, ToFull, Before, After; public byte[] Data; public bool Existed; }

        Dictionary<string, object> ChangeFromMac(Session s, Place p, Dictionary<string, object> m)
        {
            object raw; m.TryGetValue("ops", out raw); IList ops = raw as IList; List<Change> l = new List<Change>();
            if (ops == null || ops.Count == 0 || ops.Count > 100) throw new WorkError("alteracoes_invalidas");
            foreach (object o in ops)
            {
                Dictionary<string, object> d = o as Dictionary<string, object>; string op = Core.Str(d, "op"), text = Core.Str(d, "text"), data = Core.Str(d, "data");
                Change c = new Change { Op = op, Full = Resolve(p, Core.Str(d, "path"), true) }; c.Rel = Rel(p, c.Full);
                if (secret.IsMatch(c.Rel)) throw new WorkError("arquivo_sensivel");
                if (Directory.Exists(c.Full)) throw new WorkError("e_uma_pasta: " + c.Rel);
                c.Existed = File.Exists(c.Full); if (c.Existed) c.Before = ShaOf(c.Full);
                string b = Core.Str(d, "base");
                if (b != null && b != (c.Before ?? "novo")) throw new WorkError("arquivo_mudou: " + c.Rel);
                if (op == "write") { if (c.Existed && b == null) throw new WorkError("leia_antes: " + c.Rel); try { c.Data = text != null ? LinkCrypto.Utf8(text) : Convert.FromBase64String(data ?? ""); } catch (FormatException) { throw new WorkError("dados_invalidos"); } if (c.Data.Length > 4 * 1048576) throw new WorkError("arquivo_grande"); }
                else if (op == "delete" || op == "move")
                {
                    if (!c.Existed) throw new WorkError("nao_encontrado: " + c.Rel);
                    if (op == "move") { c.ToFull = Resolve(p, Core.Str(d, "to"), true); c.ToRel = Rel(p, c.ToFull); if (secret.IsMatch(c.ToRel)) throw new WorkError("arquivo_sensivel"); if (File.Exists(c.ToFull) || Directory.Exists(c.ToFull)) throw new WorkError("destino_existe: " + c.ToRel); }
                }
                else throw new WorkError("operacao_invalida");
                if (l.Any(x => Same(x.Full, c.Full) || Same(x.ToFull, c.Full) || (c.ToFull != null && (Same(x.Full, c.ToFull) || Same(x.ToFull, c.ToFull))))) throw new WorkError("arquivo_repetido: " + c.Rel);
                l.Add(c);
            }
            return ApplyAsked(s, p, l, Core.Str(m, "why") ?? "", "Alterar arquivos", p.Mode == WorkStore.Assist);
        }
        static bool Same(string a, string b) { return a != null && b != null && a.Equals(b, StringComparison.OrdinalIgnoreCase); }

        Dictionary<string, object> ApplyAsked(Session s, Place p, List<Change> l, string why, string title, bool ask)
        {
            why = Core.Clean(why, 300);
            bool run = l.Any(c => active.IsMatch(c.Rel) || (c.ToRel != null && active.IsMatch(c.ToRel))), big = l.Count > 30 || l.Count(c => c.Op == "delete") > 5;
            string names = string.Join(", ", l.Take(4).Select(c => Verb(c) + " " + c.Rel).ToArray()) + (l.Count > 4 ? " e mais " + (l.Count - 4) : "");
            Approve(s, p, ask || run || big, title, (run ? "ATENÇÃO: inclui arquivo que pode executar ações.\n" : "") + names + (why.Length > 0 ? "\nMotivo: " + why : ""), string.Join("\r\n", l.Select(Preview).ToArray()));
            return Apply(s.Device.Name, p, l, why);
        }
        static string Verb(Change c) { return c.Op == "write" ? c.Existed ? "editar" : "criar" : c.Op == "delete" ? "excluir" : "mover"; }

        static string Preview(Change c)
        {
            string head = "=== " + Verb(c) + ": " + c.Rel + (c.ToRel != null ? " -> " + c.ToRel : "");
            if (c.Op != "write") return head + "\r\n";
            string now = Text(c.Data), old = c.Existed && new FileInfo(c.Full).Length < 2 * 1048576 ? Text(File.ReadAllBytes(c.Full)) : "";
            if (now == null || old == null) return head + " (" + c.Data.Length + " bytes, binario)\r\n";
            string[] a = old.Split('\n'), b = now.Split('\n'); int i = 0, j = 0;
            while (i < a.Length && i < b.Length && a[i] == b[i]) i++;
            while (j < a.Length - i && j < b.Length - i && a[a.Length - 1 - j] == b[b.Length - 1 - j]) j++;
            StringBuilder o = new StringBuilder(head + " (a partir da linha " + (i + 1) + ")\r\n");
            foreach (string x in a.Skip(i).Take(a.Length - i - j)) o.Append("- ").Append(x.TrimEnd('\r')).Append("\r\n");
            foreach (string x in b.Skip(i).Take(b.Length - i - j)) o.Append("+ ").Append(x.TrimEnd('\r')).Append("\r\n");
            return o.ToString();
        }

        static Dictionary<string, object> Apply(string who, Place p, List<Change> l, string why)
        {
            string id = DateTime.Now.ToString("yyyyMMdd-HHmmss") + "-" + LinkCrypto.Hex(LinkCrypto.Random(3)), dir = Path.Combine(HistoryDir, p.Space.Id, id); Directory.CreateDirectory(dir);
            for (int i = 0; i < l.Count; i++) // backup de tudo e nova conferencia ANTES da primeira mudanca
            {
                Change c = l[i];
                if (!Same(Resolve(p, c.Rel, true), c.Full) || (c.ToFull != null && !Same(Resolve(p, c.ToRel, true), c.ToFull))) throw new WorkError("fora_da_pasta_autorizada"); // a pasta pode ter virado atalho enquanto a pergunta estava aberta
                if (File.Exists(c.Full) != c.Existed) throw new WorkError("arquivo_mudou: " + c.Rel);
                if (c.Existed) { string bk = Path.Combine(dir, i + ".antes"); File.Copy(c.Full, bk); if (ShaOf(bk) != c.Before) throw new WorkError("arquivo_mudou: " + c.Rel); }
                c.After = c.Op == "write" ? Sha(c.Data) : c.Op == "move" ? c.Before : null;
            }
            Dictionary<string, object> meta = Core.D("id", id, "t", DateTime.Now.ToString("s"), "who", who, "why", why, "lab", p.Lab, "state", "aplicando", "ops", l.Select(c => Core.D("op", c.Op, "path", c.Rel, "to", c.ToRel, "before", c.Before, "after", c.After)).ToArray());
            SaveMeta(dir, meta); int done = 0;
            try
            {
                foreach (Change c in l)
                {
                    if (c.Op == "write") { Directory.CreateDirectory(Path.GetDirectoryName(c.Full)); Put(c.Full, c.Data); }
                    else if (c.Op == "delete") File.Delete(c.Full);
                    else { Directory.CreateDirectory(Path.GetDirectoryName(c.ToFull)); File.Move(c.Full, c.ToFull); }
                    done++;
                }
            }
            catch (Exception e)
            {
                for (int i = done - 1; i >= 0; i--) { Change c = l[i]; try { if (c.Op == "move") File.Move(c.ToFull, c.Full); else if (c.Existed) Put(c.Full, File.ReadAllBytes(Path.Combine(dir, i + ".antes"))); else File.Delete(c.Full); } catch (Exception x) { Core.Log("Ao desfazer " + c.Rel + ": " + x.Message + ". Copia em " + dir); } }
                meta["state"] = "falhou"; SaveMeta(dir, meta); Audit.Add(who, "alteracao falhou", id + " | " + e.Message, false); throw new WorkError("nada_foi_alterado: " + e.Message);
            }
            meta["state"] = "aplicada"; SaveMeta(dir, meta); Core.Log("Alteracao remota " + id + " em " + p.Space.Name + ": " + l.Count + " arquivo(s).");
            return Core.D("change", id, "files", l.Select(c => Core.D("path", c.ToRel ?? c.Rel, "sha", c.After)).ToArray());
        }

        static void Put(string file, byte[] data) // grava ao lado e troca: nunca deixa arquivo pela metade
        {
            string t = file + ".eclipse-" + LinkCrypto.Hex(LinkCrypto.Random(4)); File.WriteAllBytes(t, data);
            try { if (!File.Exists(file)) File.Move(t, file); else try { File.Replace(t, file, null); } catch (UnauthorizedAccessException) { Core.Swap(t, file); } } catch { File.Delete(t); throw; }
        }
        static void SaveMeta(string dir, object meta) { File.WriteAllText(Path.Combine(dir, "info.json"), Core.ToJson(meta), new UTF8Encoding(false)); }
        static Dictionary<string, object> LoadMeta(string ws, string id)
        {
            if (id == null || !Regex.IsMatch(id, "^[0-9]{8}-[0-9]{6}-[0-9a-f]{6}$")) throw new WorkError("alteracao_invalida");
            string f = Path.Combine(HistoryDir, ws, id, "info.json"); if (!File.Exists(f)) throw new WorkError("alteracao_inexistente"); return Core.FromJson(File.ReadAllText(f));
        }
        static IEnumerable<object> History(string ws)
        {
            string d = Path.Combine(HistoryDir, ws); if (!Directory.Exists(d)) yield break;
            foreach (string x in Directory.GetDirectories(d).OrderByDescending(x => x)) { Dictionary<string, object> m = null; try { m = LoadMeta(ws, Path.GetFileName(x)); } catch (Exception) { } if (m != null) yield return m; }
        }

        static object Before(Place p, string id, string rel)
        {
            Dictionary<string, object> m = LoadMeta(p.Space.Id, id); int i = 0;
            foreach (object o in (IList)m["ops"]) { Dictionary<string, object> d = (Dictionary<string, object>)o; if (Core.Str(d, "path") == rel) { string f = Path.Combine(HistoryDir, p.Space.Id, id, i + ".antes"); if (!File.Exists(f)) return Core.D("ok", true, "text", "", "created", true); byte[] b = File.ReadAllBytes(f); return Core.D("ok", true, "text", b.Length > 2 * 1048576 ? null : Text(b)); } i++; }
            throw new WorkError("nao_encontrado");
        }

        Dictionary<string, object> Revert(Session s, Place p, Dictionary<string, object> m)
        {
            string id = Core.Str(m, "id"); Dictionary<string, object> meta = LoadMeta(p.Space.Id, id);
            if (Core.Str(meta, "state") != "aplicada") throw new WorkError("ja_revertida_ou_falhou");
            if (Core.Str(meta, "lab") != p.Lab) throw new WorkError(Core.Str(meta, "lab") == null ? "alteracao_da_pasta_original" : "alteracao_de_um_experimento");
            List<Change> l = new List<Change>(); int i = 0;
            foreach (object o in (IList)meta["ops"])
            {
                Dictionary<string, object> d = (Dictionary<string, object>)o; string op = Core.Str(d, "op"), path = Core.Str(d, "path"), to = Core.Str(d, "to"), after = Core.Str(d, "after"), bk = Path.Combine(HistoryDir, p.Space.Id, id, i++ + ".antes");
                string now = Resolve(p, to ?? path, true); bool there = File.Exists(now);
                if (after == null ? there : !there || ShaOf(now) != after) throw new WorkError("mudou_depois: " + (to ?? path)); // nunca apaga trabalho mais novo
                Change c = new Change { Full = now, Rel = to ?? path, Existed = there, Before = after };
                if (op == "move") { c.Op = "move"; c.ToFull = Resolve(p, path, true); c.ToRel = path; if (File.Exists(c.ToFull)) throw new WorkError("destino_existe: " + path); }
                else if (Core.Str(d, "before") == null) c.Op = "delete";
                else { c.Op = "write"; c.Data = File.ReadAllBytes(bk); }
                l.Add(c);
            }
            Dictionary<string, object> r = ApplyAsked(s, p, l, "desfazer " + id, "Desfazer alteração", p.Mode == WorkStore.Assist);
            meta["state"] = "revertida"; SaveMeta(Path.Combine(HistoryDir, p.Space.Id, id), meta); return r;
        }

        /* ---------- experimento: copia separada; o original so muda com aprovacao ---------- */
        static object[] Labs(string ws) { string d = Path.Combine(LabDir, ws); return Directory.Exists(d) ? Directory.GetDirectories(d).Where(x => Directory.Exists(Path.Combine(x, "copia"))).Select(x => (object)Core.D("id", Path.GetFileName(x), "t", Directory.GetCreationTime(x).ToString("s"))).ToArray() : new object[0]; }

        Dictionary<string, object> MakeLab(Session s, Place p)
        {
            if (p.Lab != null) throw new WorkError("ja_e_um_experimento");
            List<FileInfo> l = Walk(p.Root).ToList(); long size = l.Sum(f => f.Length), free = Core.FreeSpace(LabDir);
            if (size > 8L << 30) throw new WorkError("pasta_grande_demais"); if (free < size + (5L << 30)) throw new WorkError("sem_espaco_no_ally");
            Approve(s, p, p.Mode == WorkStore.Assist, "Criar cópia experimental", l.Count + " arquivos, " + (size >> 20) + " MB", "");
            string id = LinkCrypto.Hex(LinkCrypto.Random(6)), root = Path.Combine(LabDir, p.Space.Id, id), tmp = Path.Combine(root, "copiando"); Directory.CreateDirectory(tmp);
            try { foreach (FileInfo f in l) { if (current != epoch || Link.Paused) throw new WorkError("permissao_revogada"); string rel = Rel(p, f.FullName); if (secret.IsMatch(rel)) continue; string t = Path.Combine(tmp, rel.Replace('/', '\\')); Directory.CreateDirectory(Path.GetDirectoryName(t)); File.Copy(f.FullName, t); } }
            catch { Directory.Delete(root, true); throw; }
            Directory.Move(tmp, Path.Combine(root, "copia"));
            return Core.D("lab", id, "files", l.Count, "mb", size >> 20);
        }

        static List<Change> LabDiff(Place p)
        {
            if (p.Lab == null) throw new WorkError("use_o_experimento");
            Place o = new Place { Space = p.Space, Root = Path.GetFullPath(p.Space.Path).TrimEnd('\\') }; List<Change> l = new List<Change>();
            foreach (FileInfo f in Walk(p.Root))
            {
                string rel = Rel(p, f.FullName), t = Path.Combine(o.Root, rel.Replace('/', '\\')); bool ex = File.Exists(t);
                if (ex && new FileInfo(t).Length == f.Length && ShaOf(t) == ShaOf(f.FullName)) continue;
                l.Add(new Change { Op = "write", Rel = rel, Full = t, Existed = ex }); if (l.Count > 500) break;
            }
            return l;
        }

        Dictionary<string, object> Promote(Session s, Place p)
        {
            List<Change> l = LabDiff(p); if (l.Count == 0) throw new WorkError("sem_diferencas"); if (l.Count > 100) throw new WorkError("diferencas_demais");
            Place o = new Place { Space = p.Space, Root = Path.GetFullPath(p.Space.Path).TrimEnd('\\'), Mode = p.Mode };
            foreach (Change c in l) { string from = Resolve(p, c.Rel, true); if (secret.IsMatch(c.Rel) || new FileInfo(from).Length > 4 * 1048576) throw new WorkError("arquivo_grande: " + c.Rel); Resolve(o, c.Rel, true); c.Data = File.ReadAllBytes(from); if (c.Existed) c.Before = ShaOf(c.Full); }
            return ApplyAsked(s, o, l, "levar o experimento " + p.Lab + " para a pasta original", "Aplicar experimento", true); // sempre pergunta
        }

        Dictionary<string, object> DropLab(Session s, Place p)
        {
            if (p.Lab == null) throw new WorkError("use_o_experimento");
            StopJobs(j => j.Lab == p.Lab, "experimento descartado"); Approve(s, p, p.Mode == WorkStore.Assist, "Descartar cópia experimental", p.Lab, "");
            Directory.Delete(Path.Combine(LabDir, p.Space.Id, p.Lab), true); return Core.D("lab", p.Lab);
        }

        /* ---------- comandos ---------- */
        Job GetJob(Session s, Dictionary<string, object> m) { Job j; lock (gate) jobs.TryGetValue(Core.Str(m, "job") ?? "", out j); if (j == null || j.DeviceId != s.Device.Id) throw new WorkError("tarefa_inexistente"); return j; }

        Dictionary<string, object> Run(Session s, Place p, Dictionary<string, object> m)
        {
            if (CommandGuard.Elevated) throw new WorkError("astral_como_administrador");
            WorkCommand c = p.Space.Commands.FirstOrDefault(x => x.Id == Core.Str(m, "cmd")); bool free = c == null;
            if (free) { if (Core.Str(m, "cmd") != null) throw new WorkError("comando_nao_autorizado"); c = new WorkCommand { Exe = (Core.Str(m, "exe") ?? "").Trim(), Args = (Core.Str(m, "args") ?? "").Trim() }; c.Name = (c.Exe + " " + c.Args).Trim(); if (c.Name.Length > 80) c.Name = c.Name.Substring(0, 80); }
            string bad = CommandGuard.Check(c.Exe, c.Args); if (bad != null) { Audit.Add(s.Device.Name, "comando recusado", c.Exe + " " + c.Args, false); throw new WorkError(bad); }
            if (Running >= 3) throw new WorkError("muitas_tarefas");
            string exe = FindExe(p, c.Exe), line = exe + " " + c.Args;
            Approve(s, p, free || p.Mode == WorkStore.Assist, free ? "Executar comando novo" : "Executar comando", c.Name + (free ? "\nEste comando NÃO está na lista autorizada. Leia com atenção." : ""), line + "\r\n\r\nPasta: " + p.Root);
            Job j = new Job { Id = LinkCrypto.Hex(LinkCrypto.Random(6)), Name = c.Name, Ws = p.Space.Id, Lab = p.Lab, DeviceId = s.Device.Id, Device = s.Device.Name };
            j.Push = (t, d) => PushTo(j.DeviceId, t, d); j.Ended = () => { try { Audit.Add(j.Device, "comando terminou", j.Name + " | " + j.State + " | codigo " + j.Code + (j.Why == null ? "" : " | " + j.Why), j.Code == 0); } catch (WorkError) { } Fire(); };
            lock (gate) { foreach (string old in jobs.Values.Where(x => x.Finished != null).OrderBy(x => x.Finished).Take(Math.Max(0, jobs.Count - 30)).Select(x => x.Id).ToList()) jobs.Remove(old); jobs[j.Id] = j; }
            try { j.Start(exe, c.Args, p.Root); } catch (Exception e) { lock (gate) jobs.Remove(j.Id); throw new WorkError("nao_iniciou: " + e.Message); }
            if (current != epoch || Link.Paused) { j.Kill("permissão revogada no Ally"); throw new WorkError("permissao_revogada"); }
            Fire(); return Core.D("job", j.Id, "info", j.Info());
        }

        static string FindExe(Place p, string exe)
        {
            exe = exe.Trim('"'); bool ext = Regex.IsMatch(exe, @"(?i)\.(exe|com|bat|cmd)$");
            // um arquivo sem extensao criado na pasta (ex.: "git") nunca toma o lugar do programa autorizado de mesmo nome
            if (Path.IsPathRooted(exe)) { if (!ext || !File.Exists(exe) || exe.StartsWith("\\\\")) throw new WorkError("programa_nao_encontrado"); return Path.GetFullPath(exe); }
            if (exe.IndexOfAny(new[] { '/', '\\' }) >= 0 || (ext && File.Exists(Path.Combine(p.Root, exe)))) { string f = Resolve(p, exe, true); if (ext && File.Exists(f)) return f; throw new WorkError("programa_nao_encontrado"); }
            foreach (string d in (Environment.GetEnvironmentVariable("PATH") ?? "").Split(';')) foreach (string e in ext ? new[] { "" } : new[] { ".exe", ".cmd", ".bat" })
                try { if (Path.IsPathRooted(d.Trim())) { string f = Path.Combine(d.Trim(), exe + e); if (File.Exists(f)) return f; } } catch (ArgumentException) { }
            throw new WorkError("programa_nao_encontrado");
        }
    }

    /// Um programa em execucao, com todos os filhos presos ao mesmo grupo: encerrar o grupo encerra tudo.
    public sealed class Job
    {
        [StructLayout(LayoutKind.Sequential)] struct BASIC { public long PerProcess, PerJob; public uint Flags; public UIntPtr Min, Max; public uint Active; public UIntPtr Affinity; public uint Priority, Scheduling; }
        [StructLayout(LayoutKind.Sequential)] struct EXT { public BASIC Basic; public ulong a, b, c, d, e, f; public UIntPtr ProcMem, JobMem, PeakProc, PeakJob; }
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr CreateJobObject(IntPtr sa, string name);
        [DllImport("kernel32.dll", SetLastError = true)] static extern bool SetInformationJobObject(IntPtr job, int cls, ref EXT info, int size);
        [DllImport("kernel32.dll", SetLastError = true)] static extern bool QueryInformationJobObject(IntPtr job, int cls, IntPtr buf, int size, IntPtr ret);
        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct SI { public int cb; public string r, desktop, title; public int x, y, cx, cy, xc, yc, fill, flags; public short show, r2; public IntPtr r3, i, o, e; }
        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct SIX { public SI si; public IntPtr attrs; }
        [StructLayout(LayoutKind.Sequential)] struct PI { public IntPtr proc, thread; public int pid, tid; }
        [DllImport("kernel32.dll", SetLastError = true)] static extern bool InitializeProcThreadAttributeList(IntPtr l, int n, int f, ref IntPtr size);
        [DllImport("kernel32.dll", SetLastError = true)] static extern bool UpdateProcThreadAttribute(IntPtr l, uint f, IntPtr attr, IntPtr v, IntPtr size, IntPtr a, IntPtr b);
        [DllImport("kernel32.dll")] static extern void DeleteProcThreadAttributeList(IntPtr l);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool CreateProcess(string app, StringBuilder cmd, IntPtr pa, IntPtr ta, bool inherit, uint flags, IntPtr env, string dir, ref SIX si, out PI pi);
        [DllImport("kernel32.dll")] static extern uint WaitForSingleObject(IntPtr h, uint ms);
        [DllImport("kernel32.dll")] static extern bool GetExitCodeProcess(IntPtr h, out int code);
        [DllImport("kernel32.dll")] static extern bool TerminateJobObject(IntPtr job, uint code);
        [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
        [DllImport("ntdll.dll")] static extern int NtSuspendProcess(IntPtr p);
        [DllImport("ntdll.dll")] static extern int NtResumeProcess(IntPtr p);

        public string Id, Name, Ws, Lab, DeviceId, Device, Why; public volatile string State = "rodando"; public int? Code; public DateTime Started = DateTime.Now; public DateTime? Finished;
        public Action<string, Dictionary<string, object>> Push; public Action Ended;
        const int Keep = 600000; readonly StringBuilder text = new StringBuilder(); long total, sent; readonly object gate = new object();
        IntPtr proc, job; int readers = 2; readonly ManualResetEvent drained = new ManualResetEvent(false);

        public void Start(string exe, string args, string dir)
        {
            bool script = Regex.IsMatch(exe, @"(?i)\.(bat|cmd)$");
            string app = script ? Path.Combine(Environment.SystemDirectory, "cmd.exe") : exe; StringBuilder line = new StringBuilder("\"" + app + "\" " + (script ? "/d /s /c \"\"" + exe + "\" " + args + "\"" : args));
            IntPtr jb = CreateJobObject(IntPtr.Zero, null); EXT x = new EXT(); x.Basic.Flags = 0x2000; // ao fechar o Astral, nada fica para tras
            if (jb == IntPtr.Zero || !SetInformationJobObject(jb, 9, ref x, Marshal.SizeOf(typeof(EXT)))) throw new System.ComponentModel.Win32Exception();
            AnonymousPipeServerStream pin = new AnonymousPipeServerStream(PipeDirection.Out, HandleInheritability.Inheritable), pout = new AnonymousPipeServerStream(PipeDirection.In, HandleInheritability.Inheritable), perr = new AnonymousPipeServerStream(PipeDirection.In, HandleInheritability.Inheritable);
            IntPtr size = IntPtr.Zero; InitializeProcThreadAttributeList(IntPtr.Zero, 2, 0, ref size); IntPtr l = Marshal.AllocHGlobal(size), mem = Marshal.AllocHGlobal(64); bool started = false, listed = false;
            try
            {
                if (!InitializeProcThreadAttributeList(l, 2, 0, ref size)) throw new System.ComponentModel.Win32Exception(); listed = true;
                SIX si = new SIX(); si.si.cb = Marshal.SizeOf(typeof(SIX)); si.si.flags = 0x100; si.attrs = l; PI pi;
                si.si.i = pin.ClientSafePipeHandle.DangerousGetHandle(); si.si.o = pout.ClientSafePipeHandle.DangerousGetHandle(); si.si.e = perr.ClientSafePipeHandle.DangerousGetHandle();
                Marshal.WriteIntPtr(mem, jb); IntPtr hs = IntPtr.Add(mem, 16); Marshal.WriteIntPtr(hs, si.si.i); Marshal.WriteIntPtr(hs, IntPtr.Size, si.si.o); Marshal.WriteIntPtr(hs, 2 * IntPtr.Size, si.si.e);
                if (!UpdateProcThreadAttribute(l, 0, new IntPtr(0x2000D), mem, new IntPtr(IntPtr.Size), IntPtr.Zero, IntPtr.Zero) // JOB_LIST: ja nasce preso ao grupo, nenhum filho escapa
                    || !UpdateProcThreadAttribute(l, 0, new IntPtr(0x20002), hs, new IntPtr(3 * IntPtr.Size), IntPtr.Zero, IntPtr.Zero)) throw new System.ComponentModel.Win32Exception(); // HANDLE_LIST: so herda a entrada e as saidas dele
                lock (gate)
                {
                    if (State == "cancelada") throw new WorkError("permissao_revogada"); // parada pedida antes de comecar
                    if (!CreateProcess(app, line, IntPtr.Zero, IntPtr.Zero, true, 0x80000 | 0x8000000 | 0x4000, IntPtr.Zero, dir, ref si, out pi)) throw new System.ComponentModel.Win32Exception();
                    proc = pi.proc; job = jb; started = true; CloseHandle(pi.thread);
                }
            }
            finally
            {
                if (listed) DeleteProcThreadAttributeList(l); Marshal.FreeHGlobal(l); Marshal.FreeHGlobal(mem); pin.DisposeLocalCopyOfClientHandle(); pout.DisposeLocalCopyOfClientHandle(); perr.DisposeLocalCopyOfClientHandle(); pin.Dispose();
                if (!started) { CloseHandle(jb); pout.Dispose(); perr.Dispose(); }
            }
            foreach (Stream r in new Stream[] { pout, perr }) { StreamReader rr = new StreamReader(r, Encoding.Default); new Thread(() => { using (rr) Pump(rr); }) { IsBackground = true, Name = "job-out" }.Start(); }
            new Thread(Watch) { IsBackground = true, Name = "job" }.Start();
        }

        void Pump(StreamReader r)
        {
            char[] b = new char[8192]; int n;
            try { while ((n = r.Read(b, 0, b.Length)) > 0) lock (gate) { text.Append(b, 0, n); total += n; if (text.Length > Keep + 100000) text.Remove(0, text.Length - Keep); } } catch (Exception) { }
            if (Interlocked.Decrement(ref readers) == 0) drained.Set();
        }

        void Watch()
        {
            int low = 0;
            while (WaitForSingleObject(proc, 250) == 258)
            {
                Flush();
                try { if (++low % 40 == 0 && Core.FreeSpace(Core.DataDir) < 1L << 30) Kill("disco quase cheio"); } catch (Exception) { }
            }
            TerminateJobObject(job, 1); // filhos esquecidos pelo comando
            drained.WaitOne(3000); int c; if (GetExitCodeProcess(proc, out c)) Code = c;
            lock (gate) { if (State != "cancelada") State = Code == 0 ? "concluida" : "erro"; Finished = DateTime.Now; }
            Flush(); lock (gate) { CloseHandle(job); job = IntPtr.Zero; CloseHandle(proc); proc = IntPtr.Zero; }
            Push("work.job", Core.D("job", Info())); Ended();
        }

        void Flush()
        {
            Dictionary<string, object> d;
            lock (gate) { if (sent == total) return; long first = total - text.Length, from = Math.Max(sent, first); int at = (int)(from - first), n = Math.Min(text.Length - at, 32000); d = Core.D("job", Id, "from", from, "text", text.ToString(at, n)); sent = from + n; }
            Push("work.out", d);
        }

        public Dictionary<string, object> Read(long from) { lock (gate) { long first = total - text.Length; from = Math.Max(first, Math.Min(from, total)); int n = (int)Math.Min(200000, total - from); return Core.D("ok", true, "info", Info(), "from", from, "next", from + n, "total", total, "text", text.ToString((int)(from - first), n)); } }
        public Dictionary<string, object> Info() { return Core.D("id", Id, "name", Name, "ws", Ws, "lab", Lab, "state", State, "code", Code, "why", Why, "started", Started.ToString("s"), "secs", (int)((Finished ?? DateTime.Now) - Started).TotalSeconds, "total", total); }

        public void Kill(string why)
        {
            lock (gate) { if (job != IntPtr.Zero) TerminateJobObject(job, 1); if (Finished != null || State == "cancelada") return; State = "cancelada"; Why = why; }
        }

        public bool Suspend(bool on)
        {
            if (Finished != null || State == "cancelada" || (State == "pausada") == on) return false;
            int size = 8 + 8 * 512; IntPtr buf = Marshal.AllocHGlobal(size); bool any = false;
            try
            {
                if (!QueryInformationJobObject(job, 3, buf, size, IntPtr.Zero)) return false; // lista de processos do grupo
                int n = Marshal.ReadInt32(buf, 4);
                for (int i = 0; i < n; i++) try { using (Process q = Process.GetProcessById((int)Marshal.ReadInt64(buf, 8 + i * 8))) any |= (on ? NtSuspendProcess(q.Handle) : NtResumeProcess(q.Handle)) == 0; } catch (Exception) { }
            }
            finally { Marshal.FreeHGlobal(buf); }
            if (any) { State = on ? "pausada" : "rodando"; Push("work.job", Core.D("job", Info())); }
            return any;
        }
    }
}
