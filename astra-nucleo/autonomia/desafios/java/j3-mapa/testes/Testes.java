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
        t("tamanho e faixa de alturas", () -> { int[][] m = GeradorMapa.gerar(1, 64, 48); igual(48, m.length); igual(64, m[0].length); for (int[] l : m) for (int h : l) verdade(h >= 0 && h <= 63, "altura fora de 0..63: " + h); });
        t("mesma semente, mesmo mapa", () -> igual(java.util.Arrays.deepToString(GeradorMapa.gerar(7, 40, 40)), java.util.Arrays.deepToString(GeradorMapa.gerar(7, 40, 40))));
        t("sementes diferentes, mapas diferentes", () -> verdade(!java.util.Arrays.deepEquals(GeradorMapa.gerar(1, 40, 40), GeradorMapa.gerar(2, 40, 40)), "mapas iguais"));
        t("mapa suave (nada de ruido branco)", () -> { for (long s = 1; s <= 3; s++) { int[][] m = GeradorMapa.gerar(s, 64, 64); long soma = 0, n = 0; int max = 0; for (int y = 0; y < 64; y++) for (int x = 1; x < 64; x++) { int d = Math.abs(m[y][x] - m[y][x - 1]); soma += d; n++; max = Math.max(max, d); } verdade((double) soma / n <= 3.0 && max <= 14, "semente " + s + ": media " + (double) soma / n + " max " + max); } });
        t("tem mar e montanha em varias sementes", () -> { for (long s = 1; s <= 5; s++) { int[][] m = GeradorMapa.gerar(s, 64, 64); int mar = 0, mont = 0; for (int[] l : m) for (int h : l) { if (h <= 20) mar++; if (h >= 45) mont++; } verdade(mar >= 4096 * 0.03, "pouco mar na semente " + s + ": " + mar); verdade(mont >= 4096 * 0.03, "pouca montanha na semente " + s + ": " + mont); } });
        t("bioma por altura", () -> { igual("OCEANO", Bioma.de(0).name()); igual("OCEANO", Bioma.de(20).name()); igual("PRAIA", Bioma.de(21).name()); igual("PRAIA", Bioma.de(23).name()); igual("PLANICIE", Bioma.de(24).name()); igual("PLANICIE", Bioma.de(44).name()); igual("MONTANHA", Bioma.de(45).name()); igual("MONTANHA", Bioma.de(63).name()); });
        t("512x512 em menos de 1,5 s", () -> { long t0 = System.nanoTime(); GeradorMapa.gerar(3, 512, 512); long ms = (System.nanoTime() - t0) / 1000000; verdade(ms < 1500, "demorou " + ms + " ms"); });
        t("tamanhos pequenos e nao multiplos", () -> { int[][] m = GeradorMapa.gerar(5, 5, 3); igual(3, m.length); igual(5, m[0].length); int[][] u = GeradorMapa.gerar(5, 1, 1); igual(1, u.length); });
    }

    public static void main(String[] args) {
        long t0 = System.nanoTime();
        corpo();
        System.out.println("ASTRA_RESUMO ok=" + ok + " falha=" + falha + " ms=" + (System.nanoTime() - t0) / 1000000);
        System.exit(falha == 0 ? 0 : 1);
    }
}
