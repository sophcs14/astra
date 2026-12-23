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

func _chao(m: Array) -> int:
	var n: int = 0
	for linha in m:
		n += str(linha).count(".")
	return n

func t_tamanho_e_so_parede_ou_chao():
	var m = _novo("masmorra").gerar(20, 12, 7)
	var ruim: String = ""
	for linha in m:
		for c in str(linha):
			if c != "#" and c != ".":
				ruim = c
	return _todos([_eq(m.size(), 12, "linhas"), _eq(str(m[0]).length(), 20, "colunas"), _eq(ruim, "", "caractere estranho")])

func t_borda_e_toda_parede():
	var m = _novo("masmorra").gerar(30, 20, 3)
	var ruim: int = 0
	for x in range(30):
		if str(m[0])[x] != "#" or str(m[19])[x] != "#":
			ruim += 1
	for y in range(20):
		if str(m[y])[0] != "#" or str(m[y])[29] != "#":
			ruim += 1
	return _eq(ruim, 0, "casas de borda que nao sao parede")

func t_comeca_em_1_1_no_chao():
	var m = _novo("masmorra").gerar(16, 16, 11)
	return _eq(str(m[1])[1], ".", "casa (1,1)")

func t_todo_o_chao_e_conectado():
	var m = _novo("masmorra").gerar(40, 25, 5)
	var vistos: Dictionary = {}
	var fila: Array = [Vector2i(1, 1)]
	vistos[Vector2i(1, 1)] = true
	var i: int = 0
	while i < fila.size():
		var p: Vector2i = fila[i]
		i += 1
		for d in [Vector2i(1, 0), Vector2i(-1, 0), Vector2i(0, 1), Vector2i(0, -1)]:
			var q: Vector2i = p + d
			if q.y < 0 or q.y >= m.size() or q.x < 0 or q.x >= str(m[q.y]).length():
				continue
			if str(m[q.y])[q.x] == "." and not vistos.has(q):
				vistos[q] = true
				fila.append(q)
	return _eq(vistos.size(), _chao(m), "casas de chao alcancaveis a partir de (1,1) x total de chao")

func t_pelo_menos_30_por_cento_e_chao():
	var m = _novo("masmorra").gerar(32, 32, 9)
	var area: int = 30 * 30
	return _ver(_chao(m) * 100 >= area * 30, "chao " + str(_chao(m)) + " de " + str(area))

func t_mesma_semente_mesmo_mapa_e_sementes_diferentes_mapas_diferentes():
	var g = _novo("masmorra")
	var a = g.gerar(24, 24, 1)
	var b = g.gerar(24, 24, 1)
	var c = g.gerar(24, 24, 2)
	return _todos([_ver(a == b, "mesma semente devia dar o mesmo mapa"), _ver(a != c, "sementes 1 e 2 deram o mesmo mapa")])

func t_tamanho_invalido_devolve_vazio():
	var g = _novo("masmorra")
	return _todos([_eq(g.gerar(4, 20, 1).size(), 0, "largura 4"), _eq(g.gerar(20, 3, 1).size(), 0, "altura 3"), _ver(g.gerar(5, 5, 1).size() == 5, "5x5 e valido")])

func t_64_por_64_em_menos_de_1_segundo():
	var t0: int = Time.get_ticks_msec()
	var m = _novo("masmorra").gerar(64, 64, 4)
	var ms: int = Time.get_ticks_msec() - t0
	return _todos([_eq(m.size(), 64, "linhas"), _ver(ms < 1000, "demorou " + str(ms) + " ms")])
