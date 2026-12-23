import java.util.ArrayList;
import java.util.List;
import java.util.function.IntConsumer;

public class Progressao {
    public static final int NIVEL_MAX = 20;
    private int xp = 0;
    private IntConsumer ouvinte = n -> { };

    public static int xpParaNivel(int nivel) { return 100 * nivel; }

    public void aoSubir(IntConsumer ouvinte) { this.ouvinte = ouvinte; }

    public void ganharXp(int ganho) {
        int antes = nivel();
        xp += ganho;
        if (nivel() > antes) ouvinte.accept(nivel());
    }

    public int xp() { return xp; }

    public int nivel() {
        int n = 1;
        while (n < NIVEL_MAX && xp >= xpParaNivel(n + 1)) n++;
        return n;
    }

    public List<String> habilidades() {
        List<String> r = new ArrayList<>();
        if (nivel() >= 2) r.add("pulo-duplo");
        if (nivel() >= 4) r.add("visao-noturna");
        return r;
    }
}
