extends RefCounted

const NIVEL_MAX: int = 20

var xp: int = 0

func xp_para_nivel(n: int) -> int:
	return 50 * n * (n - 1)

func nivel() -> int:
	var n: int = 1
	while n < NIVEL_MAX and xp >= xp_para_nivel(n + 1):
		n += 1
	return n

func ganhar(ganho: int):
	if ganho < 0:
		return null
	var antes: int = nivel()
	xp += ganho
	var novos: Array = []
	for n in range(antes + 1, nivel() + 1):
		novos.append(n)
	return novos

func serializar() -> String:
	return "v1;" + str(xp)

func ler(texto: String):
	var partes: PackedStringArray = texto.split(";")
	if partes.size() != 2 or partes[0] != "v1":
		return null
	if not partes[1].is_valid_int():
		return null
	var n: int = int(partes[1])
	if n < 0 or n > 10000000:
		return null
	var p = get_script().new()
	p.xp = n
	return p
