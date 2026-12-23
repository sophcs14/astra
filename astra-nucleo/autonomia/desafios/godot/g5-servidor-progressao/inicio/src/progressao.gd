extends RefCounted

const NIVEL_MAX: int = 20

var xp: int = 0

func xp_para_nivel(n: int) -> int:
	return 100 * n

func nivel() -> int:
	var n: int = 1
	while n < NIVEL_MAX and xp >= xp_para_nivel(n + 1):
		n += 1
	return n

func ganhar(ganho: int):
	xp += ganho
