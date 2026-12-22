// Eclipse Link / Astral - utilitarios compartilhados
using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Web.Script.Serialization;

namespace EclipseLink
{
    public static class Core
    {
        public const string Version = "1.3.1";
        public const int Port = 8765;
        public const int Proto = 1;
        static readonly object logLock = new object();
        static readonly List<string> logTail = new List<string>();
        public static event Action<string> Logged;

        /// "Astral.exe --teste": so este aparelho alcanca o servidor, e tela, arquivos, comandos, imagens e provedores nem sao carregados.
        public static bool TestMode;
        internal static string DataRoot; // so os testes mudam
        public static string DataDir
        {
            get
            {
                string d = DataRoot ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "EclipseLink");
                Directory.CreateDirectory(d);
                return d;
            }
        }

        public static string InboxDir
        {
            get
            {
                string d = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "Downloads", "Eclipse Link");
                Directory.CreateDirectory(d);
                return d;
            }
        }

        /// Grava ao lado, confirma no disco e troca: uma queda no meio deixa o arquivo antigo ou o novo, nunca metade.
        public static void WriteAtomic(string file, byte[] data)
        {
            string t = file + ".tmp";
            using (FileStream f = new FileStream(t, FileMode.Create, FileAccess.Write, FileShare.None)) { f.Write(data, 0, data.Length); f.Flush(true); }
            Swap(t, file);
        }

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool GetDiskFreeSpaceEx(string dir, out long mine, out long total, out long free);
        /// Espaco livre medido pela propria pasta: nao precisa de acesso a raiz do disco e vale para discos montados em pastas.
        public static long FreeSpace(string dir)
        {
            long mine, total, free; if (!GetDiskFreeSpaceEx(dir.TrimEnd('\\') + "\\", out mine, out total, out free)) throw new IOException("Espaco livre nao medido: " + new System.ComponentModel.Win32Exception().Message); return mine;
        }

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool MoveFileEx(string from, string to, int flags);
        /// Troca numa operacao so, sem exigir permissao de alterar controles de acesso. Insiste um pouco se outro programa estiver lendo o arquivo.
        public static void Swap(string from, string to)
        {
            for (int i = 0; ; i++)
            {
                if (MoveFileEx(from, to, 1 | 8)) return; // REPLACE_EXISTING | WRITE_THROUGH
                int e = Marshal.GetLastWin32Error(); if (i == 5 || (e != 5 && e != 32 && e != 33)) throw new IOException("Troca do arquivo falhou: " + new System.ComponentModel.Win32Exception(e).Message);
                System.Threading.Thread.Sleep(30);
            }
        }

        /// Um arquivo ilegivel e guardado para analise, nunca apagado.
        public static void KeepDamaged(string file)
        {
            try { File.Copy(file, file + ".danificado-" + DateTime.Now.ToString("yyyyMMdd-HHmmss"), true); } catch (Exception e) { Log("Copia do arquivo danificado falhou: " + e.Message); }
        }

        public static JavaScriptSerializer NewJson()
        {
            JavaScriptSerializer j = new JavaScriptSerializer();
            j.MaxJsonLength = 64 * 1024 * 1024;
            return j;
        }

        public static string ToJson(object o) { return NewJson().Serialize(o); }

        public static Dictionary<string, object> FromJson(string s)
        {
            return NewJson().Deserialize<Dictionary<string, object>>(s);
        }

        public static Dictionary<string, object> D(params object[] kv)
        {
            Dictionary<string, object> d = new Dictionary<string, object>();
            for (int i = 0; i + 1 < kv.Length; i += 2) d[(string)kv[i]] = kv[i + 1];
            return d;
        }

        public static string Str(Dictionary<string, object> d, string k)
        {
            object v;
            if (d == null || !d.TryGetValue(k, out v) || v == null) return null;
            return v as string ?? Convert.ToString(v, System.Globalization.CultureInfo.InvariantCulture);
        }

        public static long Num(Dictionary<string, object> d, string k, long def)
        {
            object v;
            if (d == null || !d.TryGetValue(k, out v) || v == null) return def;
            try { return Convert.ToInt64(v); } catch { return def; }
        }

        /// Texto vindo da rede, pronto para mostrar ou registrar: sem quebras, controles nem caracteres invisiveis.
        public static string Clean(string s, int max)
        {
            StringBuilder b = new StringBuilder();
            foreach (char c in s ?? "") if (b.Length < max && c != '"' && !char.IsControl(c) && char.GetUnicodeCategory(c) != System.Globalization.UnicodeCategory.Format && c != '\u2028' && c != '\u2029') b.Append(c);
            return b.ToString().Trim();
        }

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        static extern Microsoft.Win32.SafeHandles.SafeFileHandle CreateFileW(string name, uint access, uint share, IntPtr sec, uint disp, uint flags, IntPtr tpl);
        /// Marca o arquivo como vindo de fora (Zone.Identifier), para o Windows e o SmartScreen continuarem avisando ao abrir.
        public static void MarkFromNetwork(string path)
        {
            try
            {
                using (Microsoft.Win32.SafeHandles.SafeFileHandle h = CreateFileW(path + ":Zone.Identifier", 0x40000000, 0, IntPtr.Zero, 2, 0x80, IntPtr.Zero))
                {
                    if (h.IsInvalid) throw new System.ComponentModel.Win32Exception();
                    byte[] b = Encoding.ASCII.GetBytes("[ZoneTransfer]\r\nZoneId=3\r\n");
                    using (FileStream f = new FileStream(h, FileAccess.Write)) f.Write(b, 0, b.Length);
                }
            }
            catch (Exception e) { Log("Marca de origem nao gravada em " + Path.GetFileName(path) + ": " + e.Message); }
        }

        public static void Log(string msg)
        {
            msg = (msg ?? "").Replace('\r', ' ').Replace('\n', ' '); // uma entrada nunca vira duas linhas
            string line = DateTime.Now.ToString("HH:mm:ss") + "  " + msg;
            lock (logLock)
            {
                logTail.Add(line);
                if (logTail.Count > 200) logTail.RemoveAt(0);
                try { FileInfo fi = new FileInfo(Path.Combine(DataDir, "astral.log")); if (fi.Exists && fi.Length > 1048576) { File.Copy(fi.FullName, fi.FullName + ".1", true); File.Delete(fi.FullName); } } catch { }
                try { File.AppendAllText(Path.Combine(DataDir, "astral.log"), DateTime.Now.ToString("yyyy-MM-dd ") + line + Environment.NewLine, Encoding.UTF8); } catch { }
            }
            Action<string> h = Logged;
            if (h != null) try { h(line); } catch { }
        }

        public static string[] LogTail(int n)
        {
            lock (logLock)
            {
                int start = Math.Max(0, logTail.Count - n);
                return logTail.GetRange(start, logTail.Count - start).ToArray();
            }
        }
    }
}
