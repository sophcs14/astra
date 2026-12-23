public class Testes {
    static int ok = 0, falha = 0;
    static void t(String nome, Runnable r) {
        try { r.run(); System.out.println("ASTRA_OK " + nome); ok++; }
        catch (Throwable e) { System.out.println("ASTRA_FALHA " + nome + ": " + String.valueOf(e.getMessage()).replace('\n', ' ')); falha++; }
    }
    static void igual(Object a, Object b) { if (!java.util.Objects.equals(a, b)) throw new AssertionError("esperava " + a + " mas veio " + b); }
    static void perto(double a, double b, double tol) { if (Math.abs(a - b) > tol) throw new AssertionError("esperava ~" + a + " (+-" + tol + ") mas veio " + b); }
    static void verdade(boolean c, String m) { if (!c) throw new AssertionError(m); }
    static Comerciante comerciante() {
        return new Comerciante(java.util.Arrays.asList(
            new Troca("esmeralda", 1, "pao", 3, 5, 1), new Troca("esmeralda", 2, "flecha", 8, 5, 1),
            new Troca("esmeralda", 1, "pedra", 1, 20, 1), new Troca("esmeralda", 5, "espada", 1, 1, 2)));
    }
    static Jogo novoJogo(Inventario i, Progressao p, Comerciante c) { return new Jogo(i, p, c); }
    static void corpo() {
        t("matar zumbi: xp e drop", () -> { Inventario i = new Inventario(); Progressao p = new Progressao(); Jogo j = novoJogo(i, p, comerciante()); igual("[xp+25, drop:carnex2]", j.matar("zumbi").toString()); igual(25, p.xp()); igual(2, i.contar("carne")); });
        t("matar esqueleto", () -> { Inventario i = new Inventario(); Jogo j = novoJogo(i, new Progressao(), comerciante()); igual("[xp+40, drop:ossox3]", j.matar("esqueleto").toString()); igual(3, i.contar("osso")); });
        t("tipo desconhecido", () -> { try { novoJogo(new Inventario(), new Progressao(), comerciante()).matar("dragao"); } catch (IllegalArgumentException e) { return; } throw new AssertionError("devia lancar IllegalArgumentException"); });
        t("chefe sobe varios niveis e avisa cada um", () -> { Inventario i = new Inventario(); Progressao p = new Progressao(); Jogo j = novoJogo(i, p, comerciante()); igual("[xp+500, drop:diamantex5, nivel:2, nivel:3]", j.matar("chefe").toString()); igual(3, p.nivel()); });
        t("subir de nivel da reputacao ao comerciante e libera troca", () -> { Inventario i = new Inventario(); i.adicionar("esmeralda", 5); Comerciante c = comerciante(); Jogo j = novoJogo(i, new Progressao(), c); igual(1, c.nivel()); verdade(!j.comprar(3), "troca de nivel 2 ainda fechada"); j.matar("chefe"); igual(2, c.nivel()); verdade(j.comprar(3), "agora devia abrir"); igual(1, i.contar("espada")); });
        t("drop que nao cabe se perde sem erro", () -> { Inventario i = new Inventario(); for (int k = 0; k < 9; k++) i.adicionar("t" + k, 1); Jogo j = novoJogo(i, new Progressao(), comerciante()); igual("[xp+25, drop:carnex2]", j.matar("zumbi").toString()); igual(0, i.contar("carne")); });
        t("salvar e carregar", () -> { Progressao p = new Progressao(); Jogo j = novoJogo(new Inventario(), p, comerciante()); j.matar("chefe"); String s = j.salvar(); igual("v1;500", s); Progressao q = new Progressao(); Jogo k = novoJogo(new Inventario(), q, comerciante()); verdade(k.carregar(s), "carregou"); igual(500, q.xp()); igual(3, q.nivel()); });
        t("carregar texto invalido nao muda nada", () -> { Progressao p = new Progressao(); Jogo j = novoJogo(new Inventario(), p, comerciante()); j.matar("zumbi"); verdade(!j.carregar("lixo"), "devia recusar"); igual(25, p.xp()); });
        t("carregar nao dispara eventos de nivel nem reputacao", () -> { Comerciante c = comerciante(); Progressao p = new Progressao(); Jogo j = novoJogo(new Inventario(), p, c); j.carregar("v1;5000"); igual(1, c.nivel()); });
    }

    public static void main(String[] args) {
        long t0 = System.nanoTime();
        corpo();
        System.out.println("ASTRA_RESUMO ok=" + ok + " falha=" + falha + " ms=" + (System.nanoTime() - t0) / 1000000);
        System.exit(falha == 0 ? 0 : 1);
    }
}
