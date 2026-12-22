package local.eclipse.meter;

import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import net.minecraftforge.event.TickEvent;

/** Publica eventos reais do Forge em ritmo conhecido e imprime o que chega por UDP. */
public final class MeterTest {
    static volatile boolean frames = true, ticks = true, slow = false;

    static void sleepUntil(long t) throws InterruptedException {
        long d;
        while ((d = t - System.nanoTime()) > 0) { if (d > 2_000_000) Thread.sleep((d - 1_500_000) / 1_000_000); else Thread.onSpinWait(); }
    }

    public static void main(String[] a) throws Exception {
        DatagramSocket in = new DatagramSocket(EclipseMeter.PORT, InetAddress.getLoopbackAddress());
        in.setSoTimeout(4000);
        EclipseMeter m = new EclipseMeter(false);
        Thread r = new Thread(() -> { try { long n = System.nanoTime(); while (true) { if (frames) m.onRender(new TickEvent.RenderTickEvent(TickEvent.Phase.END, 0f)); n = Math.max(n + 16_666_667, System.nanoTime() - 1_000_000); sleepUntil(n); } } catch (Throwable e) { e.printStackTrace(); } });
        Thread s = new Thread(() -> { try { long n = System.nanoTime(); while (true) { if (ticks) { m.onServerTick(new TickEvent.ServerTickEvent(TickEvent.Phase.START, () -> true, null)); Thread.sleep(slow ? 100 : 10); m.onServerTick(new TickEvent.ServerTickEvent(TickEvent.Phase.END, () -> true, null)); } n = Math.max(n + 50_000_000, System.nanoTime()); sleepUntil(n); } } catch (Throwable e) { e.printStackTrace(); } });
        r.setDaemon(true); s.setDaemon(true); r.start(); s.start();
        for (int i = 1; i <= 20; i++) {
            DatagramPacket p = new DatagramPacket(new byte[1500], 1500);
            long t0 = System.nanoTime(), w0 = System.currentTimeMillis();
            try { in.receive(p); }
            catch (java.net.SocketTimeoutException e) {
                System.out.println("SILENCIO: mono=" + (System.nanoTime() - t0) / 1000000 + " ms, relogio=" + (System.currentTimeMillis() - w0) + " ms");
                Thread.getAllStackTraces().forEach((t, st) -> { if (!t.getName().startsWith("Ref")) System.out.println("  thread " + t.getName() + " " + t.getState() + " " + (st.length > 0 ? st[0] + " < " + st[Math.min(1, st.length - 1)] : "")); });
                System.exit(2);
            }
            System.out.println(i + " " + new String(p.getData(), 0, p.getLength(), "UTF-8"));
            if (i == 6) { System.out.println("-- servidor lento (100 ms por tick: TPS esperado ~10)"); slow = true; }
            if (i == 13) { System.out.println("-- travamento: sem quadros; mundo pausado (sem ticks)"); frames = false; ticks = false; }
            if (i == 17) { System.out.println("-- volta ao normal"); frames = true; ticks = true; slow = false; }
        }
    }
}
