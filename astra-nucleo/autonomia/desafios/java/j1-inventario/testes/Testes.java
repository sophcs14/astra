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
        t("adicionar 100 divide em duas pilhas", () -> { Inventario i = new Inventario(); igual(0, i.adicionar("pedra", 100)); igual(100, i.contar("pedra")); igual(2, i.ocupados()); });
        t("devolve o que nao coube", () -> { Inventario i = new Inventario(); igual(1, i.adicionar("pedra", 64 * 9 + 1)); igual(576, i.contar("pedra")); igual(9, i.ocupados()); });
        t("completa pilhas antes de abrir espaco novo", () -> { Inventario i = new Inventario(); i.adicionar("ferro", 30); i.adicionar("ferro", 50); igual(80, i.contar("ferro")); igual(2, i.ocupados()); });
        t("tipos diferentes nao se misturam", () -> { Inventario i = new Inventario(); i.adicionar("ferro", 10); i.adicionar("ouro", 10); igual(10, i.contar("ferro")); igual(2, i.ocupados()); });
        t("inventario cheio de outro item recusa tudo", () -> { Inventario i = new Inventario(); for (int k = 0; k < 9; k++) i.adicionar("t" + k, 1); igual(5, i.adicionar("pedra", 5)); igual(0, i.contar("pedra")); });
        t("remover atravessa pilhas", () -> { Inventario i = new Inventario(); i.adicionar("pedra", 100); verdade(i.remover("pedra", 70), "devia remover"); igual(30, i.contar("pedra")); });
        t("remover sem quantidade nao mexe em nada", () -> { Inventario i = new Inventario(); i.adicionar("pedra", 10); verdade(!i.remover("pedra", 11), "devia recusar"); igual(10, i.contar("pedra")); });
        t("espaco liberado volta a ser usado", () -> { Inventario i = new Inventario(); i.adicionar("pedra", 64 * 9); i.remover("pedra", 64); igual(0, i.adicionar("ouro", 64)); });
    }

    public static void main(String[] args) {
        long t0 = System.nanoTime();
        corpo();
        System.out.println("ASTRA_RESUMO ok=" + ok + " falha=" + falha + " ms=" + (System.nanoTime() - t0) / 1000000);
        System.exit(falha == 0 ? 0 : 1);
    }
}
