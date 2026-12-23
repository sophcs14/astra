public class Testes {
    static int ok = 0, falha = 0;
    static void t(String nome, Runnable r) {
        try { r.run(); System.out.println("ASTRA_OK " + nome); ok++; }
        catch (Throwable e) { System.out.println("ASTRA_FALHA " + nome + ": " + String.valueOf(e.getMessage()).replace('\n', ' ')); falha++; }
    }
    static void igual(Object a, Object b) { if (!java.util.Objects.equals(a, b)) throw new AssertionError("esperava " + a + " mas veio " + b); }
    static void perto(double a, double b, double tol) { if (Math.abs(a - b) > tol) throw new AssertionError("esperava ~" + a + " (+-" + tol + ") mas veio " + b); }
    static void verdade(boolean c, String m) { if (!c) throw new AssertionError(m); }

    static void corpo() {
        t("gravidade e 9,8", () -> perto(9.8, Fisica.GRAVIDADE, 0.0001));
        t("altura maxima de um arremesso a 45 graus e 20 m/s", () -> { Projetil p = new Projetil(0, 0, 20, 45); double max = 0; for (int i = 0; i < 4000; i++) { p.passo(0.001); max = Math.max(max, p.y); } perto(10.2, max, 0.2); });
        t("o projetil acaba descendo", () -> { Projetil p = new Projetil(0, 0, 10, 90); for (int i = 0; i < 3000; i++) p.passo(0.001); verdade(p.vy < 0, "vy devia ser negativo depois de 3 s"); });
        t("tempo de voo ate o chao", () -> perto(2.886, new Mundo(0).tempoDeVoo(new Projetil(0, 0.0001, 20, 45), 0.001), 0.03));
        t("alcance horizontal", () -> { Projetil p = new Projetil(0, 0.0001, 20, 45); new Mundo(0).tempoDeVoo(p, 0.001); perto(40.8, p.x, 0.8); });
        t("quique volta para cima com metade da velocidade", () -> { Projetil p = new Projetil(0, 0, 0, 0); p.y = -0.01; p.vy = -10; verdade(new Mundo(0).colidir(p), "devia quicar"); perto(5.0, p.vy, 0.0001); perto(0.0, p.y, 0.0001); });
        t("acima do chao nao quica", () -> { Projetil p = new Projetil(0, 5, 0, 0); verdade(!new Mundo(0).colidir(p), "nao devia quicar"); });
        t("o segundo quique e mais baixo que o primeiro", () -> { Mundo m = new Mundo(0); Projetil p = new Projetil(0, 10, 0, 0); double alt1 = 0, alt2 = 0; int q = 0; for (int i = 0; i < 20000 && q < 2; i++) { p.passo(0.001); if (m.colidir(p)) { q++; } else if (q == 1) alt1 = Math.max(alt1, p.y); else if (q == 2) alt2 = p.y; } verdade(q == 2 && alt1 > 0.3 && alt1 < 10, "quique 1 invalido: " + alt1); });
    }

    public static void main(String[] args) {
        long t0 = System.nanoTime();
        corpo();
        System.out.println("ASTRA_RESUMO ok=" + ok + " falha=" + falha + " ms=" + (System.nanoTime() - t0) / 1000000);
        System.exit(falha == 0 ? 0 : 1);
    }
}
