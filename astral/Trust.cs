// Eclipse Link - dispositivos confiaveis (pareados e confirmados nos dois lados)
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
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
        static string FilePath { get { return Path.Combine(Core.DataDir, "confiaveis.bin"); } }
        static string OldPath { get { return Path.Combine(Core.DataDir, "trusted.json"); } } // ate a versao 1.2.1, sem protecao
        /// Lista ilegivel: ninguem e aceito por ela e o pareamento nao se abre sozinho.
        public static bool Damaged;

        public static void Load()
        {
            lock (gate)
            {
                Damaged = false; list = new List<TrustedDevice>(); string from = File.Exists(FilePath) ? FilePath : OldPath;
                try
                {
                    if (File.Exists(from))
                    {
                        string t = from == OldPath ? File.ReadAllText(from, Encoding.UTF8) : Encoding.UTF8.GetString(ProtectedData.Unprotect(File.ReadAllBytes(from), null, DataProtectionScope.CurrentUser));
                        list = Core.NewJson().Deserialize<List<TrustedDevice>>(t); if (list == null) throw new InvalidDataException("vazia");
                    }
                }
                catch (Exception e) { Core.Log("Lista de confiaveis ilegivel: " + e.Message); Damaged = true; Core.KeepDamaged(from); list = new List<TrustedDevice>(); }
                list.RemoveAll(d => d == null || !d.Confirmed || d.Id == null || d.Pub == null); // pareamento que ficou pela metade nao atravessa um reinicio
                if (!Damaged && from == OldPath && File.Exists(OldPath)) try { Save(); File.Move(OldPath, OldPath + ".migrado-" + DateTime.Now.ToString("yyyyMMdd-HHmmss")); Core.Log("Lista de confiaveis agora protegida pelo Windows; a antiga foi guardada."); } catch (Exception e) { Core.Log("Migracao da lista: " + e.Message); }
            }
        }

        static void Save()
        {
            Core.WriteAtomic(FilePath, ProtectedData.Protect(Encoding.UTF8.GetBytes(Core.ToJson(list)), null, DataProtectionScope.CurrentUser));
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
