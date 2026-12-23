import java.util.ArrayList;
import java.util.List;
import java.util.function.IntConsumer;

public class Progressao {
    public static final int NIVEL_MAX = 20;
    private int xp = 0;
    private IntConsumer ouvinte = n -> { };

    public static int xpParaNivel(int nivel) { return 50 * nivel * (nivel - 1); }

    public void aoSubir(IntConsumer ouvinte) { this.ouvinte = ouvinte; }

    public void ganharXp(int ganho) {
        if (ganho < 0) throw new IllegalArgumentException("xp negativo");
        int antes = nivel();
        xp += ganho;
        for (int n = antes + 1; n <= nivel(); n++) ouvinte.accept(n);
    }

    public int xp() { return xp; }

    /** Troca o XP (carregar jogo) sem disparar ouvintes. */
    public void definirXp(int novo) { xp = novo; }

    public String serializar() { return "v1;" + xp; }

    public static Progressao ler(String texto) {
        String[] p = texto == null ? new String[0] : texto.split(";");
        if (p.length != 2 || !p[0].equals("v1")) throw new IllegalArgumentException("formato invalido");
        long v;
        try { v = Long.parseLong(p[1]); } catch (NumberFormatException e) { throw new IllegalArgumentException("xp nao numerico"); }
        if (v < 0 || v > 10_000_000) throw new IllegalArgumentException("xp fora da faixa");
        Progressao r = new Progressao();
        r.xp = (int) v;
        return r;
    }

    public int nivel() {
        int n = 1;
        while (n < NIVEL_MAX && xp >= xpParaNivel(n + 1)) n++;
        return n;
    }

    public List<String> habilidades() {
        List<String> r = new ArrayList<>();
        if (nivel() >= 2) r.add("pulo-duplo");
        if (nivel() >= 4) r.add("visao-noturna");
        if (nivel() >= 7) r.add("voo");
        return r;
    }
}
