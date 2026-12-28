"""Builds the scene in Blender, bakes the light with Cycles, writes scene.glb and the light maps.
python bake.py OUT_DIR SKY.npy [--quick]"""
import sys, os, json, math, time
import numpy as np, bpy
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scene import build, rope_z, ROPE_Y1
from sky import SUN
OUT, SKY = sys.argv[1:3]; QUICK = '--quick' in sys.argv
SIZE = dict(far=1024, near=1024) if QUICK else dict(far=4096, near=2048); SPP = 16 if QUICK else 64
ONLY = next((a[7:] for a in sys.argv if a.startswith('--only=')), None)      # bake one atlas, so that several can run at once
SUN_E, SUN_C = 5.2, (1.0, .70, .42)
# average colours: only used for the light that bounces
ALB = dict(brick_red=(.36, .15, .10), brick_brown=(.25, .16, .11), brick_grey=(.36, .33, .30), plaster=(.62, .52, .38), limestone=(.52, .47, .39), concrete=(.40, .38, .35), roof=(.24, .23, .22), gravel=(.33, .30, .27),
    asphalt=(.09, .09, .095), paving=(.33, .32, .30), wood=(.34, .22, .13), iron=(.06, .06, .06), metal_dark=(.12, .12, .13), metal_white=(.6, .6, .57), metal_galv=(.45, .46, .47), terracotta=(.45, .2, .11), shutter=(.10, .20, .17),
    glass=(.05, .06, .07), car_glass=(.03, .03, .03), cloth_red=(.42, .08, .06), cloth_cream=(.6, .52, .4), cloth_green=(.10, .22, .15), door=(.10, .18, .22), metal_red=(.45, .06, .04), rubber=(.03, .03, .03), rope=(.55, .40, .22), soil=(.09, .06, .04),
    paint=(.65, .65, .6), bark=(.16, .11, .08), frame_white=(.62, .6, .55), frame_dark=(.05, .05, .055), frame_wood=(.22, .11, .06), car_white=(.6, .6, .6), car_blue=(.05, .1, .22), car_grey=(.2, .21, .22), car_red=(.35, .04, .03))

bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
k = build(); den, pos = {}, [None] * len(k.charts)
import copy
for at, sz in SIZE.items():
    k2 = copy.copy(k); k2.charts = [c if c[3] == at else [c[0], c[1], c[2], 'skip'] for c in k.charts]
    ids = [i for i, c in enumerate(k.charts) if c[3] == at]; k3 = copy.copy(k); k3.charts = [k.charts[i] for i in ids]
    d, p = k3.pack(sz, 60, 1); den[at] = d[at]
    for i, q in zip(ids, p): pos[i] = q
for i, c in enumerate(k.charts):
    if pos[i] is None: pos[i] = (0, 0, False, 1, (1, 1))
print('px/m', den, flush=True)
mats = {}
def material(name):
    if name not in mats:
        m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (*ALB[name], 1); b.inputs['Roughness'].default_value = .9; b.inputs['Specular IOR Level'].default_value = .2; mats[name] = m
    return mats[name]
objs = []
for mat, at, v, n, uv, lu, faces in k.arrays(1, pos):
    lu = lu / SIZE.get(at, 1); me = bpy.data.meshes.new(f'{mat}__{at}'); me.from_pydata(v.tolist(), [], faces); idx = np.concatenate([np.array(f) for f in faces])
    for nm, arr in (('UVMap', uv), ('Light', lu)):
        l = me.uv_layers.new(name=nm); l.uv.foreach_set('vector', arr[idx].astype(np.float32).ravel())
    me.polygons.foreach_set('use_smooth', [True] * len(faces)); me.normals_split_custom_set(n[idx].tolist()); me.materials.append(material(mat).copy() if at != 'none' else material(mat))
    me.uv_layers.active_index = 1; me.uv_layers['Light'].active_render = False; me.uv_layers['UVMap'].active_render = True
    o = bpy.data.objects.new(me.name, me); sc.collection.objects.link(o); objs.append((o, mat, at))
for at in ('far', 'near', 'none'):      # one object per atlas bakes much faster
    bpy.ops.object.select_all(action='DESELECT'); g = [o for o, m, a in objs if a == at]
    for o in g: o.select_set(True)
    bpy.context.view_layer.objects.active = g[0]; bpy.ops.object.join(); g[0].name = g[0].data.name = at
objs = [(bpy.data.objects[a], a, a) for a in ('far', 'near', 'none')]
# leaves: rough balls, only there to throw shade
leaf = bpy.data.materials.new('leaf'); leaf.use_nodes = True; leaf.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.07, .11, .03, 1)
rg = np.random.default_rng(3); extra = []
for x, y, z, r in k.trees:
    for _ in range(9):
        q = rg.normal(size=3) * r * .5; bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=r * rg.uniform(.35, .6), location=(x + q[0], y + q[1], z + q[2] * .8)); o = bpy.context.object; o.data.materials.append(leaf); extra.append(o)
for (p, s, w, ax) in k.plants:
    for i in range(4):
        t = (i / 3 - .5) * w * .8; bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=s * .32, location=(p[0] + (t if ax else 0), p[1] + (0 if ax else t), p[2] + s * .36)); o = bpy.context.object; o.data.materials.append(leaf); extra.append(o)
# little cubes along the rope measure the light that reaches the walker
PR = []; me = bpy.data.meshes.new('probes'); pv, pf, pl = [], [], []; NP = 14; PW = NP * 4
for i in range(NP):
    y = -4 + i * (ROPE_Y1 + 8) / (NP - 1); c = np.array([0, y, 1.05 + 1.0 if not 0 < y < ROPE_Y1 else rope_z(y) + 1.0]); PR.append(c.tolist()); s = .04
    for a in range(3):
        for sg in (1, -1):
            p, q = [(1, 2), (2, 0), (0, 1)][a]
            if sg < 0: p, q = q, p
            j = a * 2 + (sg < 0); b = len(pv)
            for (e, f) in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                w = c.copy(); w[a] += sg * s; w[p] += e * s; w[q] += f * s; pv.append(w.tolist()); pl.append(((i * 4 + 2 + e * 2) / PW, (j * 4 + 2 + f * 2) / 24))
            pf.append((b, b + 1, b + 2, b + 3))
me.from_pydata(pv, [], pf); l = me.uv_layers.new(name='Light'); l.uv.foreach_set('vector', np.array([pl[i] for f in pf for i in f], np.float32).ravel())
me.materials.append(material('concrete').copy()); probe = bpy.data.objects.new('probes', me); sc.collection.objects.link(probe)
for f in ('visible_diffuse', 'visible_shadow', 'visible_glossy', 'visible_camera'): setattr(probe, f, False)

# light
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; nt = w.node_tree; sky = np.load(SKY)[::4, ::4]
H, W = sky.shape[:2]; el = (0.5 - (np.arange(H) + .5) / H) * np.pi; near = np.zeros((H, W)); az = ((np.arange(W) + .5) / W - .5) * 2 * np.pi
mu = np.cos(el)[:, None] * (np.sin(az)[None] * SUN[0] + np.cos(az)[None] * SUN[1]) + np.sin(el)[:, None] * SUN[2]; sky = np.minimum(sky, 2.2)   # the sun itself is a separate light
im = bpy.data.images.new('sky', W, H, float_buffer=True); im.colorspace_settings.name = 'Linear Rec.709'
im.pixels.foreach_set(np.concatenate([sky[::-1], np.ones((H, W, 1), np.float32)], -1).astype(np.float32).ravel())
env = nt.nodes.new('ShaderNodeTexEnvironment'); env.image = im; tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping')
mp.inputs['Rotation'].default_value = (0, 0, math.radians(90)); mp.inputs['Scale'].default_value = (1, 1, 1)
nt.links.new(tc.outputs['Generated'], mp.inputs['Vector']); nt.links.new(mp.outputs['Vector'], env.inputs['Vector']); nt.links.new(env.outputs['Color'], nt.nodes['Background'].inputs['Color'])
ld = bpy.data.lights.new('sun', 'SUN'); ld.energy = SUN_E; ld.color = SUN_C; ld.angle = math.radians(1.1); sun = bpy.data.objects.new('sun', ld); sc.collection.objects.link(sun)
from mathutils import Vector
sun.rotation_euler = Vector(SUN).to_track_quat('Z', 'Y').to_euler()

sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.device = 'CPU'; cy.max_bounces = 5; cy.diffuse_bounces = 5; cy.caustics_reflective = cy.caustics_refractive = False; cy.use_adaptive_sampling = False; cy.sample_clamp_indirect = 6
imgs = {}
for at, s in {**SIZE, 'probe': (PW, 24)}.items():
    s = s if isinstance(s, tuple) else (s, s); imgs[at] = bpy.data.images.new('lm_' + at, *s, float_buffer=True); imgs[at].colorspace_settings.name = 'Linear Rec.709'
def target(o, at):
    for m in o.data.materials:
        nt = m.node_tree; t = nt.nodes.get('T') or nt.nodes.new('ShaderNodeTexImage'); t.name = 'T'; t.image = imgs[at]
        u = nt.nodes.get('U') or nt.nodes.new('ShaderNodeUVMap'); u.name = 'U'; u.uv_map = 'Light'; nt.links.new(u.outputs[0], t.inputs[0]); nt.nodes.active = t
groups = {at: [o for o, m, a in objs if a == at] for at in SIZE}; groups['probe'] = [probe]
for at, g in groups.items():
    for o in g: target(o, at); o.data.uv_layers.active = o.data.uv_layers['Light']
def bake(at, filt, spp, seed=0):
    cy.samples = spp; cy.seed = seed; bpy.ops.object.select_all(action='DESELECT')
    for o in groups[at]: o.select_set(True)
    bpy.context.view_layer.objects.active = groups[at][0]; im = imgs[at]; t = time.time()
    bpy.ops.object.bake(type='DIFFUSE', pass_filter=filt, margin=4, margin_type='EXTEND', use_clear=True, uv_layer='Light')
    a = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a); print(at, filt, round(time.time() - t), 's', flush=True)
    return a.reshape(im.size[1], im.size[0], 4)
res = {}
for at in ([ONLY] if ONLY else ('probe', 'far', 'near')):
    n = 2048 if at == 'probe' else SPP
    ld.energy = SUN_E; total = bake(at, {'DIRECT', 'INDIRECT'}, n)
    bg = nt.nodes['Background'].inputs['Strength']; bg.default_value = 0; sd = bake(at, {'DIRECT'}, max(16, n // 3), 1)
    ld.use_shadow = False; un = bake(at, {'DIRECT'}, 1, 2); ld.use_shadow = True; bg.default_value = 1
    ind = np.maximum(total[..., :3] - sd[..., :3], 0); s, u = sd[..., 0], un[..., 0]
    vis = np.where(u > .01, s / np.maximum(u, .01), 0); np.savez(f'{OUT}/lm_{at}.npz', ind=ind.astype(np.float32), vis=np.clip(vis, 0, 1).astype(np.float32))
if ONLY in ('far', 'near'): sys.exit(0)
bpy.ops.object.select_all(action='DESELECT')
for o, m, a in objs:
    o.select_set(True); o.data.uv_layers['UVMap'].active = True
    for sl in o.material_slots: n = sl.material.name.split('.')[0]; sl.material = bpy.data.materials.get('x_' + n) or bpy.data.materials.new('x_' + n)
bpy.ops.export_scene.gltf(filepath=f'{OUT}/scene.glb', use_selection=True, export_format='GLB', export_yup=True, export_texcoords=True, export_normals=True, export_apply=False)
json.dump(dict(probes=PR, sun=SUN.tolist(), sunE=SUN_E, sunC=SUN_C, plants=[[list(p), float(s), float(w), a] for p, s, w, a in k.plants], trees=[list(map(float, t)) for t in k.trees]), open(f'{OUT}/scene.json', 'w'), default=float)
print('done', flush=True)
