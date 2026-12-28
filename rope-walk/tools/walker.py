"""Microsoft Rocketbox avatar (MIT) -> walker.glb. python walker.py AVATAR_DIR OUT_DIR"""
import sys, glob, bpy, numpy as np
from PIL import Image
A, O = sys.argv[1:3]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=glob.glob(A + '/Export/*[0-9].fbx')[0], use_anim=False)
for o in list(bpy.data.objects):
    if o.type == 'EMPTY': bpy.data.objects.remove(o)
bpy.ops.object.select_all(action='SELECT')
for m in list(bpy.data.materials): m.node_tree.nodes.clear() if m.use_nodes else None
bpy.ops.export_scene.gltf(filepath=O + '/walker.glb', export_format='GLB', export_animations=False, export_materials='PLACEHOLDER', export_yup=True)
t = lambda n: Image.open(glob.glob(f'{A}/Textures/*_{n}.tga')[0]).convert('RGB')
for p, s in (('body', 2048), ('head', 1024)):
    t(p + '_color').resize((s, s), Image.LANCZOS).save(f'{O}/walker_{p}.png'); t(p + '_normal').resize((1024, 1024), Image.LANCZOS).save(f'{O}/walker_{p}_n.png')
    sp = np.asarray(t(p + '_specular').resize((1024, 1024), Image.LANCZOS)).astype(float).mean(-1) / 255; r = np.clip(.82 - sp * .55, .3, .95)
    Image.fromarray((np.stack([np.ones_like(r), r, np.zeros_like(r)], -1) * 255).astype('uint8')).save(f'{O}/walker_{p}_r.png'); print(p, sp.mean(), sp.max())
