// Eclipse Link / Astral - utilitarios compartilhados
using System;
using System.Collections.Generic;
using System.IO;
using System.Text;
using System.Web.Script.Serialization;

namespace EclipseLink
{
    public static class Core
    {
        public const string Version = "1.0.0";
        public const int Port = 8765;
        public const int Proto = 1;
        static readonly object logLock = new object();
        static readonly List<string> logTail = new List<string>();
        public static event Action<string> Logged;

        public static string DataDir
        {
            get
            {
                string d = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "EclipseLink");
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

        public static void Log(string msg)
        {
            string line = DateTime.Now.ToString("HH:mm:ss") + "  " + msg;
            lock (logLock)
            {
                logTail.Add(line);
                if (logTail.Count > 200) logTail.RemoveAt(0);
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
