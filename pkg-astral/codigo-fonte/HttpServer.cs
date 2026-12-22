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
        public HttpRes(Stream s) { this.s = s; }

        const string Common = "Access-Control-Allow-Origin: *\r\nAccess-Control-Allow-Headers: Content-Type\r\nAccess-Control-Allow-Methods: GET, POST, OPTIONS\r\nAccess-Control-Allow-Private-Network: true\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\n";

        static string Reason(int c)
        {
            switch (c) { case 200: return "OK"; case 204: return "No Content"; case 400: return "Bad Request"; case 401: return "Unauthorized"; case 403: return "Forbidden"; case 404: return "Not Found"; case 409: return "Conflict"; case 413: return "Payload Too Large"; case 429: return "Too Many Requests"; case 503: return "Service Unavailable"; default: return "Error"; }
        }

        public void Send(int code, string contentType, string body)
        {
            if (Sent) return;
            Sent = true;
            byte[] b = Encoding.UTF8.GetBytes(body ?? "");
            string head = "HTTP/1.1 " + code + " " + Reason(code) + "\r\n" + Common + "Content-Type: " + contentType + "\r\nContent-Length: " + b.Length + "\r\nConnection: close\r\n\r\n";
            byte[] h = Encoding.ASCII.GetBytes(head);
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
        TcpListener listener;
        readonly SemaphoreSlim slots = new SemaphoreSlim(48);
        public HttpServer(Action<HttpReq, HttpRes> handler) { this.handler = handler; }

        public void Start()
        {
            listener = new TcpListener(IPAddress.Any, Core.Port);
            listener.Start();
            Thread t = new Thread(AcceptLoop) { IsBackground = true, Name = "http-accept" };
            t.Start();
        }

        void AcceptLoop()
        {
            while (true)
            {
                TcpClient c;
                try { c = listener.AcceptTcpClient(); } catch { return; }
                if (!slots.Wait(0)) { try { c.Close(); } catch { } continue; }
                ThreadPool.QueueUserWorkItem(_ => { try { Serve(c); } finally { slots.Release(); try { c.Close(); } catch { } } });
            }
        }

        void Serve(TcpClient c)
        {
            c.NoDelay = true;
            NetworkStream ns = c.GetStream();
            ns.ReadTimeout = 8000; ns.WriteTimeout = 8000;
            HttpReq req = new HttpReq { Remote = (IPEndPoint)c.Client.RemoteEndPoint };
            HttpRes res = new HttpRes(ns);
            try
            {
                byte[] buf = new byte[16384]; int len = 0, headEnd = -1;
                while (headEnd < 0)
                {
                    if (len == buf.Length) { res.Text(413, "Cabecalho grande demais"); return; }
                    int n = ns.Read(buf, len, buf.Length - len);
                    if (n <= 0) return;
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
                string cl;
                long contentLength = 0;
                if (req.Headers.TryGetValue("Content-Length", out cl)) long.TryParse(cl, out contentLength);
                if (contentLength > 6 * 1024 * 1024) { res.Text(413, "Corpo grande demais"); return; }
                if (contentLength > 0)
                {
                    byte[] body = new byte[contentLength];
                    int have = Math.Min(len - headEnd, (int)contentLength);
                    Buffer.BlockCopy(buf, headEnd, body, 0, have);
                    while (have < contentLength) { int n = ns.Read(body, have, (int)contentLength - have); if (n <= 0) return; have += n; }
                    req.Body = Encoding.UTF8.GetString(body);
                }
                if (req.Method == "OPTIONS") { res.Send(204, "text/plain", ""); return; }
                handler(req, res);
                if (!res.Sent) res.Text(404, "Nao encontrado");
            }
            catch (IOException) { }
            catch (Exception e) { Core.Log("Erro HTTP: " + e.Message); if (!res.Sent) res.Text(500, "Erro interno"); }
        }
    }
}
