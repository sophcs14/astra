public class Servidor {
    public static final double PASSO_MAX = 0.5;

    public void entrar(int id) { }

    public boolean receber(Comando c) { return false; /* a implementar */ }

    public double[] posicao(int id) { return new double[]{0, 0}; }

    public int ultimoSeq(int id) { return 0; }

    public int violacoes(int id) { return 0; }
}
