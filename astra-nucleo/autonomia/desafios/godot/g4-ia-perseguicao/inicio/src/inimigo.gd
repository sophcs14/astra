extends RefCounted

var pos: Vector2i = Vector2i.ZERO
var estado: String = "patrulha"
var visao: int = 4
var alcance: int = 1
var paciencia: int = 2
var patrulha: Array = []

func iniciar(p: Vector2i, v: int, al: int, pac: int, rota: Array) -> void:
	pos = p
	visao = v
	alcance = al
	paciencia = pac
	patrulha = rota

# TODO: tick(grade, alvo) -> String com o estado
func tick(grade: Array, alvo: Vector2i) -> String:
	return estado
