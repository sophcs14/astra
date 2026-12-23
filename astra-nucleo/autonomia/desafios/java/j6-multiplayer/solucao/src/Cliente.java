import java.util.ArrayList;
import java.util.List;

public class Cliente {
    private final int id;
    private int seq = 0;
    private double x, y;
    private final List<Comando> pend = new ArrayList<>();

    public Cliente(int id) { this.id = id; }

    public Comando mover(double dx, double dy) {
        Comando c = new Comando(id, ++seq, dx, dy);
        x += dx;
        y += dy;
        pend.add(c);
        return c;
    }

    public void aplicarSnapshot(double sx, double sy, int ack) {
        x = sx;
        y = sy;
        pend.removeIf(c -> c.seq <= ack);
        for (Comando c : pend) { x += c.dx; y += c.dy; }
    }

    public double x() { return x; }

    public double y() { return y; }

    public int pendentes() { return pend.size(); }
}
