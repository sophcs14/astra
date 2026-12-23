public class Inimigo {
    public enum Estado { PATRULHA, PERSEGUE, ATACA }

    public int x, y;
    public Estado estado = Estado.PATRULHA;

    public Inimigo(Grade grade, int x, int y, int[][] ronda) { this.x = x; this.y = y; }

    /** Um passo da IA. Devolve o dano causado neste tick (0 se nao atacou). */
    public int tick(int jx, int jy) {
        return 0; // a implementar
    }
}
