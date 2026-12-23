public class Mundo {
    public static final double RESTITUICAO = 0.5;
    public final double alturaChao;

    public Mundo(double alturaChao) { this.alturaChao = alturaChao; }

    /** Se o projetil atravessou o chao, poe em cima do chao e quica perdendo energia. Devolve true se quicou. */
    public boolean colidir(Projetil p) {
        if (p.y >= alturaChao) return false;
        p.y = alturaChao;
        p.vy = -p.vy * RESTITUICAO;
        return true;
    }

    /** Simula ate o primeiro contato com o chao e devolve o tempo de voo em segundos. */
    public double tempoDeVoo(Projetil p, double dt) {
        double t = 0;
        while (t < 60) {
            p.passo(dt);
            t += dt;
            if (colidir(p)) return t;
        }
        return t;
    }
}
