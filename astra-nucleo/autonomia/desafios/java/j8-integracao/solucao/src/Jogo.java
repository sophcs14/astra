import java.util.ArrayList;
import java.util.List;

public class Jogo {
    private final Inventario inv;
    private final Progressao prog;
    private final Comerciante merc;
    private final List<String> pendentes = new ArrayList<>();

    public Jogo(Inventario inventario, Progressao progressao, Comerciante comerciante) {
        this.inv = inventario;
        this.prog = progressao;
        this.merc = comerciante;
        this.prog.aoSubir(n -> { pendentes.add("nivel:" + n); merc.reputacao(3); });
    }

    public List<String> matar(String tipo) {
        int xp; String item; int qtd;
        switch (tipo) {
            case "zumbi": xp = 25; item = "carne"; qtd = 2; break;
            case "esqueleto": xp = 40; item = "osso"; qtd = 3; break;
            case "chefe": xp = 500; item = "diamante"; qtd = 5; break;
            default: throw new IllegalArgumentException("tipo desconhecido: " + tipo);
        }
        List<String> eventos = new ArrayList<>();
        eventos.add("xp+" + xp);
        inv.adicionar(item, qtd);
        eventos.add("drop:" + item + "x" + qtd);
        pendentes.clear();
        prog.ganharXp(xp);
        eventos.addAll(pendentes);
        pendentes.clear();
        return eventos;
    }

    public boolean comprar(int indice) { return merc.negociar(inv, indice); }

    public String salvar() { return prog.serializar(); }

    public boolean carregar(String texto) {
        try {
            Progressao nova = Progressao.ler(texto);
            pendentes.clear();
            prog.definirXp(nova.xp());
            return true;
        } catch (IllegalArgumentException e) { return false; }
    }
}
