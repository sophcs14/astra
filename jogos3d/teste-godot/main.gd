extends Node3D
# Teste da integração Blender -> Godot: carrega o modelo exportado, toca a animação e confere a altura do pulo.

func _ready() -> void:
	var cena: PackedScene = load("res://modelos/personagem.glb")
	if cena == null:
		print("ASTRA_ERRO o modelo nao carregou")
		get_tree().quit(1)
		return
	var m := cena.instantiate()
	add_child(m)
	var ap: AnimationPlayer = m.find_child("AnimationPlayer", true, false)
	var anims := ap.get_animation_list() if ap else PackedStringArray()
	var malhas := m.find_children("*", "MeshInstance3D", true, false).size()
	print("ASTRA_INFO animacoes=%s malhas=%d" % [anims, malhas])
	if ap == null or not anims.has("Pulo"):
		print("ASTRA_ERRO sem a animacao Pulo")
		get_tree().quit(1)
		return
	ap.play("Pulo")
	var p: Node3D = m.find_child("Personagem", true, false)
	await get_tree().create_timer(0.46).timeout
	var y := p.position.y
	print("ASTRA_%s pulo altura=%.2f" % ["OK" if y > 0.4 else "ERRO", y])
	get_tree().quit(0 if y > 0.4 else 1)