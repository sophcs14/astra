package local.eclipse.meter;

import java.lang.management.GarbageCollectorMXBean;
import java.lang.management.ManagementFactory;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import net.minecraftforge.common.MinecraftForge;
import net.minecraftforge.event.TickEvent;
import net.minecraftforge.eventbus.api.SubscribeEvent;
import net.minecraftforge.fml.common.Mod;

/**
 * Eclipse Meter: conta quadros e ticks reais e envia um resumo por segundo ao Astral,
 * somente neste computador (UDP 127.0.0.1:8766). Nao le mundo, chat, conta nem teclado.
 * Se o jogo para, amostra a pilha da thread parada para dizer qual mod estava em execucao.
 */
@Mod("eclipsemeter")
public final class EclipseMeter {
    static final int PORT = Integer.getInteger("eclipse.meter.port", 8766), TPS_WINDOW = 5;
    static final long FRAME_STALL = 300_000_000L, TICK_STALL = 150_000_000L;

    private final Object frameLock = new Object(), tickLock = new Object();
    private long[] frames = new long[4096];
    private int frameCount;
    private volatile long lastFrame;
    private long prevStart, tickSum, tickMax, lastTickEnd, intervalSum;
    private volatile long tickStart;
    private int tickCount, intervals;
    private final int[] tickHistory = new int[TPS_WINDOW];
    private final long[] spanHistory = new long[TPS_WINDOW];
    private int slot;
    private long lastGcMs = -1;
    private volatile Thread renderThread, serverThread;
    private long ownNs, nextContext;
    private volatile String context = "";
    private volatile boolean inWorld;
    private final Map<String, Integer> frameCulprits = new HashMap<>(), tickCulprits = new HashMap<>();
    private final boolean readContext;
    // sempre 127.0.0.1: o Forge inicia o Java preferindo IPv6, e getLoopbackAddress() viraria ::1
    private static InetAddress local() throws java.io.IOException { return InetAddress.getByAddress(new byte[] {127, 0, 0, 1}); }

    public EclipseMeter() { this(true); }

    EclipseMeter(boolean readContext) {
        this.readContext = readContext;
        if (!readContext) inWorld = true;
        MinecraftForge.EVENT_BUS.register(this);
        Thread t = new Thread(this::loop, "Eclipse Meter");
        t.setDaemon(true);
        t.setPriority(Thread.MIN_PRIORITY);
        t.start();
    }

    @SubscribeEvent
    public void onRender(TickEvent.RenderTickEvent e) {
        if (e.phase != TickEvent.Phase.END) return;
        long now = System.nanoTime();
        if (renderThread == null) renderThread = Thread.currentThread();
        synchronized (frameLock) {
            if (lastFrame != 0 && frameCount < frames.length) frames[frameCount++] = now - lastFrame;
            lastFrame = now;
        }
        if (readContext && now >= nextContext) {
            nextContext = now + 2_000_000_000L;
            try { context = GameContext.read(); inWorld = !context.isEmpty(); }
            catch (Throwable x) { context = ""; } // versao diferente do esperado: segue so com FPS/TPS
        }
        long d = System.nanoTime() - now;
        synchronized (frameLock) { ownNs += d; }
    }

    @SubscribeEvent
    public void onServerTick(TickEvent.ServerTickEvent e) {
        long now = System.nanoTime();
        if (serverThread != Thread.currentThread()) serverThread = Thread.currentThread();
        synchronized (tickLock) {
            if (e.phase == TickEvent.Phase.START) {
                // espera longa ENTRE ticks = jogo pausado (o servidor atrasado emenda um tick no outro)
                if (prevStart != 0 && now - lastTickEnd < 250_000_000L) { intervals++; intervalSum += now - prevStart; }
                prevStart = tickStart = now;
                return;
            }
            if (tickStart == 0) return;
            long d = now - tickStart;
            tickSum += d;
            if (d > tickMax) tickMax = d;
            tickCount++;
            tickStart = 0;
            lastTickEnd = now;
        }
    }

    private static String num(double v) { return String.format(Locale.ROOT, "%.1f", v); }

    static String clean(String s, int max) {
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < s.length() && b.length() < max; i++) { char c = s.charAt(i); if (c >= ' ' && c != '"' && c != '\\') b.append(c); }
        return b.toString();
    }

    /** Monta o resumo do intervalo e zera os contadores. Visivel ao teste. */
    String snapshot(long spanNs) {
        long now = System.nanoTime();
        StringBuilder b = new StringBuilder(512).append("{\"v\":1,\"pid\":").append(ProcessHandle.current().pid());
        synchronized (frameLock) {
            if (lastFrame != 0) {
                long stall = now - lastFrame, max = stall;
                int over50 = 0;
                for (int i = 0; i < frameCount; i++) { if (frames[i] > max) max = frames[i]; if (frames[i] > 50_000_000L) over50++; }
                b.append(",\"fps\":").append(num(frameCount * 1e9 / spanNs)).append(",\"frame_max\":").append(num(max / 1e6)).append(",\"frame_50\":").append(over50);
                if (frameCount >= 5) {
                    long[] s = Arrays.copyOf(frames, frameCount);
                    Arrays.sort(s);
                    b.append(",\"frame_p50\":").append(num(pick(s, 0.5))).append(",\"frame_p95\":").append(num(pick(s, 0.95))).append(",\"frame_p99\":").append(num(pick(s, 0.99)));
                    if (frameCount >= 20) b.append(",\"fps_low1\":").append(num(1000 / pick(s, 0.99)));
                }
                b.append(",\"meter_us\":").append(ownNs / 1000);
            }
            frameCount = 0;
            ownNs = 0;
        }
        synchronized (tickLock) {
            long start = tickStart, stuck = start == 0 ? 0 : now - start;
            boolean live = stuck > 50_000_000L || intervals > 0;
            tickHistory[slot] = intervals;
            spanHistory[slot] = intervalSum;
            slot = (slot + 1) % TPS_WINDOW;
            if (live) {
                long ticks = 0, span = stuck > 50_000_000L ? stuck : 0;
                for (int i = 0; i < TPS_WINDOW; i++) { ticks += tickHistory[i]; span += spanHistory[i]; }
                if (span > 0) b.append(",\"tps\":").append(num(Math.min(20.0, ticks * 1e9 / span)));
                if (tickCount > 0) b.append(",\"mspt\":").append(num(tickSum / 1e6 / tickCount));
                b.append(",\"mspt_max\":").append(num(Math.max(tickMax, stuck) / 1e6));
            }
            tickSum = 0; tickMax = 0; tickCount = 0; intervals = 0; intervalSum = 0;
        }
        Runtime r = Runtime.getRuntime();
        b.append(",\"heap_mb\":").append((r.totalMemory() - r.freeMemory()) >> 20).append(",\"heap_max_mb\":").append(r.maxMemory() >> 20);
        long gc = 0;
        for (GarbageCollectorMXBean g : ManagementFactory.getGarbageCollectorMXBeans())
            if (!g.getName().contains("Concurrent") && !g.getName().contains("Cycles")) gc += Math.max(0, g.getCollectionTime());
        b.append(",\"gc_ms\":").append(lastGcMs < 0 ? 0 : gc - lastGcMs);
        lastGcMs = gc;
        culprit(b, "stall_by", frameCulprits);
        culprit(b, "tick_by", tickCulprits);
        return b.append(context).append('}').toString();
    }

    private static double pick(long[] sorted, double q) { return sorted[(int) Math.floor((sorted.length - 1) * q)] / 1e6; }

    private static void culprit(StringBuilder b, String key, Map<String, Integer> m) {
        String best = null; int n = 0, total = 0;
        for (Map.Entry<String, Integer> e : m.entrySet()) { total += e.getValue(); if (e.getValue() > n) { n = e.getValue(); best = e.getKey(); } }
        m.clear();
        if (best != null) b.append(",\"").append(key).append("\":\"").append(clean(best, 110)).append("\",\"").append(key).append("_pct\":").append(100 * n / total);
    }

    private static final String[] BASE = { "java.", "javax.", "jdk.", "sun.", "com.sun.", "net.minecraft.", "com.mojang.", "net.minecraftforge.", "cpw.mods.", "org.lwjgl.", "it.unimi.", "io.netty.", "org.spongepowered.", "com.google.", "org.joml.", "org.apache.", "local.eclipse." };

    /** "modulo | Classe.metodo" do codigo mais proximo do topo que nao e do jogo, do Java nem de bibliotecas. */
    static String blame(StackTraceElement[] st) {
        if (st.length == 0) return null;
        for (int i = 0; i < Math.min(6, st.length); i++) if (st[i].getClassName().startsWith("org.lwjgl.opengl.") || st[i].getClassName().startsWith("org.lwjgl.glfw.")) return "driver de video | " + st[i].getMethodName();
        String vanilla = null;
        for (StackTraceElement f : st) {
            String c = f.getClassName();
            boolean base = false;
            for (String p : BASE) if (c.startsWith(p)) { base = true; break; }
            String simple = c.substring(c.lastIndexOf('.') + 1);
            if (!base) return (f.getModuleName() == null ? c.split("\\.")[Math.min(1, c.split("\\.").length - 1)] : f.getModuleName()) + " | " + simple + "." + f.getMethodName();
            if (vanilla == null && (c.startsWith("net.minecraft.") || c.startsWith("com.mojang."))) vanilla = "minecraft | " + simple;
        }
        return vanilla != null ? vanilla : "java | " + st[0].getClassName();
    }

    private void sampleStall(long now) {
        if (!inWorld) return;
        Thread r = renderThread, s = serverThread;
        long lf = lastFrame, ts = tickStart;
        if (r != null && lf != 0 && now - lf > FRAME_STALL) add(frameCulprits, blame(r.getStackTrace()));
        if (s != null && ts != 0 && now - ts > TICK_STALL) add(tickCulprits, blame(s.getStackTrace()));
    }

    private static void add(Map<String, Integer> m, String k) { if (k != null && m.size() < 40) m.merge(k, 1, Integer::sum); }

    private void loop() {
        try (DatagramSocket s = new DatagramSocket(0, local())) {
            long last = System.nanoTime();
            org.apache.logging.log4j.LogManager.getLogger("EclipseMeter").info("Medidor ativo: 127.0.0.1:{}", PORT);
            while (true) {
                Thread.sleep(50);
                long now = System.nanoTime();
                sampleStall(now);
                if (now - last < 1_000_000_000L) continue;
                byte[] d = snapshot(now - last).getBytes(StandardCharsets.UTF_8);
                last = now;
                try { s.send(new DatagramPacket(d, d.length, local(), PORT)); }
                catch (java.io.IOException ignored) { } // Astral fechado: segue sem afetar o jogo
            }
        } catch (InterruptedException stop) {
            Thread.currentThread().interrupt();
        } catch (Throwable ex) { // inclui erros de ligacao: nunca morrer em silencio
            org.apache.logging.log4j.LogManager.getLogger("EclipseMeter").error("Medidor desativado", ex);
        }
    }
}
