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

# BUG: aceita qualquer passo, nao confere seq nem expulsao
func mover(id, seq: int, dx: float, dy: float) -> bool:
	if not jogadores.has(id):
		return false
	var j = jogadores[id]
	j["x"] += dx
	j["y"] += dy
	return true

# TODO: coletar(id, seq, moeda_id), eventos(id), snapshot(id)
