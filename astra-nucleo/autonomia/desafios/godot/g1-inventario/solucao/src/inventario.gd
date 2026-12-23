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
		if qtd == 0:
			break
		if p["nome"] == nome and p["qtd"] < MAX_PILHA:
			var cabe: int = min(MAX_PILHA - p["qtd"], qtd)
			p["qtd"] += cabe
			qtd -= cabe
	while qtd > 0 and itens.size() < espacos:
		var n: int = min(MAX_PILHA, qtd)
		itens.append({"nome": nome, "qtd": n})
		qtd -= n
	return qtd

func remover(nome: String, qtd: int) -> bool:
	if qtd <= 0 or contar(nome) < qtd:
		return false
	var i: int = itens.size() - 1
	while i >= 0 and qtd > 0:
		var p = itens[i]
		if p["nome"] == nome:
			var tira: int = min(p["qtd"], qtd)
			p["qtd"] -= tira
			qtd -= tira
			if p["qtd"] == 0:
				itens.remove_at(i)
		i -= 1
	return true
