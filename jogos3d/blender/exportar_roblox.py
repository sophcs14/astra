# Converte os modelos .glb de um projeto em .fbx para importar no Roblox Studio (Importador 3D).
# Uso: blender --background --factory-startup --python exportar_roblox.py -- <pasta modelos> <pasta saida>
# Nao usa a rede; so le os .glb e grava .fbx na pasta de saida.
import bpy, sys, os

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
if len(args) < 2:
    raise SystemExit("uso: -- <pasta modelos> <pasta saida>")
origem, saida = args[0], args[1]
os.makedirs(saida, exist_ok=True)
feitos = 0
for nome in sorted(os.listdir(origem)):
    if not nome.lower().endswith(".glb"):
        continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(origem, nome))
    # Roblox usa metros como "studs" de 0,28 m; o Importador 3D ajusta a escala, entao exportamos em metros.
    destino = os.path.join(saida, os.path.splitext(nome)[0] + ".fbx")
    bpy.ops.export_scene.fbx(filepath=destino, use_selection=False, apply_unit_scale=True,
                             bake_anim=True, add_leaf_bones=False, path_mode="COPY", embed_textures=True)
    print("ASTRA_OK exportado " + os.path.basename(destino))
    feitos += 1
print("ASTRA_FIM exportados=%d" % feitos)
if feitos == 0:
    raise SystemExit(1)
