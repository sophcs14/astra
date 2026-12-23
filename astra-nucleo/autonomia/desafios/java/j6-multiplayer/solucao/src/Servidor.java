import java.util.HashMap;
import java.util.Map;

public class Servidor {
    public static final double PASSO_MAX = 0.5;

    private static final class Jogador { double x, y; int ultimo, violacoes; }

    private final Map<Integer, Jogador> jogadores = new HashMap<>();

    public void entrar(int id) { jogadores.putIfAbsent(id, new Jogador()); }

    public boolean receber(Comando c) {
        Jogador j = jogadores.get(c.jogador);
        if (j == null || c.seq <= j.ultimo) return false;
        j.ultimo = c.seq;
        if (Math.hypot(c.dx, c.dy) > PASSO_MAX + 1e-9) { j.violacoes++; return false; }
        j.x += c.dx;
        j.y += c.dy;
        return true;
    }

    public double[] posicao(int id) { Jogador j = jogadores.get(id); return j == null ? null : new double[]{j.x, j.y}; }

    public int ultimoSeq(int id) { Jogador j = jogadores.get(id); return j == null ? 0 : j.ultimo; }

    public int violacoes(int id) { Jogador j = jogadores.get(id); return j == null ? 0 : j.violacoes; }
}
