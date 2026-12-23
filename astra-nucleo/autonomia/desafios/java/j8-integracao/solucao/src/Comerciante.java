import java.util.List;

public class Comerciante {
    private final List<Troca> trocas;
    private int xp = 0;

    public Comerciante(List<Troca> trocas) { this.trocas = trocas; }

    public int nivel() { return xp >= 8 ? 3 : xp >= 3 ? 2 : 1; }

    public boolean negociar(Inventario jogador, int indice) {
        if (indice < 0 || indice >= trocas.size()) return false;
        Troca t = trocas.get(indice);
        if (t.nivelMin > nivel() || t.usos >= t.maxUsos) return false;
        if (jogador.contar(t.pagaTipo) < t.pagaQtd) return false;
        jogador.remover(t.pagaTipo, t.pagaQtd);
        if (!jogador.cabe(t.daTipo, t.daQtd)) { jogador.adicionar(t.pagaTipo, t.pagaQtd); return false; }
        jogador.adicionar(t.daTipo, t.daQtd);
        t.usos++;
        xp++;
        return true;
    }

    public void reputacao(int pontos) { xp += pontos; }

    public void reabastecer() { for (Troca t : trocas) t.usos = 0; }
}
