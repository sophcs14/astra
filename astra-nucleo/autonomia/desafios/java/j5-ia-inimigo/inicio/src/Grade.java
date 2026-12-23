public final class Grade {
    public final int largura, altura;
    private final boolean[][] parede;

    public Grade(int largura, int altura) { this.largura = largura; this.altura = altura; this.parede = new boolean[altura][largura]; }

    /** Linhas de texto: '#' e parede, qualquer outro caractere e chao. */
    public static Grade de(String... linhas) {
        Grade g = new Grade(linhas[0].length(), linhas.length);
        for (int y = 0; y < linhas.length; y++) for (int x = 0; x < linhas[y].length(); x++) g.parede[y][x] = linhas[y].charAt(x) == '#';
        return g;
    }

    public boolean livre(int x, int y) { return x >= 0 && y >= 0 && x < largura && y < altura && !parede[y][x]; }
}
