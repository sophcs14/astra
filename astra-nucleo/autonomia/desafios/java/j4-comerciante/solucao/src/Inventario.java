public class Inventario {
    public static final int SLOTS = 9, MAX_PILHA = 64;
    private final ItemStack[] slots = new ItemStack[SLOTS];

    /** Adiciona e devolve quanto NAO coube. */
    public int adicionar(String tipo, int qtd) {
        for (int i = 0; i < SLOTS && qtd > 0; i++) {
            if (slots[i] != null && slots[i].tipo.equals(tipo)) {
                int poe = Math.min(MAX_PILHA - slots[i].qtd, qtd);
                slots[i].qtd += poe;
                qtd -= poe;
            }
        }
        for (int i = 0; i < SLOTS && qtd > 0; i++) {
            if (slots[i] == null) {
                int poe = Math.min(MAX_PILHA, qtd);
                slots[i] = new ItemStack(tipo, poe);
                qtd -= poe;
            }
        }
        return qtd;
    }

    /** Cabe qtd deste tipo (completando pilhas e usando espacos vazios)? */
    public boolean cabe(String tipo, int qtd) {
        int livre = 0;
        for (ItemStack s : slots) { if (s == null) livre += MAX_PILHA; else if (s.tipo.equals(tipo)) livre += MAX_PILHA - s.qtd; }
        return livre >= qtd;
    }

    public int contar(String tipo) {
        int n = 0;
        for (ItemStack s : slots) if (s != null && s.tipo.equals(tipo)) n += s.qtd;
        return n;
    }

    public int ocupados() {
        int n = 0;
        for (ItemStack s : slots) if (s != null) n++;
        return n;
    }

    /** Remove so se houver quantidade suficiente; senao nao mexe em nada. */
    public boolean remover(String tipo, int qtd) {
        if (contar(tipo) < qtd) return false;
        for (int i = SLOTS - 1; i >= 0 && qtd > 0; i--) {
            if (slots[i] != null && slots[i].tipo.equals(tipo)) {
                int tira = Math.min(slots[i].qtd, qtd);
                slots[i].qtd -= tira;
                qtd -= tira;
                if (slots[i].qtd == 0) slots[i] = null;
            }
        }
        return true;
    }
}
