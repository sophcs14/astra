public class Testes {
    static int ok = 0, falha = 0;
    static void t(String nome, Runnable r) {
        try { r.run(); System.out.println("ASTRA_OK " + nome); ok++; }
        catch (Throwable e) { System.out.println("ASTRA_FALHA " + nome + ": " + String.valueOf(e.getMessage()).replace('\n', ' ')); falha++; }
    }
    static void igual(Object a, Object b) { if (!java.util.Objects.equals(a, b)) throw new AssertionError("esperava " + a + " mas veio " + b); }
    static void perto(double a, double b, double tol) { if (Math.abs(a - b) > tol) throw new AssertionError("esperava ~" + a + " (+-" + tol + ") mas veio " + b); }
    static void verdade(boolean c, String m) { if (!c) throw new AssertionError(m); }
    static Comerciante ofertas() {
        return new Comerciante(java.util.Arrays.asList(
            new Troca("esmeralda", 1, "pao", 3, 2, 1),
            new Troca("esmeralda", 2, "flecha", 8, 3, 1),
            new Troca("esmeralda", 1, "pedra", 1, 20, 1),
            new Troca("esmeralda", 5, "espada", 1, 1, 2)));
    }
    static void corpo() {
        t("troca simples funciona", () -> { Inventario j = new Inventario(); j.adicionar("esmeralda", 1); Comerciante c = ofertas(); verdade(c.negociar(j, 0), "devia trocar"); igual(0, j.contar("esmeralda")); igual(3, j.contar("pao")); });
        t("sem o que pagar nao troca nem muda nada", () -> { Inventario j = new Inventario(); j.adicionar("esmeralda", 1); Comerciante c = ofertas(); verdade(!c.negociar(j, 1), "so tem 1, precisa de 2"); igual(1, j.contar("esmeralda")); });
        t("indice invalido", () -> { Comerciante c = ofertas(); verdade(!c.negociar(new Inventario(), -1), "-1"); verdade(!c.negociar(new Inventario(), 9), "9"); });
        t("inventario sem espaco: recusa e devolve o pagamento", () -> { Inventario j = new Inventario(); for (int k = 0; k < 8; k++) j.adicionar("t" + k, 1); j.adicionar("esmeralda", 2); verdade(!ofertas().negociar(j, 0), "nao cabe 3 paes"); igual(2, j.contar("esmeralda")); igual(0, j.contar("pao")); });
        t("espaco liberado pelo proprio pagamento conta", () -> { Inventario j = new Inventario(); for (int k = 0; k < 8; k++) j.adicionar("t" + k, 1); j.adicionar("esmeralda", 1); verdade(ofertas().negociar(j, 0), "o espaco da esmeralda libera 1 slot"); igual(3, j.contar("pao")); });
        t("acaba o estoque (maxUsos) e reabastece", () -> { Inventario j = new Inventario(); j.adicionar("esmeralda", 5); Comerciante c = ofertas(); verdade(c.negociar(j, 0), "1"); verdade(c.negociar(j, 0), "2"); verdade(!c.negociar(j, 0), "3 passa do maximo (2)"); c.reabastecer(); verdade(c.negociar(j, 0), "depois de reabastecer"); });
        t("nivel sobe com 3 e com 8 trocas", () -> { Inventario j = new Inventario(); j.adicionar("esmeralda", 40); Comerciante c = ofertas(); igual(1, c.nivel()); for (int k = 0; k < 3; k++) { c.negociar(j, 2); } igual(2, c.nivel()); for (int k = 0; k < 5; k++) { c.negociar(j, 2); } igual(3, c.nivel()); });
        t("troca de nivel alto so abre quando o comerciante sobe", () -> { Inventario j = new Inventario(); j.adicionar("esmeralda", 40); Comerciante c = ofertas(); verdade(!c.negociar(j, 3), "nivel 2 ainda fechado"); for (int k = 0; k < 3; k++) c.negociar(j, 2); verdade(c.negociar(j, 3), "agora no nivel 2 devia abrir"); igual(1, j.contar("espada")); });
    }

    public static void main(String[] args) {
        long t0 = System.nanoTime();
        corpo();
        System.out.println("ASTRA_RESUMO ok=" + ok + " falha=" + falha + " ms=" + (System.nanoTime() - t0) / 1000000);
        System.exit(falha == 0 ? 0 : 1);
    }
}
