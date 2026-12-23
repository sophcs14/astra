extends SceneTree
# Testes de comportamento (protocolo ASTRA). A IA NAO tem acesso a este arquivo: o portao usa o do desafio original.
# Cada teste t_* NAO declara tipo de retorno: se der erro de execucao ele devolve null e conta como falha
# (com "-> String" o Godot devolveria "" e o erro passaria como sucesso). Retorna "" se passou, ou a mensagem.

var _ok: int = 0
var _falha: int = 0

func _eq(a, b, o: String = "valor") -> String:
	if a == b:
		return ""
	return "%s: esperava %s mas veio %s" % [o, str(b), str(a)]

func _perto(a, b, tol: float, o: String = "valor") -> String:
	if (typeof(a) != TYPE_FLOAT and typeof(a) != TYPE_INT) or absf(float(a) - float(b)) > tol:
		return "%s: esperava ~%s mas veio %s" % [o, str(b), str(a)]
	return ""

func _ver(c: bool, o: String) -> String:
	if c:
		return ""
	return o

func _todos(lista: Array) -> String:
	for s in lista:
		if s != "":
			return s
	return ""

func _novo(nome: String):
	var s = load("res://src/%s.gd" % nome)
	if s == null:
		return null
	return s.new()

func _init() -> void:
	var t0: int = Time.get_ticks_msec()
	for m in get_method_list():
		var nome: String = m["name"]
		if not nome.begins_with("t_"):
			continue
		var r = call(nome)
		if r == null:
			r = "erro de execucao (veja o log do Godot)"
		if r == "":
			_ok += 1
			print("ASTRA_OK " + nome.substr(2).replace("_", " "))
		else:
			_falha += 1
			print("ASTRA_FALHA " + nome.substr(2).replace("_", " ") + ": " + str(r).replace("\n", " "))
	print("ASTRA_RESUMO ok=%d falha=%d ms=%d" % [_ok, _falha, Time.get_ticks_msec() - t0])
	quit(1 if _falha > 0 else 0)

func t_adicionar_cabe_em_uma_pilha():
	var i = _novo("inventario")
	return _todos([_eq(i.adicionar("pedra", 10), 0, "resto"), _eq(i.contar("pedra"), 10)])

func t_completa_a_pilha_existente_e_abre_outra():
	var i = _novo("inventario")
	i.adicionar("pedra", 60)
	return _todos([_eq(i.adicionar("pedra", 10), 0, "resto"), _eq(i.contar("pedra"), 70), _eq(i.itens.size(), 2, "pilhas"), _eq(i.itens[0]["qtd"], 64, "primeira pilha cheia")])

func t_cem_itens_viram_64_mais_36():
	var i = _novo("inventario")
	i.adicionar("madeira", 100)
	return _todos([_eq(i.itens.size(), 2), _eq(i.itens[1]["qtd"], 36)])

func t_itens_diferentes_nao_se_misturam():
	var i = _novo("inventario")
	i.adicionar("pedra", 5)
	i.adicionar("terra", 5)
	return _todos([_eq(i.itens.size(), 2), _eq(i.contar("pedra"), 5)])

func t_inventario_cheio_devolve_o_que_nao_coube():
	var i = _novo("inventario")
	i.espacos = 2
	var a = i.adicionar("a", 64)
	var b = i.adicionar("b", 60)
	var c = i.adicionar("b", 10)
	var d = i.adicionar("c", 1)
	return _todos([_eq(a, 0), _eq(b, 0), _eq(c, 6, "so cabem 4"), _eq(i.contar("b"), 64), _eq(d, 1, "sem espaco")])

func t_remover_tira_de_varias_pilhas_e_libera_espaco():
	var i = _novo("inventario")
	i.adicionar("pedra", 100)
	var r = i.remover("pedra", 40)
	return _todos([_ver(r, "devia remover"), _eq(i.contar("pedra"), 60), _eq(i.itens.size(), 1, "a pilha vazia some")])

func t_remover_mais_do_que_tem_nao_muda_nada():
	var i = _novo("inventario")
	i.adicionar("pedra", 10)
	var a = i.remover("pedra", 11)
	var b = i.remover("ouro", 1)
	return _todos([_eq(a, false), _eq(i.contar("pedra"), 10), _eq(b, false)])

func t_quantidade_invalida():
	var i = _novo("inventario")
	i.adicionar("pedra", 10)
	var a = i.remover("pedra", 0)
	var b = i.remover("pedra", -3)
	return _todos([_eq(a, false), _eq(b, false), _eq(i.contar("pedra"), 10)])

func t_remover_tudo_e_adicionar_de_novo():
	var i = _novo("inventario")
	i.espacos = 1
	i.adicionar("pedra", 64)
	var r = i.remover("pedra", 64)
	var resto = i.adicionar("ouro", 5)
	return _todos([_ver(r, "devia remover"), _eq(i.itens.size(), 1), _eq(resto, 0, "o espaco foi liberado")])
