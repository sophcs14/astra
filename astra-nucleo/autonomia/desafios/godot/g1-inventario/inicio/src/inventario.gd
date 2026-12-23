extends RefCounted

const MAX_PILHA: int = 64

var espacos: int = 9
var itens: Array = []   # cada pilha e {"nome": String, "qtd": int}

func contar(nome: String) -> int:
	var total: int = 0
	for p in itens:
		if p["nome"] == nome:
			total += p["qtd"]
	return total

func adicionar(nome: String, qtd: int) -> int:
	for p in itens:
		if p["nome"] == nome:
			p["qtd"] = min(MAX_PILHA, p["qtd"] + qtd)
			return 0
	if itens.size() < espacos:
		itens.append({"nome": nome, "qtd": min(qtd, MAX_PILHA)})
		return 0
	return qtd

func remover(nome: String, qtd: int) -> bool:
	for p in itens:
		if p["nome"] == nome:
			p["qtd"] = p["qtd"] - min(p["qtd"], qtd)
			return true
	return true
