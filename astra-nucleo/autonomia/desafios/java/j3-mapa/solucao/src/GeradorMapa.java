import java.util.Random;

public class GeradorMapa {
    public static final int NIVEL_MAR = 20, MAX = 63;

    private static double[][] grade(long semente, int gw, int gh, int oitava) {
        Random r = new Random(semente * 31 + oitava);
        double[][] g = new double[gh][gw];
        for (double[] linha : g) for (int x = 0; x < gw; x++) linha[x] = r.nextDouble();
        return g;
    }

    private static double suave(double t) { return t * t * (3 - 2 * t); }

    private static double amostra(double[][] g, double fx, double fy) {
        int x0 = (int) fx, y0 = (int) fy;
        double tx = suave(fx - x0), ty = suave(fy - y0);
        double a = g[y0][x0] + (g[y0][x0 + 1] - g[y0][x0]) * tx;
        double b = g[y0 + 1][x0] + (g[y0 + 1][x0 + 1] - g[y0 + 1][x0]) * tx;
        return a + (b - a) * ty;
    }

    public static int[][] gerar(long semente, int largura, int altura) {
        int[] celula = {16, 8};
        double[] peso = {1.0, 0.35};
        double[][] v = new double[altura][largura];
        double min = Double.MAX_VALUE, max = -Double.MAX_VALUE;
        for (int o = 0; o < celula.length; o++) {
            int c = celula[o];
            double[][] g = grade(semente, largura / c + 3, altura / c + 3, o);
            for (int y = 0; y < altura; y++) for (int x = 0; x < largura; x++) v[y][x] += peso[o] * amostra(g, (double) x / c, (double) y / c);
        }
        for (double[] l : v) for (double d : l) { min = Math.min(min, d); max = Math.max(max, d); }
        int[][] mapa = new int[altura][largura];
        double faixa = Math.max(1e-9, max - min);
        for (int y = 0; y < altura; y++) for (int x = 0; x < largura; x++) mapa[y][x] = (int) Math.round((v[y][x] - min) / faixa * MAX);
        return mapa;
    }
}
