public enum Bioma {
    OCEANO, PRAIA, PLANICIE, MONTANHA;

    public static Bioma de(int altura) {
        if (altura <= 20) return OCEANO;
        if (altura <= 23) return PRAIA;
        if (altura <= 44) return PLANICIE;
        return MONTANHA;
    }
}
