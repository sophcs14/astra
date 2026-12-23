public class Projetil {
    public double x, y, vx, vy;

    public Projetil(double x, double y, double velocidade, double anguloGraus) {
        this.x = x; this.y = y;
        double a = Math.toRadians(anguloGraus);
        this.vx = velocidade * Math.cos(a);
        this.vy = velocidade * Math.sin(a);
    }

    /** Avanca dt segundos: primeiro a velocidade, depois a posicao. */
    public void passo(double dt) {
        vy += Fisica.GRAVIDADE * dt;
        x += vx * dt;
        y += vy * dt;
    }
}
