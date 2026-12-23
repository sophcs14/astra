import java.util.List;

public class Comerciante {
    private final List<Troca> trocas;

    public Comerciante(List<Troca> trocas) { this.trocas = trocas; }

    public int nivel() { return 1; }

    public boolean negociar(Inventario jogador, int indice) {
        return false; // a implementar
    }

    public void reabastecer() { }
}
