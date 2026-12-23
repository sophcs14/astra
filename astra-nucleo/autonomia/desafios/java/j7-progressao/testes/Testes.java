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
        t("xp para cada nivel", () -> { igual(0, Progressao.xpParaNivel(1)); igual(100, Progressao.xpParaNivel(2)); igual(300, Progressao.xpParaNivel(3)); igual(600, Progressao.xpParaNivel(4)); });
        t("nivel pelo xp total", () -> { Progressao p = new Progressao(); igual(1, p.nivel()); p.ganharXp(99); igual(1, p.nivel()); p.ganharXp(1); igual(2, p.nivel()); p.ganharXp(200); igual(3, p.nivel()); });
        t("nivel maximo 20", () -> { Progressao p = new Progressao(); p.ganharXp(5_000_000); igual(20, p.nivel()); });
        t("xp negativo e erro", () -> { try { new Progressao().ganharXp(-5); } catch (IllegalArgumentException e) { return; } throw new AssertionError("devia lancar IllegalArgumentException"); });
        t("ouvinte chamado uma vez por nivel", () -> { Progressao p = new Progressao(); java.util.List<Integer> v = new java.util.ArrayList<>(); p.aoSubir(v::add); p.ganharXp(350); igual("[2, 3]", v.toString()); p.ganharXp(10); igual("[2, 3]", v.toString()); p.ganharXp(300); igual("[2, 3, 4]", v.toString()); });
        t("habilidades por nivel", () -> { Progressao p = new Progressao(); igual("[]", p.habilidades().toString()); p.ganharXp(100); igual("[pulo-duplo]", p.habilidades().toString()); p.ganharXp(500); igual("[pulo-duplo, visao-noturna]", p.habilidades().toString()); p.ganharXp(100000); igual("[pulo-duplo, visao-noturna, voo]", p.habilidades().toString()); });
        t("serializar e ler (ida e volta)", () -> { Progressao p = new Progressao(); p.ganharXp(777); igual("v1;777", p.serializar()); Progressao q = Progressao.ler("v1;777"); igual(777, q.xp()); igual(p.nivel(), q.nivel()); });
        t("ler recusa texto invalido", () -> { for (String ruim : new String[]{null, "", "v2;10", "v1;abc", "v1;-5", "v1;99999999", "v1", "v1;1;2"}) { try { Progressao.ler(ruim); } catch (IllegalArgumentException e) { continue; } throw new AssertionError("aceitou: " + ruim); } });
    }

    public static void main(String[] args) {
        long t0 = System.nanoTime();
        corpo();
        System.out.println("ASTRA_RESUMO ok=" + ok + " falha=" + falha + " ms=" + (System.nanoTime() - t0) / 1000000);
        System.exit(falha == 0 ? 0 : 1);
    }
}
