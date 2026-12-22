package local.eclipse.meter;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import javax.swing.JFrame;
import javax.swing.JLabel;
import javax.swing.SwingUtilities;
import net.minecraftforge.event.TickEvent;

/** SOMENTE TESTE: janela falsa que exercita medidor -> Astral -> Eclipse com carga conhecida. Nao e o Minecraft. */
public final class FakeGame {
    static volatile boolean frames = true, slow = false;
    static volatile int frameNs = 16_666_667;

    static void stage(String s) { System.out.println(java.time.LocalTime.now().withNano(0) + " " + s); }

    public static void main(String[] a) throws Exception {
        Path log = Path.of(a[a.length - 1], "logs", "latest.log"); // ... --gameDir <pasta>
        Files.createDirectories(log.getParent());
        Files.writeString(log, "[00:00:00] [Server thread/WARN]: Can't keep up! Is the server overloaded? Running 9999ms or 999 ticks behind\n");
        SwingUtilities.invokeAndWait(() -> { JFrame f = new JFrame("Minecraft TESTE (janela falsa)"); f.add(new JLabel("  Teste automatico do Eclipse Meter. Fecha sozinho.  ")); f.setSize(420, 120); f.setVisible(true); });
        EclipseMeter m = new EclipseMeter(false);
        Thread r = new Thread(() -> { try { long n = System.nanoTime(); while (true) { if (frames) m.onRender(new TickEvent.RenderTickEvent(TickEvent.Phase.END, 0f)); n = Math.max(n + frameNs, System.nanoTime() - 1_000_000); MeterTest.sleepUntil(n); } } catch (Throwable e) { e.printStackTrace(); } });
        Thread s = new Thread(() -> { try { long n = System.nanoTime(); while (true) { m.onServerTick(new TickEvent.ServerTickEvent(TickEvent.Phase.START, () -> true, null)); Thread.sleep(slow ? 100 : 10); m.onServerTick(new TickEvent.ServerTickEvent(TickEvent.Phase.END, () -> true, null)); n = Math.max(n + 50_000_000, System.nanoTime()); MeterTest.sleepUntil(n); } } catch (Throwable e) { e.printStackTrace(); } });
        r.setDaemon(true); s.setDaemon(true); r.start(); s.start();
        stage("normal: 60 FPS, 20 TPS"); Thread.sleep(50000);
        stage("servidor lento: 10 TPS"); slow = true;
        Files.writeString(log, "[00:00:01] [Server thread/WARN]: Can't keep up! Is the server overloaded? Running 2144ms or 42 ticks behind\n", StandardOpenOption.APPEND);
        Thread.sleep(25000); slow = false;
        stage("normal"); Thread.sleep(15000);
        stage("20 FPS"); frameNs = 50_000_000; Thread.sleep(20000); frameNs = 16_666_667;
        stage("normal"); Thread.sleep(15000);
        stage("travado: sem quadros e janela sem resposta"); frames = false;
        SwingUtilities.invokeLater(() -> { try { Thread.sleep(14000); } catch (InterruptedException e) { } });
        Thread.sleep(14000); frames = true;
        stage("normal"); Thread.sleep(15000);
        stage("fim"); System.exit(0);
    }
}
