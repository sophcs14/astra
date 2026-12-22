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
        static UdpClient udp;
        static IPAddress lastIp;
        public static event Action<IPAddress> IpChanged;

        public static IPAddress CurrentIp()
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

        static bool IsPrivate(IPAddress ip)
        {
            byte[] b = ip.GetAddressBytes();
            return b[0] == 10 || (b[0] == 172 && b[1] >= 16 && b[1] <= 31) || (b[0] == 192 && b[1] == 168);
        }

        public static void Start()
        {
            lastIp = CurrentIp();
            udp = new UdpClient(AddressFamily.InterNetwork);
            udp.Client.SetSocketOption(SocketOptionLevel.Socket, SocketOptionName.ReuseAddress, true);
            udp.Client.Bind(new IPEndPoint(IPAddress.Any, 5353));
            udp.JoinMulticastGroup(Group);
            udp.MulticastLoopback = true;
            new Thread(Listen) { IsBackground = true, Name = "mdns" }.Start();
            NetworkChange.NetworkAddressChanged += (s, e) => CheckIp();
            Announce();
            Core.Log("Descoberta ativa: " + Name + " -> " + (lastIp == null ? "sem rede" : lastIp.ToString()));
        }

        static void CheckIp()
        {
            Thread.Sleep(1500);
            IPAddress now = CurrentIp();
            if (Equals(now, lastIp)) return;
            Core.Log("IP mudou: " + (lastIp == null ? "-" : lastIp.ToString()) + " -> " + (now == null ? "sem rede" : now.ToString()));
            lastIp = now;
            Announce();
            Action<IPAddress> h = IpChanged; if (h != null) try { h(now); } catch { }
        }

        static void Announce()
        {
            IPAddress ip = CurrentIp();
            if (ip == null || udp == null) return;
            byte[] pkt = Response(0, null, ip, true);
            for (int i = 0; i < 2; i++) { try { udp.Send(pkt, pkt.Length, new IPEndPoint(Group, 5353)); } catch { } Thread.Sleep(250); }
        }

        static void Listen()
        {
            IPEndPoint from = new IPEndPoint(IPAddress.Any, 0);
            while (true)
            {
                byte[] d;
                try { d = udp.Receive(ref from); } catch (SocketException) { continue; } catch { return; }
                try
                {
                    if (d.Length < 12 || (d[2] & 0x80) != 0) continue; // ignora respostas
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
