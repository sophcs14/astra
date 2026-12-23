extends RefCounted

func gerar(largura: int, altura: int, semente: int) -> Array:
	if largura < 5 or altura < 5:
		return []
	var rng: RandomNumberGenerator = RandomNumberGenerator.new()
	rng.seed = semente
	var g: Array = []
	for yy in range(altura):
		var linha: Array = []
		for xx in range(largura):
			linha.append("#")
		g.append(linha)
	var dx: Array = [1, -1, 0, 0]
	var dy: Array = [0, 0, 1, -1]
	var x: int = 1
	var y: int = 1
	g[y][x] = "."
	var abertas: int = 1
	var meta: int = int((largura - 2) * (altura - 2) * 0.4)
	var passos: int = 0
	while abertas < meta and passos < 200000:
		passos += 1
		var d: int = rng.randi_range(0, 3)
		var nx: int = x + dx[d]
		var ny: int = y + dy[d]
		if nx < 1 or ny < 1 or nx > largura - 2 or ny > altura - 2:
			continue
		x = nx
		y = ny
		if g[y][x] == "#":
			g[y][x] = "."
			abertas += 1
	var linhas: Array = []
	for linha in g:
		var s: String = ""
		for c in linha:
			s += c
		linhas.append(s)
	return linhas
