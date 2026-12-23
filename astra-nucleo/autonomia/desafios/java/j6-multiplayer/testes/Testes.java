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
        t("movimento valido atualiza a posicao", () -> { Servidor s = new Servidor(); s.entrar(1); verdade(s.receber(new Comando(1, 1, 0.3, 0.4)), "aceito"); perto(0.3, s.posicao(1)[0], 1e-9); perto(0.4, s.posicao(1)[1], 1e-9); igual(1, s.ultimoSeq(1)); });
        t("jogador desconhecido e ignorado", () -> { Servidor s = new Servidor(); verdade(!s.receber(new Comando(9, 1, 0.1, 0)), "desconhecido"); });
        t("comando repetido nao move de novo", () -> { Servidor s = new Servidor(); s.entrar(1); s.receber(new Comando(1, 1, 0.1, 0)); verdade(!s.receber(new Comando(1, 1, 0.1, 0)), "duplicado"); perto(0.1, s.posicao(1)[0], 1e-9); });
        t("comando antigo (fora de ordem) e ignorado", () -> { Servidor s = new Servidor(); s.entrar(1); s.receber(new Comando(1, 5, 0.1, 0)); verdade(!s.receber(new Comando(1, 3, 0.1, 0)), "antigo"); perto(0.1, s.posicao(1)[0], 1e-9); igual(5, s.ultimoSeq(1)); });
        t("trapaca de velocidade: nao move, conta violacao, seq avanca", () -> { Servidor s = new Servidor(); s.entrar(1); verdade(!s.receber(new Comando(1, 1, 2, 0)), "trapaca"); perto(0, s.posicao(1)[0], 1e-9); igual(1, s.violacoes(1)); igual(1, s.ultimoSeq(1)); });
        t("passo no limite e aceito", () -> { Servidor s = new Servidor(); s.entrar(1); verdade(s.receber(new Comando(1, 1, 0.3, 0.4)), "modulo 0,5 exato"); });
        t("cliente preve na hora", () -> { Cliente c = new Cliente(1); Comando k = c.mover(0.3, 0); perto(0.3, c.x(), 1e-9); igual(1, k.seq); igual(1, c.pendentes()); igual(2, c.mover(0.1, 0).seq); });
        t("reconciliacao com latencia reaplica os pendentes", () -> { Cliente c = new Cliente(1); Servidor s = new Servidor(); s.entrar(1); java.util.List<Comando> env = new java.util.ArrayList<>(); for (int i = 0; i < 5; i++) env.add(c.mover(0.1, 0)); for (int i = 0; i < 3; i++) s.receber(env.get(i)); double[] p = s.posicao(1); c.aplicarSnapshot(p[0], p[1], s.ultimoSeq(1)); perto(0.5, c.x(), 1e-9); igual(2, c.pendentes()); });
        t("reconciliacao depois de trapaca corrige o cliente", () -> { Cliente c = new Cliente(1); Servidor s = new Servidor(); s.entrar(1); Comando k = c.mover(2, 0); perto(2, c.x(), 1e-9); s.receber(k); double[] p = s.posicao(1); c.aplicarSnapshot(p[0], p[1], s.ultimoSeq(1)); perto(0, c.x(), 1e-9); igual(0, c.pendentes()); });
        t("dois jogadores nao se misturam", () -> { Servidor s = new Servidor(); s.entrar(1); s.entrar(2); s.receber(new Comando(1, 1, 0.2, 0)); s.receber(new Comando(2, 1, 0, 0.4)); perto(0.2, s.posicao(1)[0], 1e-9); perto(0.0, s.posicao(2)[0], 1e-9); perto(0.4, s.posicao(2)[1], 1e-9); });
    }

    public static void main(String[] args) {
        long t0 = System.nanoTime();
        corpo();
        System.out.println("ASTRA_RESUMO ok=" + ok + " falha=" + falha + " ms=" + (System.nanoTime() - t0) / 1000000);
        System.exit(falha == 0 ? 0 : 1);
    }
}
