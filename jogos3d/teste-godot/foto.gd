extends Node3D
# Abre a cena com câmera e luz, espera o pulo chegar ao alto e salva uma foto em foto.png.

func _ready() -> void:
	var m: Node3D = (load("res://modelos/personagem.glb") as PackedScene).instantiate()
	add_child(m)
	var cam := Camera3D.new()
	cam.position = Vector3(3.2, 2.0, 3.6)
	add_child(cam)
	cam.look_at(Vector3(0, 1.0, 0))
	var sol := DirectionalLight3D.new()
	sol.rotation_degrees = Vector3(-50, 30, 0)
	sol.shadow_enabled = true
	add_child(sol)
	var amb := WorldEnvironment.new()
	amb.environment = Environment.new()
	amb.environment.background_mode = Environment.BG_COLOR
	amb.environment.background_color = Color(0.62, 0.78, 0.92)
	amb.environment.ambient_light_color = Color(0.7, 0.7, 0.75)
	amb.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	add_child(amb)
	(m.find_child("AnimationPlayer", true, false) as AnimationPlayer).play("Pulo")
	await get_tree().create_timer(0.46).timeout
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png("res://foto.png")
	print("ASTRA_OK foto salva, placa: %s" % RenderingServer.get_video_adapter_name())
	get_tree().quit(0)