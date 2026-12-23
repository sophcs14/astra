import java.util.List;

public class Inimigo {
    public enum Estado { PATRULHA, PERSEGUE, ATACA }

    public int x, y;
    public Estado estado = Estado.PATRULHA;
    private final Grade grade;
    private final int[][] ronda;
    private int alvo = 0, semVer = 0, recarga = 0;

    public Inimigo(Grade grade, int x, int y, int[][] ronda) { this.grade = grade; this.x = x; this.y = y; this.ronda = ronda; }

    private void andar(List<int[]> c) { if (c != null && c.size() > 1) { x = c.get(1)[0]; y = c.get(1)[1]; } }

    public int tick(int jx, int jy) {
        List<int[]> c = Pathfinding.caminho(grade, x, y, jx, jy);
        boolean ve = c != null && c.size() - 1 <= 8;
        if (ve) {
            semVer = 0;
            if (Math.abs(x - jx) + Math.abs(y - jy) == 1) {
                if (estado != Estado.ATACA) { estado = Estado.ATACA; recarga = 0; }
                if (recarga == 0) { recarga = 2; return 5; }
                recarga--;
                return 0;
            }
            estado = Estado.PERSEGUE;
            andar(c);
            return 0;
        }
        semVer++;
        if (estado != Estado.PATRULHA && semVer < 5) return 0;
        estado = Estado.PATRULHA;
        if (ronda.length == 0) return 0;
        if (x == ronda[alvo][0] && y == ronda[alvo][1]) alvo = (alvo + 1) % ronda.length;
        andar(Pathfinding.caminho(grade, x, y, ronda[alvo][0], ronda[alvo][1]));
        return 0;
    }
}
