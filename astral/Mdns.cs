// Eclipse Link - descoberta automatica: responde por mDNS ao nome "eclipse-link.local"
// (o macOS resolve nomes .local nativamente), e anuncia de novo quando o IP muda.
using System;
using System.Collections.Generic;
using System.Linq;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Text;
using System.Threading;

namespace EclipseLink
{
    public static class Mdns
    {
        public const string Name = "eclipse-link.local";
        static readonly IPAddress Group = IPAddress.Parse("224.0.0.251");
        static volatile UdpClient udp; static readonly object sock = new object();
        static IPAddress lastIp;
        public static event Action<IPAddress> IpChanged;

        public static IPAddress CurrentIp() { try { return FindIp(); } catch (NetworkInformationException) { return null; } } // isolado pelo Windows, o programa pode nao enxergar os adaptadores

        static IPAddress FindIp()
        {
            foreach (NetworkInterface ni in NetworkInterface.GetAllNetworkInterfaces()
                .Where(n => n.OperationalStatus == OperationalStatus.Up && n.NetworkInterfaceType != NetworkInterfaceType.Loopback && n.NetworkInterfaceType != NetworkInterfaceType.Tunnel)
                .OrderBy(n => n.NetworkInterfaceType == NetworkInterfaceType.Wireless80211 ? 0 : n.NetworkInterfaceType == NetworkInterfaceType.Ethernet ? 1 : 2))
            {
                IPInterfaceProperties p = ni.GetIPProperties();
                if (!p.GatewayAddresses.Any(g => g.Address.AddressFamily == AddressFamily.InterNetwork && !g.Address.Equals(IPAddress.Any))) continue;
                foreach (UnicastIPAddressInformation a in p.UnicastAddresses)
                    if (a.Address.AddressFamily == AddressFamily.InterNetwork && IsPrivate(a.Address)) return a.Address;
            }
            return null;
        }

        public static bool IsPrivate(IPAddress ip)
        {
            byte[] b = ip.GetAddressBytes();
            return b[0] == 10 || (b[0] == 172 && b[1] >= 16 && b[1] <= 31) || (b[0] == 192 && b[1] == 168);
        }

        public static void Start()
        {
            lastIp = CurrentIp();
            Open();
            new Thread(Listen) { IsBackground = true, Name = "mdns" }.Start();
            NetworkChange.NetworkAddressChanged += (s, e) => { try { CheckIp(); } catch (Exception x) { Core.Log("Rede: " + x.Message); } };
            Announce();
            Core.Log("Descoberta ativa: " + Name + " -> " + (lastIp == null ? "sem rede" : lastIp.ToString()));
        }

        static void Open()
        {
            lock (sock)
            {
                UdpClient old = udp; udp = null; if (old != null) try { old.Close(); } catch { }
                UdpClient u = new UdpClient(AddressFamily.InterNetwork);
                try
                {
                    u.Client.SetSocketOption(SocketOptionLevel.Socket, SocketOptionName.ReuseAddress, true);
                    u.Client.Bind(new IPEndPoint(IPAddress.Any, 5353));
                    IPAddress ip = CurrentIp();
                    if (ip == null) u.JoinMulticastGroup(Group); else { u.JoinMulticastGroup(Group, ip); u.Client.SetSocketOption(SocketOptionLevel.IP, SocketOptionName.MulticastInterface, BitConverter.ToInt32(ip.GetAddressBytes(), 0)); }
                    u.MulticastLoopback = true; udp = u;
                }
                catch { u.Close(); throw; }
            }
        }

        /// Depois de suspender ou trocar de rede, a inscricao no grupo se perde: abre de novo e anuncia.
        public static void Refresh()
        {
            if (!started) return;
            try { Open(); } catch (Exception e) { Core.Log("Descoberta sera tentada de novo: " + e.Message); }
            lastIp = CurrentIp(); Announce(); Action<IPAddress> h = IpChanged; if (h != null) try { h(lastIp); } catch { }
        }
        static volatile bool started;

        static void CheckIp()
        {
            Thread.Sleep(1500);
            IPAddress now = CurrentIp();
            if (Equals(now, lastIp)) return;
            Core.Log("IP mudou: " + (lastIp == null ? "-" : lastIp.ToString()) + " -> " + (now == null ? "sem rede" : now.ToString()));
            lastIp = now;
            try { Open(); } catch (Exception e) { Core.Log("Descoberta sera tentada de novo: " + e.Message); }
            Announce();
            Action<IPAddress> h = IpChanged; if (h != null) try { h(now); } catch { }
        }

        static void Announce()
        {
            IPAddress ip = CurrentIp(); UdpClient udp = Mdns.udp; started = true;
            if (ip == null || udp == null) return;
            byte[] pkt = Response(0, null, ip, true);
            for (int i = 0; i < 2; i++) { try { udp.Send(pkt, pkt.Length, new IPEndPoint(Group, 5353)); } catch { } Thread.Sleep(250); }
        }

        static void Listen()
        {
            IPEndPoint from = new IPEndPoint(IPAddress.Any, 0);
            int errors = 0;
            while (true)
            {
                byte[] d; UdpClient udp = Mdns.udp;
                if (udp == null) { Thread.Sleep(5000); if (Mdns.udp == null) try { Open(); } catch (Exception) { } continue; }
                try { d = udp.Receive(ref from); errors = 0; }
                catch (Exception) { if (udp != Mdns.udp) continue; Thread.Sleep(500); if (++errors >= 5) { errors = 0; try { Open(); } catch (Exception) { } } continue; } // nunca gira em falso nem desiste
                try
                {
                    if (d.Length < 12 || (d[2] & 0x80) != 0 || !HttpServer.Local(from.Address)) continue; // ignora respostas e quem nao e da rede local
                    int qd = (d[4] << 8) | d[5], pos = 12;
                    for (int q = 0; q < qd && pos < d.Length; q++)
                    {
                        int qStart = pos;
                        string name = ReadName(d, ref pos);
                        if (pos + 4 > d.Length) break;
                        int type = (d[pos] << 8) | d[pos + 1];
                        pos += 4;
                        if (!string.Equals(name, Name, StringComparison.OrdinalIgnoreCase) || (type != 1 && type != 255)) continue;
                        IPAddress ip = CurrentIp();
                        if (ip == null) continue;
                        bool legacy = from.Port != 5353;
                        byte[] pkt = Response(legacy ? (d[0] << 8) | d[1] : 0, legacy ? Name : null, ip, !legacy);
                        udp.Send(pkt, pkt.Length, legacy ? from : new IPEndPoint(Group, 5353));
                        break;
                    }
                }
                catch { }
            }
        }

        static string ReadName(byte[] d, ref int pos)
        {
            List<string> labels = new List<string>();
            int p = pos, jumps = 0; bool jumped = false;
            while (p < d.Length)
            {
                int len = d[p];
                if (len == 0) { p++; break; }
                if ((len & 0xC0) == 0xC0)
                {
                    if (p + 1 >= d.Length || ++jumps > 8) break;
                    int target = ((len & 0x3F) << 8) | d[p + 1];
                    if (!jumped) pos = p + 2;
                    jumped = true; p = target; continue;
                }
                if (p + 1 + len > d.Length) break;
                labels.Add(Encoding.ASCII.GetString(d, p + 1, len));
                p += 1 + len;
            }
            if (!jumped) pos = p;
            return string.Join(".", labels);
        }

        static void WriteName(List<byte> o, string name)
        {
            foreach (string l in name.Split('.')) { o.Add((byte)l.Length); o.AddRange(Encoding.ASCII.GetBytes(l)); }
            o.Add(0);
        }

        static byte[] Response(int id, string question, IPAddress ip, bool cacheFlush)
        {
            List<byte> o = new List<byte> { (byte)(id >> 8), (byte)id, 0x84, 0x00, 0, (byte)(question == null ? 0 : 1), 0, 1, 0, 0, 0, 0 };
            if (question != null) { WriteName(o, question); o.AddRange(new byte[] { 0, 1, 0, 1 }); }
            WriteName(o, Name);
            o.AddRange(new byte[] { 0, 1, (byte)(cacheFlush ? 0x80 : 0x00), 1, 0, 0, 0, 120, 0, 4 });
            o.AddRange(ip.GetAddressBytes());
            return o.ToArray();
        }
    }
}
