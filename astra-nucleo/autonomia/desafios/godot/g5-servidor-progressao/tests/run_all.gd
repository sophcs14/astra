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

func _sala():
	var s = _novo("servidor")
	s.iniciar([{"id": "m1", "x": 0.4, "y": 0.0}, {"id": "m2", "x": 9.0, "y": 9.0}, {"id": "m3", "x": 0.0, "y": 0.5}])
	s.entrar(1)
	return s

func t_xp_para_cada_nivel():
	var p = _novo("progressao")
	return _todos([_eq(p.xp_para_nivel(1), 0), _eq(p.xp_para_nivel(2), 100), _eq(p.xp_para_nivel(3), 300), _eq(p.xp_para_nivel(4), 600)])

func t_ganhar_devolve_a_lista_de_niveis_novos():
	var p = _novo("progressao")
	var n = p.ganhar(350)
	var vazio = p.ganhar(10)
	return _todos([_eq(str(n), "[2, 3]", "niveis ganhos"), _eq(str(vazio), "[]", "sem nivel novo"), _eq(p.nivel(), 3)])

func t_nivel_maximo_20_e_xp_negativo_nao_muda_nada():
	var p = _novo("progressao")
	p.ganhar(5000000)
	var q = _novo("progressao")
	q.ganhar(50)
	var r = q.ganhar(-1)
	return _todos([_eq(p.nivel(), 20), _ver(r == null, "ganhar(-1) devia devolver null"), _eq(q.xp, 50, "xp nao pode mudar")])

func t_serializar_e_ler_ida_e_volta():
	var p = _novo("progressao")
	p.ganhar(777)
	var q = _novo("progressao").ler("v1;777")
	return _todos([_eq(p.serializar(), "v1;777"), _ver(q != null, "ler devolveu null"), _eq(q.xp, 777), _eq(q.nivel(), p.nivel())])

func t_ler_recusa_texto_invalido():
	var base = _novo("progressao")
	var aceitos: Array = []
	for ruim in ["", "v2;10", "v1;abc", "v1;-5", "v1;99999999", "v1", "lixo", "v1;1;2"]:
		if base.ler(ruim) != null:
			aceitos.append(ruim)
	return _eq(str(aceitos), "[]", "textos aceitos por engano")

func t_mover_valido_seq_repetido_e_antigo_ignorados():
	var s = _sala()
	var a = s.mover(1, 1, 0.3, 0.4)
	var b = s.mover(1, 1, 0.1, 0.0)
	s.mover(1, 5, 0.1, 0.0)
	var c = s.mover(1, 3, 0.1, 0.0)
	var snap = s.snapshot(1)
	return _todos([_ver(a, "passo no limite devia valer"), _eq(b, false, "seq repetido"), _eq(c, false, "seq antigo"), _perto(snap["x"], 0.4, 0.000001), _perto(snap["y"], 0.4, 0.000001), _eq(snap["ultimo_seq"], 5)])

func t_jogador_desconhecido_e_ignorado():
	var s = _sala()
	return _todos([_eq(s.mover(7, 1, 0.1, 0.0), false), _eq(s.coletar(7, 1, "m1"), "ignorado")])

func t_trapaca_de_velocidade_nao_move_e_o_seq_avanca():
	var s = _sala()
	var r = s.mover(1, 1, 3.0, 0.0)
	return _todos([_eq(r, false), _eq(s.snapshot(1)["x"], 0.0), _eq(s.snapshot(1)["ultimo_seq"], 1)])

func t_cinco_violacoes_expulsam_o_jogador():
	var s = _sala()
	for i in range(1, 5):
		s.mover(1, i, 5.0, 0.0)
	var antes = s.expulso(1)
	s.mover(1, 5, 5.0, 0.0)
	var depois = s.expulso(1)
	var m = s.mover(1, 6, 0.1, 0.0)
	var c = s.coletar(1, 7, "m1")
	return _todos([_eq(antes, false), _eq(depois, true), _eq(m, false, "expulso nao move"), _eq(c, "ignorado")])

func t_coletar_ok_pontos_e_moeda_some():
	var s = _sala()
	var a = s.coletar(1, 1, "m1")
	var b = s.coletar(1, 2, "m1")
	return _todos([_eq(a, "ok"), _eq(s.snapshot(1)["pontos"], 1), _eq(b, "ja_coletada")])

func t_coletar_longe_e_moeda_inexistente():
	var s = _sala()
	var a = s.coletar(1, 1, "m2")
	var b = s.coletar(1, 2, "zzz")
	var c = s.coletar(1, 2, "m1")
	return _todos([_eq(a, "longe"), _eq(b, "inexistente"), _eq(s.snapshot(1)["pontos"], 0), _eq(s.snapshot(1)["ultimo_seq"], 2, "coleta invalida gasta o seq"), _eq(c, "ignorado", "seq repetido")])

func t_subir_de_nivel_vai_para_a_fila_de_eventos_e_a_fila_esvazia():
	var moedas: Array = []
	for i in range(1, 11):
		moedas.append({"id": "c" + str(i), "x": 0.0, "y": 0.0})
	var s = _novo("servidor")
	s.iniciar(moedas)
	s.entrar(1)
	var ruim: String = ""
	for i in range(1, 11):
		var r = s.coletar(1, i, "c" + str(i))
		if r != "ok":
			ruim = "coleta " + str(i) + ": " + str(r)
	var e = s.eventos(1)
	var e2 = s.eventos(1)
	return _todos([_eq(ruim, ""), _eq(str(e), '["nivel:2"]', "10 moedas = 100 xp = nivel 2"), _eq(e2.size(), 0, "a fila devia ter esvaziado"), _eq(s.snapshot(1)["nivel"], 2)])

func t_dois_jogadores_nao_se_misturam():
	var s = _sala()
	s.entrar(2)
	s.mover(1, 1, 0.2, 0.0)
	s.mover(2, 1, 0.0, 0.4)
	return _todos([_eq(s.snapshot(1)["y"], 0.0), _perto(s.snapshot(2)["y"], 0.4, 0.000001), _eq(s.snapshot(2)["x"], 0.0)])
