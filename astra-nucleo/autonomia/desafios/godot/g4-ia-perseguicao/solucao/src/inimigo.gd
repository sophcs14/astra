extends RefCounted

const Grade = preload("res://src/grade.gd")

var pos: Vector2i = Vector2i.ZERO
var estado: String = "patrulha"
var visao: int = 4
var alcance: int = 1
var paciencia: int = 2
var patrulha: Array = []
var idx: int = 0
var ultimo_visto = null
var espera: int = 0
var _grade = Grade.new()

func iniciar(p: Vector2i, v: int, al: int, pac: int, rota: Array) -> void:
	pos = p
	visao = v
	alcance = al
	paciencia = pac
	patrulha = rota

func _passo(grade: Array, destino: Vector2i) -> void:
	var c = _grade.caminho(grade, pos, destino)
	if c != null and c.size() > 0:
		pos = c[0]

func tick(grade: Array, alvo: Vector2i) -> String:
	var d: int = absi(alvo.x - pos.x) + absi(alvo.y - pos.y)
	var c = null
	if d <= visao:
		c = _grade.caminho(grade, pos, alvo)
		if c != null and c.size() > visao * 2:
			c = null
	if d <= alcance:
		estado = "atacar"
		ultimo_visto = alvo
		espera = paciencia
	elif c != null:
		estado = "perseguir"
		ultimo_visto = alvo
		espera = paciencia
		if c.size() > 0:
			pos = c[0]
	elif ultimo_visto != null and espera > 0 and ultimo_visto != pos:
		estado = "perseguir"
		espera -= 1
		_passo(grade, ultimo_visto)
		if pos == ultimo_visto:
			ultimo_visto = null
	else:
		ultimo_visto = null
		estado = "patrulha"
		if patrulha.size() > 0:
			var wp: Vector2i = patrulha[idx]
			if pos == wp:
				idx = (idx + 1) % patrulha.size()
				wp = patrulha[idx]
			_passo(grade, wp)
	return estado
