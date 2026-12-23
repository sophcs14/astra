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

const ABERTA: Array = [
	"..........",
	"..........",
	"..........",
	"..........",
	"..........",
]
const MURO: Array = [
	"..#.......",
	"..#.......",
	"..#.......",
	"..#.......",
	"..........",
]

func _livre_em(grade: Array, p: Vector2i) -> bool:
	if p.y < 0 or p.y >= grade.size():
		return false
	var l: String = str(grade[p.y])
	return p.x >= 0 and p.x < l.length() and l[p.x] != "#"

func _inimigo(pos: Vector2i, visao: int, alcance: int, pac: int, rota: Array):
	var e = _novo("inimigo")
	e.iniciar(pos, visao, alcance, pac, rota)
	return e

func t_caminho_reto_numa_grade_aberta():
	var c = _novo("grade").caminho(ABERTA, Vector2i(0, 0), Vector2i(3, 0))
	return _todos([_eq(c.size(), 3, "passos"), _eq(c[0], Vector2i(1, 0)), _eq(c[2], Vector2i(3, 0))])

func t_sem_diagonais_distancia_de_manhattan():
	var c = _novo("grade").caminho(ABERTA, Vector2i(0, 0), Vector2i(3, 2))
	return _eq(c.size(), 5)

func t_contorna_o_muro_pelo_caminho_mais_curto():
	var c = _novo("grade").caminho(MURO, Vector2i(0, 0), Vector2i(4, 0))
	var ruim: String = ""
	for p in c:
		if not _livre_em(MURO, p):
			ruim = "passou pela parede em " + str(p)
	return _todos([_eq(c.size(), 12, "ida pelo vao de baixo"), _eq(ruim, "")])

func t_partida_igual_ao_destino_e_caminho_vazio():
	var c = _novo("grade").caminho(ABERTA, Vector2i(2, 2), Vector2i(2, 2))
	return _ver(c != null and c.size() == 0, "devia ser []")

func t_sem_caminho_ou_ponto_invalido_devolve_null():
	var g = _novo("grade")
	var fechada: Array = [".#.", ".#.", ".#."]
	return _todos([_ver(g.caminho(fechada, Vector2i(0, 0), Vector2i(2, 0)) == null, "fechada devia ser null"), _ver(g.caminho(ABERTA, Vector2i(0, 0), Vector2i(98, 0)) == null, "fora da grade devia ser null"), _ver(g.caminho(MURO, Vector2i(2, 0), Vector2i(0, 0)) == null, "partida na parede devia ser null")])

func t_patrulha_vai_e_volta_entre_dois_waypoints():
	var e = _inimigo(Vector2i(0, 0), 4, 1, 2, [Vector2i(2, 0), Vector2i(0, 0)])
	var longe: Vector2i = Vector2i(9, 4)
	var rota: Array = []
	var estados: Array = []
	for i in range(6):
		estados.append(e.tick(ABERTA, longe))
		rota.append(str(e.pos.x))
	return _todos([_eq(",".join(PackedStringArray(rota)), "1,2,1,0,1,2", "rota"), _ver(estados.count("patrulha") == 6, "todos os ticks deviam ser patrulha")])

func t_persegue_quando_o_alvo_esta_na_visao():
	var e = _inimigo(Vector2i(0, 0), 4, 1, 2, [Vector2i(0, 0)])
	var a = e.tick(ABERTA, Vector2i(3, 0))
	var x1: int = e.pos.x
	var b = e.tick(ABERTA, Vector2i(3, 0))
	return _todos([_eq(a, "perseguir"), _eq(x1, 1), _eq(b, "perseguir"), _eq(e.pos.x, 2)])

func t_ataca_quando_esta_ao_alcance_e_nao_anda():
	var e = _inimigo(Vector2i(2, 0), 4, 1, 2, [])
	var s = e.tick(ABERTA, Vector2i(3, 0))
	return _todos([_eq(s, "atacar"), _eq(e.pos, Vector2i(2, 0))])

func t_o_muro_esconde_o_alvo_quando_o_rodeio_passa_do_dobro_da_visao():
	var e = _inimigo(Vector2i(0, 0), 4, 1, 2, [Vector2i(0, 0)])
	return _eq(e.tick(MURO, Vector2i(3, 0)), "patrulha", "alvo do outro lado do muro: 3 casas em linha reta mas 12 passos de rodeio")

func t_paciencia_segue_ate_o_ultimo_ponto_visto_e_depois_volta_a_patrulhar():
	var e = _inimigo(Vector2i(0, 0), 3, 1, 2, [Vector2i(0, 0)])
	var a = e.tick(ABERTA, Vector2i(2, 0))
	var x1: int = e.pos.x
	var escondido: Vector2i = Vector2i(9, 4)
	var b = e.tick(ABERTA, escondido)
	var x2: int = e.pos.x
	var c = e.tick(ABERTA, escondido)
	return _todos([_eq(a, "perseguir"), _eq(x1, 1), _eq(b, "perseguir", "1o tick sem ver: continua ate onde viu"), _eq(x2, 2), _eq(c, "patrulha", "chegou onde o viu: esquece")])

func t_nunca_entra_em_parede_em_60_ticks():
	var e = _inimigo(Vector2i(0, 0), 6, 1, 2, [Vector2i(4, 0), Vector2i(0, 3)])
	var ruim: String = ""
	for t in range(1, 61):
		e.tick(MURO, Vector2i((t * 3) % 10, t % 5))
		if not _livre_em(MURO, e.pos):
			ruim = "em parede no tick " + str(t) + ": " + str(e.pos)
	return _eq(ruim, "")
