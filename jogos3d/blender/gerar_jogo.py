# Gera os modelos do jogo mínimo e exporta cada um em glTF (.glb) para o Godot.
# Uso: blender --background --factory-startup --python gerar_jogo.py -- <pasta de saída>
# Não usa a rede; só grava os .glb na pasta de saída.
import bpy, sys, os, math

pasta = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "."
os.makedirs(pasta, exist_ok=True)

def limpar():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def material(nome, cor, metal=0.0, rug=0.6):
    m = bpy.data.materials.new(nome)
    b = m.node_tree.nodes.get("Principled BSDF") if m.node_tree else None
    if b is None:
        m.use_nodes = True
        b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*cor, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rug
    return m

def peca(op, nome, loc, escala, mat, pai=None, rot=(0, 0, 0), **kw):
    op(location=loc, rotation=rot, **kw)
    o = bpy.context.active_object
    o.name, o.scale = nome, escala
    o.data.materials.append(mat)
    if pai:
        o.parent = pai
    return o

def exportar(nome):
    caminho = os.path.join(pasta, nome + ".glb")
    bpy.ops.export_scene.gltf(filepath=caminho, export_format="GLB", export_apply=True, export_animations=False)
    faces = sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == "MESH")
    print(f"ASTRA_OK {nome}.glb faces={faces}")

# Personagem: pés na origem, olhando para +Y no Blender (vira -Z no Godot, a frente padrão).
limpar()
raiz = bpy.data.objects.new("Personagem", None)
bpy.context.scene.collection.objects.link(raiz)
roupa, pele, calca = material("Roupa", (0.24, 0.44, 0.71)), material("Pele", (0.95, 0.78, 0.63)), material("Calca", (0.2, 0.25, 0.36))
peca(bpy.ops.mesh.primitive_cube_add, "Tronco", (0, 0, 1.1), (0.4, 0.25, 0.9), roupa, raiz, size=1)
peca(bpy.ops.mesh.primitive_uv_sphere_add, "Cabeca", (0, 0, 1.8), (0.28, 0.28, 0.28), pele, raiz, segments=16, ring_count=8)
peca(bpy.ops.mesh.primitive_uv_sphere_add, "Nariz", (0, 0.27, 1.8), (0.06, 0.06, 0.06), pele, raiz, segments=8, ring_count=4)
for lado, x in (("E", -0.13), ("D", 0.13)):
    peca(bpy.ops.mesh.primitive_cylinder_add, "Perna" + lado, (x, 0, 0.36), (0.1, 0.1, 0.72), calca, raiz, vertices=10, depth=1)
    peca(bpy.ops.mesh.primitive_cylinder_add, "Braco" + lado, (x * 2.1, 0, 1.15), (0.07, 0.07, 0.7), pele, raiz, vertices=10, depth=1)
exportar("personagem")

# Moeda: disco dourado em pé, 0,8 m de diâmetro.
limpar()
peca(bpy.ops.mesh.primitive_cylinder_add, "Moeda", (0, 0, 0), (0.4, 0.4, 0.08), material("Ouro", (1.0, 0.8, 0.15), 0.2, 0.35), None, (math.pi / 2, 0, 0), vertices=24, depth=1)
exportar("moeda")

# Plataforma: 3 x 3 m, 0,5 m de altura, topo em z=0 (a origem fica no topo para facilitar a montagem).
limpar()
peca(bpy.ops.mesh.primitive_cube_add, "Plataforma", (0, 0, -0.25), (3, 3, 0.5), material("Pedra", (0.62, 0.58, 0.52)), size=1)
peca(bpy.ops.mesh.primitive_cube_add, "Grama", (0, 0, 0.02), (3.02, 3.02, 0.06), material("GramaTopo", (0.36, 0.62, 0.3)), size=1)
exportar("plataforma")

# Árvore: tronco de 0,5 m de diâmetro e copa em cone.
limpar()
peca(bpy.ops.mesh.primitive_cylinder_add, "Tronco", (0, 0, 0.75), (0.25, 0.25, 1.5), material("Madeira", (0.45, 0.3, 0.18)), vertices=10, depth=1)
peca(bpy.ops.mesh.primitive_cone_add, "Copa", (0, 0, 2.4), (1.1, 1.1, 2.0), material("Folhas", (0.2, 0.5, 0.25)), vertices=10, depth=1)
exportar("arvore")
