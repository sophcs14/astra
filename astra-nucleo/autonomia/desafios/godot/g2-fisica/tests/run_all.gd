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

func _proj(px: float, py: float, v: float, ang: float):
	var p = _novo("projetil")
	p.iniciar(px, py, v, ang)
	return p

func _mundo(chao: float):
	var m = _novo("mundo")
	m.altura_chao = chao
	return m

func t_gravidade_e_9_8():
	var F = load("res://src/fisica.gd")
	return _perto(F.GRAVIDADE, 9.8, 0.0001)

func t_altura_maxima_a_45_graus_e_20_ms():
	var p = _proj(0, 0, 20, 45)
	var maximo: float = 0.0
	for i in range(4000):
		p.passo(0.001)
		maximo = max(maximo, p.y)
	return _perto(maximo, 10.2, 0.2)

func t_o_projetil_acaba_descendo():
	var p = _proj(0, 0, 10, 90)
	for i in range(3000):
		p.passo(0.001)
	return _ver(p.vy < 0.0, "vy devia ser negativo depois de 3 s")

func t_tempo_de_voo_ate_o_chao():
	var p = _proj(0, 0.0001, 20, 45)
	return _perto(_mundo(0).tempo_de_voo(p, 0.001), 2.886, 0.03)

func t_alcance_horizontal():
	var p = _proj(0, 0.0001, 20, 45)
	_mundo(0).tempo_de_voo(p, 0.001)
	return _perto(p.x, 40.8, 0.8)

func t_quique_volta_para_cima_com_metade_da_velocidade():
	var p = _proj(0, 0, 0, 0)
	p.y = -0.01
	p.vy = -10.0
	var q = _mundo(0).colidir(p)
	return _todos([_ver(q, "devia quicar"), _perto(p.vy, 5.0, 0.0001, "vy"), _perto(p.y, 0.0, 0.0001, "y")])

func t_acima_do_chao_nao_quica():
	var p = _proj(0, 5, 0, 0)
	return _ver(not _mundo(0).colidir(p), "nao devia quicar")

func t_o_segundo_quique_e_mais_baixo_que_o_primeiro():
	var m = _mundo(0)
	var p = _proj(0, 10, 0, 0)
	var alt: Array = []
	var topo: float = 0.0
	var quiques: int = 0
	var i: int = 0
	while i < 20000 and quiques < 2:
		p.passo(0.001)
		topo = max(topo, p.y)
		if m.colidir(p):
			alt.append(topo)
			topo = 0.0
			quiques += 1
		i += 1
	return _todos([_eq(quiques, 2, "quiques"), _ver(alt.size() == 2 and alt[1] < alt[0], "o segundo quique devia ser mais baixo: " + str(alt))])
