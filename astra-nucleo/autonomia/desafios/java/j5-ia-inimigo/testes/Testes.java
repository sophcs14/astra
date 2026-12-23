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
        t("caminho curto em corredor aberto", () -> { Grade g = Grade.de(".....", ".....", "....."); igual(5, Pathfinding.caminho(g, 0, 0, 4, 0).size()); });
        t("desvia de parede pelo menor caminho", () -> { Grade g = Grade.de("..#..", "..#..", "....."); java.util.List<int[]> c = Pathfinding.caminho(g, 0, 0, 4, 0); igual(9, c.size()); igual(0, c.get(0)[0]); igual(4, c.get(c.size() - 1)[0]); for (int[] p : c) verdade(g.livre(p[0], p[1]), "passou na parede"); });
        t("sem caminho devolve null", () -> { Grade g = Grade.de("..#..", "..#..", "..#.."); verdade(Pathfinding.caminho(g, 0, 0, 4, 0) == null, "devia ser null"); });
        t("passos so em 4 direcoes", () -> { Grade g = Grade.de("....", "....", "...."); java.util.List<int[]> c = Pathfinding.caminho(g, 0, 0, 3, 2); for (int i = 1; i < c.size(); i++) igual(1, Math.abs(c.get(i)[0] - c.get(i - 1)[0]) + Math.abs(c.get(i)[1] - c.get(i - 1)[1])); });
        t("grade 150x150 em menos de 1 s", () -> { Grade g = new Grade(150, 150); long t0 = System.nanoTime(); java.util.List<int[]> c = Pathfinding.caminho(g, 0, 0, 149, 149); long ms = (System.nanoTime() - t0) / 1000000; igual(299, c.size()); verdade(ms < 1000, "demorou " + ms + " ms"); });
        t("patrulha anda pela ronda em ciclo", () -> { Grade g = new Grade(10, 10); Inimigo e = new Inimigo(g, 0, 0, new int[][]{{3, 0}, {3, 3}}); for (int i = 0; i < 3; i++) e.tick(9, 9); igual(3, e.x); igual(0, e.y); igual(Inimigo.Estado.PATRULHA, e.estado); for (int i = 0; i < 3; i++) e.tick(9, 9); igual(3, e.x); igual(3, e.y); for (int i = 0; i < 3; i++) e.tick(9, 9); igual(3, e.x); igual(0, e.y); });
        t("persegue quando ve o jogador", () -> { Grade g = new Grade(20, 3); Inimigo e = new Inimigo(g, 0, 1, new int[][]{{0, 1}}); e.tick(6, 1); igual(Inimigo.Estado.PERSEGUE, e.estado); igual(1, e.x); });
        t("nao ve alem de 8 passos nem atras de parede", () -> { Grade g = Grade.de("...#....", "...#....", "...#...."); Inimigo e = new Inimigo(g, 0, 1, new int[][]{{0, 1}}); e.tick(5, 1); igual(Inimigo.Estado.PATRULHA, e.estado); Inimigo f = new Inimigo(new Grade(30, 1), 0, 0, new int[][]{{0, 0}}); f.tick(9, 0); igual(Inimigo.Estado.PATRULHA, f.estado); f.tick(8, 0); igual(Inimigo.Estado.PERSEGUE, f.estado); });
        t("ataca encostado: 5 de dano, depois a cada 3 ticks", () -> { Grade g = new Grade(5, 1); Inimigo e = new Inimigo(g, 0, 0, new int[][]{{0, 0}}); igual(5, e.tick(1, 0)); igual(Inimigo.Estado.ATACA, e.estado); igual(0, e.tick(1, 0)); igual(0, e.tick(1, 0)); igual(5, e.tick(1, 0)); });
        t("perde o jogador e volta a patrulha depois de 5 ticks", () -> { Grade g = new Grade(30, 1); Inimigo e = new Inimigo(g, 0, 0, new int[][]{{0, 0}}); e.tick(3, 0); igual(Inimigo.Estado.PERSEGUE, e.estado); for (int i = 0; i < 4; i++) { e.tick(29, 0); igual(Inimigo.Estado.PERSEGUE, e.estado); } e.tick(29, 0); igual(Inimigo.Estado.PATRULHA, e.estado); });
    }

    public static void main(String[] args) {
        long t0 = System.nanoTime();
        corpo();
        System.out.println("ASTRA_RESUMO ok=" + ok + " falha=" + falha + " ms=" + (System.nanoTime() - t0) / 1000000);
        System.exit(falha == 0 ? 0 : 1);
    }
}
