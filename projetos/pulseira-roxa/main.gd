extends Node3D
# Jogo mínimo: pegar todas as moedas pulando entre plataformas.
# Teclado: WASD ou setas movem, Espaço pula, R recomeça, Esc sai. Controle: analógico esquerdo, botão A pula.
# Com "-- --teste" na linha de comando, roda um teste automático sem jogador e sai com 0 (passou) ou 1 (falhou).

const VEL := 6.0
const PULO := 7.5
const GRAV := 20.0
const INICIO := Vector3(0, 0.2, 6)

var jogador: CharacterBody3D
var visual: Node3D
var camera: Camera3D
var hud: Label
var moedas_lista: Array[Area3D] = []
var pegas := 0
var tempo := 0.0
var venceu := false
var teste := OS.get_cmdline_user_args().has("--teste")
var falhas_teste := 0

func _ready() -> void:
	_acoes()
	_ambiente()
	_mundo()
	_jogador()
	_hud()
	if teste:
		_rodar_teste()
	if OS.get_cmdline_user_args().has("--foto"):
		Input.action_press("frente")
		await _esperar(0.9)
		Input.action_release("frente")
		var q0 := Engine.get_frames_drawn()
		await _esperar(3.0)
		var qps := (Engine.get_frames_drawn() - q0) / 3.0
		await RenderingServer.frame_post_draw
		get_viewport().get_texture().get_image().save_png("res://foto.png")
		print("ASTRA_OK foto, %.0f quadros/s em %s" % [qps, RenderingServer.get_video_adapter_name()])
		get_tree().quit()

# ---------- entradas (definidas aqui para o projeto não depender de configuração manual) ----------
func _acoes() -> void:
	var mapa := {
		"esquerda": [KEY_A, KEY_LEFT, [JOY_AXIS_LEFT_X, -1.0]],
		"direita": [KEY_D, KEY_RIGHT, [JOY_AXIS_LEFT_X, 1.0]],
		"frente": [KEY_W, KEY_UP, [JOY_AXIS_LEFT_Y, -1.0]],
		"tras": [KEY_S, KEY_DOWN, [JOY_AXIS_LEFT_Y, 1.0]],
		"pular": [KEY_SPACE, JOY_BUTTON_A],
		"recomecar": [KEY_R, JOY_BUTTON_START],
		"sair": [KEY_ESCAPE],
	}
	for nome in mapa:
		if InputMap.has_action(nome):
			continue
		InputMap.add_action(nome, 0.25)
		for e in mapa[nome]:
			var ev: InputEvent
			if e is Array:
				ev = InputEventJoypadMotion.new()
				ev.axis = e[0]
				ev.axis_value = e[1]
			elif nome == "pular" and e == JOY_BUTTON_A or nome == "recomecar" and e == JOY_BUTTON_START:
				ev = InputEventJoypadButton.new()
				ev.button_index = e
			else:
				ev = InputEventKey.new()
				ev.physical_keycode = e
			InputMap.action_add_event(nome, ev)

# ---------- cenário ----------
func _ambiente() -> void:
	var sol := DirectionalLight3D.new()
	sol.rotation_degrees = Vector3(-55, 35, 0)
	sol.shadow_enabled = true
	add_child(sol)
	var ceu := ProceduralSkyMaterial.new()
	ceu.sky_top_color = Color(0.35, 0.6, 0.9)
	ceu.sky_horizon_color = Color(0.75, 0.85, 0.95)
	ceu.ground_horizon_color = Color(0.75, 0.85, 0.95)
	ceu.ground_bottom_color = Color(0.55, 0.7, 0.85)
	var env := Environment.new()
	env.background_mode = Environment.BG_SKY
	env.sky = Sky.new()
	env.sky.sky_material = ceu
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	var we := WorldEnvironment.new()
	we.environment = env
	add_child(we)

func _modelo(nome: String) -> Node3D:
	return (load("res://modelos/%s.glb" % nome) as PackedScene).instantiate()

func _corpo_fixo(pos: Vector3, forma: Shape3D, centro: Vector3, visual_nome := "") -> StaticBody3D:
	var c := StaticBody3D.new()
	c.position = pos
	var cs := CollisionShape3D.new()
	cs.shape = forma
	cs.position = centro
	c.add_child(cs)
	if visual_nome != "":
		c.add_child(_modelo(visual_nome))
	add_child(c)
	return c

func _mundo() -> void:
	# chão 40 x 40
	var chao_forma := BoxShape3D.new()
	chao_forma.size = Vector3(40, 1, 40)
	var chao := _corpo_fixo(Vector3.ZERO, chao_forma, Vector3(0, -0.5, 0))
	chao.name = "Chao"
	var malha := MeshInstance3D.new()
	var plano := PlaneMesh.new()
	plano.size = Vector2(40, 40)
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(0.4, 0.66, 0.32)
	plano.material = mat
	malha.mesh = plano
	chao.add_child(malha)
	# plataformas em escada (topo na origem do modelo)
	var forma_plat := BoxShape3D.new()
	forma_plat.size = Vector3(3, 0.5, 3)
	var topos := [Vector3(4, 1.2, 0), Vector3(8, 2.4, -3), Vector3(4.5, 3.6, -6.5), Vector3(0.5, 4.8, -8), Vector3(-4, 3.0, -6)]
	for i in topos.size():
		_corpo_fixo(topos[i], forma_plat, Vector3(0, -0.25, 0), "plataforma").name = "Plataforma%d" % i
		_moeda(topos[i] + Vector3(0, 1.0, 0))
	for p in [Vector3(-3, 0, 3), Vector3(-8, 0, 2), Vector3(10, 0, 6)]:
		_moeda(p + Vector3(0, 1.0, 0))
	# árvores (obstáculos)
	var forma_tronco := CylinderShape3D.new()
	forma_tronco.radius = 0.3
	forma_tronco.height = 3.0
	for i in 6:
		var a := i * TAU / 6.0
		_corpo_fixo(Vector3(cos(a) * 14, 0, sin(a) * 14), forma_tronco, Vector3(0, 1.5, 0), "arvore").name = "Arvore%d" % i
	_corpo_fixo(Vector3(12, 0, 8), forma_tronco, Vector3(0, 1.5, 0), "arvore").name = "ArvoreTeste"

func _moeda(pos: Vector3) -> void:
	var m := Area3D.new()
	m.position = pos
	var cs := CollisionShape3D.new()
	var esf := SphereShape3D.new()
	esf.radius = 0.6
	cs.shape = esf
	m.add_child(cs)
	m.add_child(_modelo("moeda"))
	m.body_entered.connect(func(b: Node3D) -> void: _pegar(m, b))
	m.name = "Moeda%d" % moedas_lista.size()
	moedas_lista.append(m)
	add_child(m)

func _pegar(m: Area3D, corpo: Node3D) -> void:
	if corpo != jogador or not m.visible:
		return
	m.visible = false
	m.set_deferred("monitoring", false)
	pegas += 1
	if pegas == moedas_lista.size():
		venceu = true

# ---------- jogador e câmera ----------
func _jogador() -> void:
	jogador = CharacterBody3D.new()
	jogador.name = "Jogador"
	var cs := CollisionShape3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = 0.35
	cap.height = 2.0
	cs.shape = cap
	cs.position = Vector3(0, 1.0, 0)
	jogador.add_child(cs)
	visual = _modelo("personagem")
	jogador.add_child(visual)
	jogador.position = INICIO
	add_child(jogador)
	camera = Camera3D.new()
	camera.fov = 65
	add_child(camera)
	_camera(1.0)

func _camera(peso: float) -> void:
	var alvo := jogador.position + Vector3(0, 5.5, 8.5)
	camera.position = camera.position.lerp(alvo, peso)
	camera.look_at(jogador.position + Vector3(0, 1.2, 0))

func _hud() -> void:
	hud = Label.new()
	hud.position = Vector2(16, 12)
	hud.add_theme_font_size_override("font_size", 26)
	hud.add_theme_color_override("font_outline_color", Color.BLACK)
	hud.add_theme_constant_override("outline_size", 6)
	var camada := CanvasLayer.new()
	camada.add_child(hud)
	add_child(camada)

func recomecar() -> void:
	jogador.position = INICIO
	jogador.velocity = Vector3.ZERO
	pegas = 0
	venceu = false
	tempo = 0.0
	for m in moedas_lista:
		m.visible = true
	# religa as moedas só depois que a física já viu o jogador no início, para não pegar de novo a moeda onde ele estava
	await get_tree().physics_frame
	await get_tree().physics_frame
	for m in moedas_lista:
		m.monitoring = true

func _physics_process(dt: float) -> void:
	if Input.is_action_just_pressed("sair") and not teste:
		get_tree().quit()
	if Input.is_action_just_pressed("recomecar"):
		recomecar()
	var dir := Input.get_vector("esquerda", "direita", "frente", "tras")
	var v := Vector3(dir.x, 0, dir.y) * VEL
	jogador.velocity.x = v.x
	jogador.velocity.z = v.z
	if jogador.is_on_floor():
		if Input.is_action_just_pressed("pular") or (Input.is_action_pressed("pular") and teste):
			jogador.velocity.y = PULO
	else:
		jogador.velocity.y -= GRAV * dt
	jogador.move_and_slide()
	if v.length() > 0.1:
		visual.rotation.y = lerp_angle(visual.rotation.y, atan2(v.x, v.z), 0.25)
	if jogador.position.y < -10:
		jogador.position = INICIO
		jogador.velocity = Vector3.ZERO
	for m in moedas_lista:
		m.rotate_y(dt * 2.5)
	if not venceu:
		tempo += dt
	_camera(0.12)
	hud.text = ("Você pegou todas as moedas em %.1f s!  R recomeça" % tempo) if venceu else ("Moedas: %d / %d   Tempo: %.1f s" % [pegas, moedas_lista.size(), tempo])

# ---------- teste automático ----------
func _esperar(seg: float) -> void:
	await get_tree().create_timer(seg, true, true).timeout

func _segurar(acao: String, seg: float) -> void:
	Input.action_press(acao)
	await _esperar(seg)
	Input.action_release(acao)

func _rodar_teste() -> void:
	var conferir := func(nome: String, ok: bool, info: String) -> void:
		print("ASTRA_%s %s (%s)" % ["OK" if ok else "ERRO", nome, info])
		if not ok:
			falhas_teste += 1
	await _esperar(0.8)
	conferir.call("cai e fica no chao", jogador.is_on_floor() and absf(jogador.position.y) < 0.05, "y=%.2f" % jogador.position.y)
	var x0 := jogador.position.x
	await _segurar("esquerda", 1.0)
	conferir.call("anda para a esquerda", jogador.position.x < x0 - 4.0, "dx=%.2f" % (jogador.position.x - x0))
	var alto := 0.0
	Input.action_press("pular")
	await _esperar(0.05)
	Input.action_release("pular")
	for i in 30:
		await get_tree().physics_frame
		alto = maxf(alto, jogador.position.y)
	await _esperar(1.0)
	conferir.call("pula e volta ao chao", alto > 1.0 and jogador.is_on_floor(), "altura max=%.2f" % alto)
	# a árvore de teste está em x=12, z=8, numa área livre; andar para a direita a partir de x=9 deve parar nela
	jogador.position = Vector3(9, 0.05, 8)
	await _esperar(0.3)
	await _segurar("direita", 1.2)
	conferir.call("arvore bloqueia a passagem", jogador.position.x < 11.75 and jogador.position.x > 10.5, "x=%.2f" % jogador.position.x)
	# cair em cima de uma plataforma
	jogador.position = Vector3(4, 4, 0.5)
	jogador.velocity = Vector3.ZERO
	await _esperar(1.2)
	conferir.call("para em cima da plataforma", jogador.is_on_floor() and absf(jogador.position.y - 1.2) < 0.1, "y=%.2f" % jogador.position.y)
	conferir.call("pega a moeda da plataforma", pegas >= 1, "moedas=%d" % pegas)
	# o caminho é possível: de cada plataforma, pular até a seguinte usando só o controle
	var topos: Array = []
	for i in 5:
		topos.append((get_node("Plataforma%d" % i) as Node3D).position)
	for i in 4:
		jogador.position = topos[i] + Vector3(0, 0.05, 0)
		jogador.velocity = Vector3.ZERO
		await _esperar(0.3)
		var d: Vector3 = topos[i + 1] - topos[i]
		d.y = 0
		d = d.normalized()
		Input.action_press("direita" if d.x > 0 else "esquerda", absf(d.x))
		Input.action_press("tras" if d.z > 0 else "frente", absf(d.z))
		Input.action_press("pular")
		for q in 120:
			await get_tree().physics_frame
			var falta: Vector3 = topos[i + 1] - jogador.position
			falta.y = 0
			if falta.length() < 0.6 or (q > 10 and jogador.is_on_floor()):
				break
		for a in ["direita", "esquerda", "frente", "tras", "pular"]:
			Input.action_release(a)
		await _esperar(0.6)
		conferir.call("pulo da plataforma %d para a %d" % [i, i + 1], jogador.is_on_floor() and absf(jogador.position.y - topos[i + 1].y) < 0.1, "y=%.2f esperado %.2f" % [jogador.position.y, topos[i + 1].y])
	# pegar todas: leva o jogador a cada moeda
	for m in moedas_lista:
		if m.visible:
			jogador.position = m.position - Vector3(0, 1.0, 0)
			jogador.velocity = Vector3.ZERO
			await _esperar(0.15)
	await _esperar(0.2)
	conferir.call("todas as moedas e vitoria", venceu and pegas == moedas_lista.size(), "%d de %d" % [pegas, moedas_lista.size()])
	await recomecar()
	await _esperar(0.3)
	conferir.call("recomecar zera tudo", pegas == 0 and not venceu and moedas_lista.all(func(m): return m.visible), "moedas=%d" % pegas)
	jogador.position = Vector3(30, 0.2, 30)
	await _esperar(2.5)
	conferir.call("cair do mapa volta ao inicio", jogador.position.distance_to(INICIO) < 1.5, "pos=%s" % jogador.position)
	print("ASTRA_FIM falhas=%d" % falhas_teste)
	get_tree().quit(1 if falhas_teste else 0)
