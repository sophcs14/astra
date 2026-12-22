// Eclipse Link - servidor HTTP minimo (sem netsh/admin) com suporte a Server-Sent Events
using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Threading;

namespace EclipseLink
{
    public sealed class HttpReq
    {
        public string Method, Path, Body = "";
        public Dictionary<string, string> Query = new Dictionary<string, string>();
        public Dictionary<string, string> Headers = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        public IPEndPoint Remote;
        public string Q(string k) { string v; return Query.TryGetValue(k, out v) ? v : null; }
    }

    public sealed class HttpRes
    {
        readonly Stream s;
        readonly object writeLock = new object();
        public bool Sent { get; private set; }
        public int Code { get; private set; }
        public HttpRes(Stream s) { this.s = s; }

        static readonly System.Text.RegularExpressions.Regex app = new System.Text.RegularExpressions.Regex(@"^http://(127\.0\.0\.1|localhost)(:\d{1,5})?$");
        /// So a pagina do Eclipse (servida pelo proprio Mac) pode falar com o Astral pelo navegador. Sites abertos na rede nao.
        public static bool OriginOk(string o) { return o == null || app.IsMatch(o); }
        public string Origin;
        string Common { get { return (Origin == null ? "" : "Access-Control-Allow-Origin: " + Origin + "\r\n") + Rest; } }
        const string Rest = "Access-Control-Allow-Headers: Content-Type\r\nAccess-Control-Allow-Methods: GET, POST, OPTIONS\r\nAccess-Control-Allow-Private-Network: true\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\n";

        static string Reason(int c)
        {
            switch (c) { case 200: return "OK"; case 204: return "No Content"; case 400: return "Bad Request"; case 401: return "Unauthorized"; case 403: return "Forbidden"; case 404: return "Not Found"; case 423: return "Locked"; case 409: return "Conflict"; case 413: return "Payload Too Large"; case 429: return "Too Many Requests"; case 503: return "Service Unavailable"; default: return "Error"; }
        }

        public void Send(int code, string contentType, string body)
        {
            if (Sent) return;
            Sent = true; Code = code;
            byte[] b = Encoding.UTF8.GetBytes(body ?? "");
            string head = "HTTP/1.1 " + code + " " + Reason(code) + "\r\n" + Common + "Content-Type: " + contentType + "\r\nContent-Length: " + b.Length + "\r\nConnection: close\r\n\r\n";
            byte[] h = Encoding.ASCII.GetBytes(head);
            try { s.Write(h, 0, h.Length); s.Write(b, 0, b.Length); s.Flush(); } catch { }
        }

        public void Bytes(byte[] b)
        {
            if (Sent) return;
            Sent = true;
            byte[] h = Encoding.ASCII.GetBytes("HTTP/1.1 200 OK\r\n" + Common + "Content-Type: application/octet-stream\r\nContent-Length: " + b.Length + "\r\nConnection: close\r\n\r\n");
            try { s.Write(h, 0, h.Length); s.Write(b, 0, b.Length); s.Flush(); } catch { }
        }

        public void Json(int code, object o) { Send(code, "application/json; charset=utf-8", Core.ToJson(o)); }
        public void Text(int code, string t) { Send(code, "text/plain; charset=utf-8", t); }

        public void StartSse()
        {
            Sent = true;
            byte[] h = Encoding.ASCII.GetBytes("HTTP/1.1 200 OK\r\n" + Common + "Content-Type: text/event-stream\r\nConnection: keep-alive\r\n\r\nretry: 3000\n\n");
            s.Write(h, 0, h.Length); s.Flush();
        }

        /// false = conexao caiu
        public bool SseWrite(string raw)
        {
            lock (writeLock)
            {
                try { byte[] b = Encoding.UTF8.GetBytes(raw); s.Write(b, 0, b.Length); s.Flush(); return true; }
                catch { return false; }
            }
        }
    }

    public sealed class HttpServer
    {
        readonly Action<HttpReq, HttpRes> handler;
        readonly Func<HttpReq, int> maxBody;
        TcpListener listener; bool loopback;
        /// Pedidos recusados por falta de prova, permissao ou excesso: a central de seguranca conta e mostra.
        public static Action<HttpReq, int> Refused;
        static readonly System.Text.RegularExpressions.Regex host = new System.Text.RegularExpressions.Regex(@"^(\d{1,3}(\.\d{1,3}){3}|localhost|[\w-]+\.local)\.?(:\d{1,5})?$", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
        /// Um site que aponta o proprio nome para o Ally (DNS rebinding) chega com o nome dele no Host e e recusado.
        public static bool HostOk(string h) { return h == null || host.IsMatch(h); }
        readonly SemaphoreSlim slots = new SemaphoreSlim(48);
        readonly Dictionary<string, int> perIp = new Dictionary<string, int>();
        public HttpServer(Action<HttpReq, HttpRes> handler, Func<HttpReq, int> maxBody) { this.handler = handler; this.maxBody = maxBody; }

        /// So este computador e a rede local. Um endereco publico nunca e atendido, mesmo se o firewall ou o roteador deixar passar.
        public static bool Local(IPAddress ip)
        {
            if (IPAddress.IsLoopback(ip)) return true;
            if (ip.AddressFamily != AddressFamily.InterNetwork) return false;
            byte[] b = ip.GetAddressBytes();
            return Mdns.IsPrivate(ip) || (b[0] == 169 && b[1] == 254);
        }

        bool Enter(string ip) { lock (perIp) { int n; perIp.TryGetValue(ip, out n); if (n >= 24) return false; perIp[ip] = n + 1; return true; } }
        void Leave(string ip) { lock (perIp) { int n; if (perIp.TryGetValue(ip, out n)) { if (n <= 1) perIp.Remove(ip); else perIp[ip] = n - 1; } } }

        public void Start(bool onlyHere = false)
        {
            ThreadPool.SetMinThreads(32, 32); // eventos e quadros ocupam threads por muito tempo
            loopback = onlyHere; Listen();
            Thread t = new Thread(AcceptLoop) { IsBackground = true, Name = "http-accept" };
            t.Start();
        }

        void Listen() { TcpListener l = new TcpListener(loopback ? IPAddress.Loopback : IPAddress.Any, Core.Port); l.Start(); listener = l; }

        /// Uma falha da rede ou do Windows nao deixa o Astral surdo: a porta e reaberta, com o mesmo alcance.
        void Relisten(Exception e)
        {
            Core.Log("A porta " + Core.Port + " parou de responder (" + e.Message + "). Reabrindo.");
            try { listener.Stop(); } catch { }
            while (true) { try { Listen(); Core.Log("Porta reaberta."); return; } catch (SocketException) { Thread.Sleep(1000); } }
        }

        void AcceptLoop()
        {
            while (true)
            {
                TcpClient c;
                try { c = listener.AcceptTcpClient(); }
                catch (SocketException e) { if (e.SocketErrorCode == SocketError.ConnectionReset) continue; Relisten(e); continue; }
                catch (Exception e) { Relisten(e); continue; }
                string ip = null;
                try { IPAddress a = ((IPEndPoint)c.Client.RemoteEndPoint).Address; if (Local(a)) ip = a.ToString(); } catch { }
                if (ip == null || !Enter(ip)) { try { c.Close(); } catch { } continue; }
                if (!slots.Wait(0)) { Leave(ip); try { c.Close(); } catch { } continue; }
                ThreadPool.QueueUserWorkItem(_ => { try { Serve(c); } catch (Exception e) { Core.Log("Conexao descartada: " + e.Message); } finally { Leave(ip); slots.Release(); try { c.Close(); } catch { } } });
            }
        }

        void Serve(TcpClient c)
        {
            c.NoDelay = true;
            NetworkStream ns = c.GetStream();
            ns.ReadTimeout = 8000; ns.WriteTimeout = 8000;
            HttpReq req = new HttpReq { Remote = (IPEndPoint)c.Client.RemoteEndPoint };
            HttpRes res = new HttpRes(ns);
            System.Diagnostics.Stopwatch sw = System.Diagnostics.Stopwatch.StartNew(); // quem envia a conta-gotas nao segura a vaga
            try
            {
                byte[] buf = new byte[16384]; int len = 0, headEnd = -1;
                while (headEnd < 0)
                {
                    if (len == buf.Length) { res.Text(413, "Cabecalho grande demais"); return; }
                    int n = ns.Read(buf, len, buf.Length - len);
                    if (n <= 0 || sw.ElapsedMilliseconds > 10000) return;
                    len += n;
                    for (int i = 3; i < len; i++) if (buf[i - 3] == 13 && buf[i - 2] == 10 && buf[i - 1] == 13 && buf[i] == 10) { headEnd = i + 1; break; }
                }
                string[] lines = Encoding.ASCII.GetString(buf, 0, headEnd).Split(new[] { "\r\n" }, StringSplitOptions.None);
                string[] first = lines[0].Split(' ');
                if (first.Length < 2) { res.Text(400, "Requisicao invalida"); return; }
                req.Method = first[0];
                string target = first[1];
                int qi = target.IndexOf('?');
                req.Path = qi >= 0 ? target.Substring(0, qi) : target;
                if (qi >= 0)
                    foreach (string part in target.Substring(qi + 1).Split('&'))
                    {
                        int e = part.IndexOf('=');
                        if (e > 0) req.Query[Uri.UnescapeDataString(part.Substring(0, e))] = Uri.UnescapeDataString(part.Substring(e + 1).Replace('+', ' '));
                    }
                for (int i = 1; i < lines.Length; i++)
                {
                    int p = lines[i].IndexOf(':');
                    if (p > 0) req.Headers[lines[i].Substring(0, p).Trim()] = lines[i].Substring(p + 1).Trim();
                }
                string cl, origin, hh;
                if (req.Headers.TryGetValue("Host", out hh) && !HostOk(hh)) { res.Text(403, "Endereco nao permitido"); return; }
                if (req.Headers.TryGetValue("Origin", out origin)) { if (!HttpRes.OriginOk(origin)) { res.Text(403, "Origem nao permitida"); return; } res.Origin = origin; }
                long contentLength = 0;
                if (req.Headers.TryGetValue("Content-Length", out cl)) long.TryParse(cl, out contentLength);
                if (contentLength < 0 || contentLength > maxBody(req)) { res.Text(413, "Corpo grande demais"); return; }
                if (contentLength > 0)
                {
                    byte[] body = new byte[contentLength];
                    int have = Math.Min(len - headEnd, (int)contentLength);
                    Buffer.BlockCopy(buf, headEnd, body, 0, have);
                    while (have < contentLength) { int n = ns.Read(body, have, (int)contentLength - have); if (n <= 0 || sw.ElapsedMilliseconds > 60000) return; have += n; }
                    req.Body = Encoding.UTF8.GetString(body);
                }
                if (req.Method == "OPTIONS") { res.Send(204, "text/plain", ""); return; }
                handler(req, res);
                if (!res.Sent) res.Text(404, "Nao encontrado");
            }
            catch (IOException) { }
            catch (Exception e) { Core.Log("Erro HTTP: " + e.Message); if (!res.Sent) res.Text(500, "Erro interno"); }
            finally { Action<HttpReq, int> r = Refused; if (r != null && (res.Code == 401 || res.Code == 403 || res.Code == 429)) try { r(req, res.Code); } catch (Exception) { } }
        }
    }
}
