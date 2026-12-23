extends RefCounted

const Progressao = preload("res://src/progressao.gd")

const PASSO_MAX: float = 0.5
const LIMITE_VIOLACOES: int = 5

var moedas: Dictionary = {}
var coletadas: Dictionary = {}
var jogadores: Dictionary = {}

func iniciar(lista: Array) -> void:
	for c in lista:
		moedas[c["id"]] = Vector2(c["x"], c["y"])

func entrar(id) -> void:
	if not jogadores.has(id):
		jogadores[id] = {"x": 0.0, "y": 0.0, "pontos": 0, "prog": Progressao.new(), "ultimo": 0, "violacoes": 0, "expulso": false, "fila": []}

func expulso(id) -> bool:
	return jogadores.has(id) and jogadores[id]["expulso"]

# valida o seq comum a todos os comandos; devolve o jogador ou null (ignorado)
func _aceitar(id, seq: int):
	if not jogadores.has(id):
		return null
	var j = jogadores[id]
	if j["expulso"] or seq <= j["ultimo"]:
		return null
	j["ultimo"] = seq
	return j

func _violacao(j) -> void:
	j["violacoes"] += 1
	if j["violacoes"] >= LIMITE_VIOLACOES:
		j["expulso"] = true

func mover(id, seq: int, dx: float, dy: float) -> bool:
	var j = _aceitar(id, seq)
	if j == null:
		return false
	if sqrt(dx * dx + dy * dy) > PASSO_MAX + 0.000000001:
		_violacao(j)
		return false
	j["x"] += dx
	j["y"] += dy
	return true

func coletar(id, seq: int, moeda_id) -> String:
	var j = _aceitar(id, seq)
	if j == null:
		return "ignorado"
	if not moedas.has(moeda_id):
		if coletadas.has(moeda_id):
			return "ja_coletada"
		return "inexistente"
	var m: Vector2 = moedas[moeda_id]
	if Vector2(j["x"], j["y"]).distance_to(m) > 1.0:
		return "longe"
	moedas.erase(moeda_id)
	coletadas[moeda_id] = true
	j["pontos"] += 1
	for n in j["prog"].ganhar(10):
		j["fila"].append("nivel:" + str(n))
	return "ok"

func eventos(id) -> Array:
	if not jogadores.has(id):
		return []
	var f: Array = jogadores[id]["fila"]
	jogadores[id]["fila"] = []
	return f

func snapshot(id):
	if not jogadores.has(id):
		return null
	var j = jogadores[id]
	return {"x": j["x"], "y": j["y"], "pontos": j["pontos"], "nivel": j["prog"].nivel(), "ultimo_seq": j["ultimo"]}
