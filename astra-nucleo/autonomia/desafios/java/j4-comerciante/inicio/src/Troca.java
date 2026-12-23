public final class Troca {
    public final String pagaTipo, daTipo;
    public final int pagaQtd, daQtd, maxUsos, nivelMin;
    int usos;

    public Troca(String pagaTipo, int pagaQtd, String daTipo, int daQtd, int maxUsos, int nivelMin) {
        this.pagaTipo = pagaTipo; this.pagaQtd = pagaQtd; this.daTipo = daTipo; this.daQtd = daQtd; this.maxUsos = maxUsos; this.nivelMin = nivelMin;
    }
}
