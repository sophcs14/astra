extends RefCounted

func _livre(grade: Array, p: Vector2i) -> bool:
	if p.y < 0 or p.y >= grade.size():
		return false
	var linha: String = str(grade[p.y])
	if p.x < 0 or p.x >= linha.length():
		return false
	return linha[p.x] != "#"

func caminho(grade: Array, a: Vector2i, b: Vector2i):
	if not _livre(grade, a) or not _livre(grade, b):
		return null
	if a == b:
		return []
	var pai: Dictionary = {}
	pai[a] = a
	var fila: Array = [a]
	var i: int = 0
	var dirs: Array = [Vector2i(1, 0), Vector2i(-1, 0), Vector2i(0, 1), Vector2i(0, -1)]
	while i < fila.size():
		var atual: Vector2i = fila[i]
		i += 1
		for d in dirs:
			var q: Vector2i = atual + d
			if _livre(grade, q) and not pai.has(q):
				pai[q] = atual
				if q == b:
					var rota: Array = []
					var c: Vector2i = q
					while c != a:
						rota.push_front(c)
						c = pai[c]
					return rota
				fila.append(q)
	return null
