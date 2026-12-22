// Eclipse Link - dispositivos confiaveis (pareados e confirmados nos dois lados)
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;

namespace EclipseLink
{
    public sealed class TrustedDevice
    {
        public string Id, Name, Type, Pub, Since, LastSeen;
        public bool Confirmed;
    }

    public static class Trust
    {
        static readonly object gate = new object();
        static List<TrustedDevice> list = new List<TrustedDevice>();
        public static event Action Changed;
        static string FilePath { get { return Path.Combine(Core.DataDir, "trusted.json"); } }

        public static void Load()
        {
            lock (gate)
            {
                try { if (File.Exists(FilePath)) list = Core.NewJson().Deserialize<List<TrustedDevice>>(File.ReadAllText(FilePath, Encoding.UTF8)) ?? new List<TrustedDevice>(); }
                catch (Exception e) { Core.Log("Lista de confiaveis ilegivel: " + e.Message); list = new List<TrustedDevice>(); }
            }
        }

        static void Save()
        {
            string tmp = FilePath + ".tmp";
            File.WriteAllText(tmp, Core.ToJson(list), Encoding.UTF8);
            if (File.Exists(FilePath)) File.Replace(tmp, FilePath, null); else File.Move(tmp, FilePath);
        }

        static void Notify() { Action h = Changed; if (h != null) try { h(); } catch { } }

        public static TrustedDevice Find(string id)
        {
            lock (gate) return list.FirstOrDefault(d => d.Id == id);
        }

        public static List<TrustedDevice> All() { lock (gate) return list.ToList(); }

        public static void Upsert(TrustedDevice dev)
        {
            lock (gate) { list.RemoveAll(d => d.Id == dev.Id); list.Add(dev); Save(); }
            Notify();
        }

        public static void Confirm(string id)
        {
            lock (gate) { TrustedDevice d = list.FirstOrDefault(x => x.Id == id); if (d != null) { d.Confirmed = true; Save(); } }
            Notify();
        }

        public static void Touch(string id)
        {
            lock (gate) { TrustedDevice d = list.FirstOrDefault(x => x.Id == id); if (d != null) { d.LastSeen = DateTime.Now.ToString("s"); Save(); } }
        }

        public static void Remove(string id)
        {
            lock (gate) { list.RemoveAll(d => d.Id == id); Save(); }
            Notify();
        }
    }
}
