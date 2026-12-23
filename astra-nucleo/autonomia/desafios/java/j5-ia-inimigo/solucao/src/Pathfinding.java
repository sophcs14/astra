import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

public class Pathfinding {
    public static List<int[]> caminho(Grade g, int sx, int sy, int gx, int gy) {
        if (!g.livre(sx, sy) || !g.livre(gx, gy)) return null;
        int[][] veio = new int[g.altura][g.largura];
        for (int[] l : veio) java.util.Arrays.fill(l, -1);
        ArrayDeque<int[]> fila = new ArrayDeque<>();
        fila.add(new int[]{sx, sy});
        veio[sy][sx] = sy * g.largura + sx;
        int[] dx = {1, -1, 0, 0}, dy = {0, 0, 1, -1};
        while (!fila.isEmpty()) {
            int[] c = fila.poll();
            if (c[0] == gx && c[1] == gy) break;
            for (int d = 0; d < 4; d++) {
                int nx = c[0] + dx[d], ny = c[1] + dy[d];
                if (g.livre(nx, ny) && veio[ny][nx] < 0) { veio[ny][nx] = c[1] * g.largura + c[0]; fila.add(new int[]{nx, ny}); }
            }
        }
        if (veio[gy][gx] < 0) return null;
        List<int[]> r = new ArrayList<>();
        int x = gx, y = gy;
        while (!(x == sx && y == sy)) { r.add(new int[]{x, y}); int p = veio[y][x]; x = p % g.largura; y = p / g.largura; }
        r.add(new int[]{sx, sy});
        Collections.reverse(r);
        return r;
    }
}
