# Gera um personagem simples (low-poly) com uma animação de pulo e exporta em glTF (.glb) para o Godot.
# Uso: blender --background --factory-startup --python gerar_modelo.py -- <saida.glb>
# Não usa a rede e só grava o arquivo de saída.
import bpy, sys, math

saida = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "modelo.glb"
bpy.ops.wm.read_factory_settings(use_empty=True)
cena = bpy.context.scene
cena.render.fps = 24
cena.frame_start, cena.frame_end = 1, 24

def material(nome, cor):
    m = bpy.data.materials.new(nome)
    m.use_nodes = True
    m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*cor, 1)
    return m

# Corpo: raiz vazia para animar o conjunto
raiz = bpy.data.objects.new("Personagem", None)
cena.collection.objects.link(raiz)

def peca(op, nome, loc, escala, mat, **kw):
    op(location=loc, **kw)
    o = bpy.context.active_object
    o.name = nome
    o.scale = escala
    o.data.materials.append(mat)
    o.parent = raiz
    return o

azul, pele, escuro = material("Roupa", (0.24, 0.44, 0.71)), material("Pele", (0.95, 0.78, 0.63)), material("Escuro", (0.2, 0.25, 0.36))
peca(bpy.ops.mesh.primitive_cube_add, "Tronco", (0, 0, 1.1), (0.4, 0.25, 0.9), azul, size=1)
peca(bpy.ops.mesh.primitive_uv_sphere_add, "Cabeca", (0, 0, 1.8), (0.28, 0.28, 0.28), pele, segments=16, ring_count=8)
for lado, x in (("E", -0.13), ("D", 0.13)):
    peca(bpy.ops.mesh.primitive_cylinder_add, "Perna" + lado, (x, 0, 0.36), (0.1, 0.1, 0.72), escuro, vertices=10, depth=1)
    peca(bpy.ops.mesh.primitive_cylinder_add, "Braco" + lado, (x * 2.1, 0, 1.15), (0.07, 0.07, 0.7), pele, vertices=10, depth=1)

# Animação "Pulo": sobe e desce em 24 quadros
for q, z in ((1, 0), (6, -0.08), (12, 0.6), (18, 0), (24, 0)):
    raiz.location = (0, 0, z)
    raiz.keyframe_insert("location", frame=q)
raiz.animation_data.action.name = "Pulo"

# Chão separado, para o Godot ter onde pisar
bpy.ops.mesh.primitive_plane_add(size=10, location=(0, 0, 0))
chao = bpy.context.active_object
chao.name = "Chao"
chao.data.materials.append(material("Grama", (0.36, 0.6, 0.3)))

bpy.ops.export_scene.gltf(filepath=saida, export_format="GLB", export_animations=True, export_apply=True)
tris = sum(len(o.data.polygons) for o in cena.objects if o.type == "MESH")
print(f"ASTRA_OK exportado {saida} objetos={len(cena.objects)} faces={tris}")
