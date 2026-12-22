// Eclipse Link - identidade, acordo de chaves e envelope criptografado
// ECDH P-256 (chaves de longo prazo) -> K = SHA-256(Z)
// Sessao: encKey/macKey = HMAC-SHA256(K, "enc|nE|nA" / "mac|nE|nA")
// Envelope: AES-256-CBC + HMAC-SHA256 (encrypt-then-MAC) com contador anti-replay
using System;
using System.Collections.Generic;
using System.IO;
using System.Security.Cryptography;
using System.Text;

namespace EclipseLink
{
    public sealed class Identity
    {
        public string Id;
        public ECDiffieHellman Key;
        public string PublicRaw; // base64 de 0x04|X|Y (formato raw do WebCrypto)
        public static bool Replaced; // a anterior estava ilegivel: a central de seguranca avisa

        public static Identity LoadOrCreate()
        {
            string file = Path.Combine(Core.DataDir, "identity.bin");
            Identity me = new Identity();
            if (File.Exists(file))
            {
                try
                {
                    byte[] plain = ProtectedData.Unprotect(File.ReadAllBytes(file), null, DataProtectionScope.CurrentUser);
                    Dictionary<string, object> d = Core.FromJson(Encoding.UTF8.GetString(plain));
                    ECParameters p = new ECParameters();
                    p.Curve = ECCurve.NamedCurves.nistP256;
                    p.D = Convert.FromBase64String(Core.Str(d, "d"));
                    p.Q = new ECPoint { X = Convert.FromBase64String(Core.Str(d, "x")), Y = Convert.FromBase64String(Core.Str(d, "y")) };
                    me.Key = ECDiffieHellman.Create(p);
                    me.Id = Core.Str(d, "id");
                }
                catch (Exception e) { Core.Log("Identidade ilegivel, gerando nova: " + e.Message); me.Key = null; Replaced = true; Core.KeepDamaged(file); }
            }
            if (me.Key == null)
            {
                me.Key = ECDiffieHellman.Create(ECCurve.NamedCurves.nistP256);
                me.Id = LinkCrypto.Hex(LinkCrypto.Random(16));
                ECParameters p = me.Key.ExportParameters(true);
                string json = Core.ToJson(Core.D("id", me.Id, "d", Convert.ToBase64String(p.D), "x", Convert.ToBase64String(p.Q.X), "y", Convert.ToBase64String(p.Q.Y)));
                Core.WriteAtomic(file, ProtectedData.Protect(Encoding.UTF8.GetBytes(json), null, DataProtectionScope.CurrentUser));
                Core.Log("Nova identidade criada (protegida pelo Windows DPAPI).");
            }
            ECParameters pub = me.Key.ExportParameters(false);
            byte[] raw = new byte[65];
            raw[0] = 4;
            Buffer.BlockCopy(pub.Q.X, 0, raw, 1, 32);
            Buffer.BlockCopy(pub.Q.Y, 0, raw, 33, 32);
            me.PublicRaw = Convert.ToBase64String(raw);
            return me;
        }
    }

    public static class LinkCrypto
    {
        static readonly RandomNumberGenerator rng = RandomNumberGenerator.Create();

        public static readonly string[] Words = {
            "Lua","Sol","Cometa","Estrela","Nebulosa","Orbita","Aurora","Eclipse",
            "Raposa","Lobo","Coruja","Falcao","Golfinho","Tigre","Panda","Lince",
            "Cristal","Rubi","Safira","Jade","Ambar","Perola","Opala","Topazio",
            "Trovao","Chuva","Vento","Neve","Brisa","Onda","Rio","Vulcao",
            "Bussola","Mapa","Ancora","Farol","Ponte","Torre","Castelo","Portal",
            "Violino","Piano","Tambor","Flauta","Harpa","Sino","Eco","Ritmo",
            "Maca","Uva","Limao","Kiwi","Manga","Cereja","Coco","Figo",
            "Pixel","Robo","Foguete","Satelite","Radar","Codigo","Chave","Escudo" };

        public static byte[] Random(int n) { byte[] b = new byte[n]; rng.GetBytes(b); return b; }

        public static string Hex(byte[] b)
        {
            StringBuilder s = new StringBuilder(b.Length * 2);
            foreach (byte x in b) s.Append(x.ToString("x2"));
            return s.ToString();
        }

        public static byte[] Utf8(string s) { return Encoding.UTF8.GetBytes(s); }

        public static byte[] Hmac(byte[] key, string msg)
        {
            using (HMACSHA256 h = new HMACSHA256(key)) return h.ComputeHash(Utf8(msg));
        }

        public static string HmacB64(byte[] key, string msg) { return Convert.ToBase64String(Hmac(key, msg)); }

        public static bool FixedEquals(string a, string b)
        {
            if (a == null || b == null) return false;
            byte[] x = Utf8(a), y = Utf8(b);
            if (x.Length != y.Length) return false;
            int diff = 0;
            for (int i = 0; i < x.Length; i++) diff |= x[i] ^ y[i];
            return diff == 0;
        }

        /// K = SHA-256(Z), Z = coordenada X do segredo ECDH.
        public static byte[] SharedKey(Identity me, string peerPublicRaw)
        {
            byte[] raw = Convert.FromBase64String(peerPublicRaw);
            if (raw.Length != 65 || raw[0] != 4) throw new CryptographicException("Chave publica invalida");
            byte[] x = new byte[32], y = new byte[32];
            Buffer.BlockCopy(raw, 1, x, 0, 32);
            Buffer.BlockCopy(raw, 33, y, 0, 32);
            ECParameters p = new ECParameters();
            p.Curve = ECCurve.NamedCurves.nistP256;
            p.Q = new ECPoint { X = x, Y = y };
            using (ECDiffieHellman peer = ECDiffieHellman.Create(p))
                return me.Key.DeriveKeyFromHash(peer.PublicKey, HashAlgorithmName.SHA256);
        }

        /// Mistura um ECDH efemero: chaves novas a cada conexao (sigilo futuro).
        public static byte[] WithEphemeral(byte[] k, string peerEphemeral, out string myEphemeral)
        {
            Identity tmp = new Identity { Key = ECDiffieHellman.Create(ECCurve.NamedCurves.nistP256) };
            using (tmp.Key)
            {
                ECParameters pub = tmp.Key.ExportParameters(false);
                byte[] raw = new byte[65]; raw[0] = 4;
                Buffer.BlockCopy(pub.Q.X, 0, raw, 1, 32); Buffer.BlockCopy(pub.Q.Y, 0, raw, 33, 32);
                myEphemeral = Convert.ToBase64String(raw);
                byte[] z = SharedKey(tmp, peerEphemeral), m = new byte[k.Length + z.Length];
                Buffer.BlockCopy(k, 0, m, 0, k.Length); Buffer.BlockCopy(z, 0, m, k.Length, z.Length);
                using (SHA256 s = SHA256.Create()) return s.ComputeHash(m);
            }
        }

        /// O Mac se compromete com nE antes de conhecer nA: um intermediario nao consegue testar chaves ate as palavras coincidirem.
        public static string Commit(string nE, string pub) { using (SHA256 s = SHA256.Create()) return Convert.ToBase64String(s.ComputeHash(Utf8("eclipse-pair|" + nE + "|" + pub))); }

        /// Tres palavras derivadas de K e dos dois sorteios: iguais nos dois aparelhos se nao houver intermediario.
        public static string VerifyWords(byte[] k, string nE, string nA)
        {
            byte[] h = Hmac(k, "sas|" + nE + "|" + nA);
            return Words[h[0] % 64] + " · " + Words[h[1] % 64] + " · " + Words[h[2] % 64];
        }
    }

    /// Chaves de uma sessao e lacre/abertura de envelopes.
    public sealed class SessionKeys
    {
        readonly byte[] enc, mac;
        public SessionKeys(byte[] k, string nE, string nA)
        {
            enc = LinkCrypto.Hmac(k, "enc|" + nE + "|" + nA);
            mac = LinkCrypto.Hmac(k, "mac|" + nE + "|" + nA);
        }

        public string Proof(string label) { return LinkCrypto.HmacB64(mac, label); }

        public string Seal(string dir, long counter, string plaintext)
        {
            byte[] iv = LinkCrypto.Random(16);
            byte[] ct;
            using (Aes a = Aes.Create())
            {
                a.Key = enc; a.IV = iv; a.Mode = CipherMode.CBC; a.Padding = PaddingMode.PKCS7;
                using (ICryptoTransform t = a.CreateEncryptor()) { byte[] p = LinkCrypto.Utf8(plaintext); ct = t.TransformFinalBlock(p, 0, p.Length); }
            }
            string ivB = Convert.ToBase64String(iv), dB = Convert.ToBase64String(ct);
            string m = LinkCrypto.HmacB64(mac, dir + "|" + counter + "|" + ivB + "|" + dB);
            return Core.ToJson(Core.D("c", counter, "iv", ivB, "d", dB, "m", m));
        }

        /// Binario (quadros e imagens): iv(16) | AES-CBC | HMAC(32) sobre rotulo|iv|cifra.
        public byte[] SealBin(string label, byte[] plain)
        {
            byte[] iv = LinkCrypto.Random(16), ct;
            using (Aes a = Aes.Create())
            {
                a.Key = enc; a.IV = iv; a.Mode = CipherMode.CBC; a.Padding = PaddingMode.PKCS7;
                using (ICryptoTransform t = a.CreateEncryptor()) ct = t.TransformFinalBlock(plain, 0, plain.Length);
            }
            byte[] o = new byte[16 + ct.Length + 32], l = LinkCrypto.Utf8(label + "|");
            Buffer.BlockCopy(iv, 0, o, 0, 16); Buffer.BlockCopy(ct, 0, o, 16, ct.Length);
            using (HMACSHA256 h = new HMACSHA256(mac)) { h.TransformBlock(l, 0, l.Length, null, 0); h.TransformFinalBlock(o, 0, 16 + ct.Length); Buffer.BlockCopy(h.Hash, 0, o, 16 + ct.Length, 32); }
            return o;
        }

        /// Inverso de SealBin (usado pelo cliente de medicao).
        public byte[] OpenBin(string label, byte[] o)
        {
            int n = o.Length - 32; byte[] l = LinkCrypto.Utf8(label + "|");
            if (n < 32) throw new CryptographicException("Binario incompleto");
            using (HMACSHA256 h = new HMACSHA256(mac))
            {
                h.TransformBlock(l, 0, l.Length, null, 0); h.TransformFinalBlock(o, 0, n);
                int diff = 0; for (int i = 0; i < 32; i++) diff |= h.Hash[i] ^ o[n + i];
                if (diff != 0) throw new CryptographicException("Autenticacao do binario falhou");
            }
            byte[] iv = new byte[16]; Buffer.BlockCopy(o, 0, iv, 0, 16);
            using (Aes a = Aes.Create())
            {
                a.Key = enc; a.IV = iv; a.Mode = CipherMode.CBC; a.Padding = PaddingMode.PKCS7;
                using (ICryptoTransform t = a.CreateDecryptor()) return t.TransformFinalBlock(o, 16, n - 16);
            }
        }

        /// Retorna o texto ou lanca excecao se o MAC nao confere.
        public string Open(string dir, Dictionary<string, object> env, out long counter)
        {
            counter = Core.Num(env, "c", -1);
            string ivB = Core.Str(env, "iv"), dB = Core.Str(env, "d"), m = Core.Str(env, "m");
            if (counter < 0 || ivB == null || dB == null) throw new CryptographicException("Envelope incompleto");
            if (!LinkCrypto.FixedEquals(m, LinkCrypto.HmacB64(mac, dir + "|" + counter + "|" + ivB + "|" + dB)))
                throw new CryptographicException("Autenticacao do envelope falhou");
            using (Aes a = Aes.Create())
            {
                a.Key = enc; a.IV = Convert.FromBase64String(ivB); a.Mode = CipherMode.CBC; a.Padding = PaddingMode.PKCS7;
                using (ICryptoTransform t = a.CreateDecryptor()) { byte[] c = Convert.FromBase64String(dB); return Encoding.UTF8.GetString(t.TransformFinalBlock(c, 0, c.Length)); }
            }
        }
    }
}
