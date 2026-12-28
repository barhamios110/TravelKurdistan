"""Sculpts the pigeon (own model). python pigeon.py OUT_DIR. Forward = +y, up = +z, feet at the origin."""
import sys, math, bpy, numpy as np
from mathutils import Vector, Euler, noise
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
def balls(name, items, res):
    mb = bpy.data.metaballs.new(name); mb.resolution = res; mb.threshold = .12; o = bpy.data.objects.new(name, mb); sc.collection.objects.link(o)
    for c, r, rot in items:
        e = mb.elements.new(type='ELLIPSOID'); e.co = c; m = max(r); e.radius = m * 1.45; e.size_x, e.size_y, e.size_z = [x / m for x in r]; e.rotation = Euler((math.radians(rot), 0, 0)).to_quaternion()
    bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o); return me
def tris(vs, fs): me = bpy.data.meshes.new('t'); me.from_pydata(vs, [], fs); return me
def obj(name, parts):
    os = []
    for me, col in parts:
        o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); a = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
        for i, v in enumerate(me.vertices):
            c = np.array(col(v.co)); n = noise.noise(v.co * 90) * .16 + noise.noise(v.co * 300) * .12; a.data[i].color = (*np.clip(c * (1 + n), 0, 1), 1)
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); os.append(o)
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in os]; bpy.context.view_layer.objects.active = os[0]; bpy.ops.object.join(); os[0].name = name; return os[0]
H = .115
def body(p):
    y, z = p.y, p.z - H
    if z > .072: return (.055, .062, .075)
    if y > .03 and z > -.01:
        t = min(1, max(0, (z + .01) / .07)); return tuple(np.array((.11, .115, .13)) * (1 - t) + np.array((.035, .11, .075) if abs(p.x) < .02 or z > .045 else (.12, .05, .11)) * t)
    if y < -.1: return (.10, .105, .115) if y > -.165 else (.022, .023, .026)
    return (.20, .205, .215)
def wing(p):
    y = p.y; z = p.z - H
    if y < -.115: return (.02, .021, .025)
    for b in (-.048, -.082):
        if abs(y - b - z * .45) < .0085: return (.018, .018, .022)
    return (.27, .275, .28)
B = balls('b', [((0, 0, H), (.050, .098, .049), 22), ((0, .048, H + .016), (.047, .052, .046), 0), ((0, .086, H + .050), (.026, .03, .036), 0), ((0, .102, H + .092), (.0235, .0275, .024), 0), ((0, -.09, H - .03), (.024, .055, .017), 14)], .0085)
tl = tris([(-.018, -.09, H - .028), (.018, -.09, H - .028), (.040, -.2, H - .062), (.02, -.212, H - .063), (-.02, -.212, H - .063), (-.040, -.2, H - .062), (0, -.12, H - .03)] + [(-.03, -.13, H - .048), (.03, -.13, H - .048)], [(0, 1, 6), (6, 1, 8), (6, 8, 2, 3), (6, 3, 4), (6, 4, 5, 7), (0, 6, 7), (5, 4, 3, 2, 8, 7)])
beak = tris([(-.0055, .126, H + .092), (.0055, .126, H + .092), (0, .126, H + .100), (0, .148, H + .086), (0, .126, H + .085)], [(0, 2, 3), (2, 1, 3), (1, 4, 3), (4, 0, 3)])
def ball(c, r): bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=r, location=c); o = bpy.context.object; me = o.data.copy(); me.transform(o.matrix_world); bpy.data.objects.remove(o); return me
legs = []
for s in (-1, 1):
    x = s * .019; vs, fs = [], []
    for (a, b, r) in (((x, -.004, H - .035), (x, .0, .004), .0035), ((x, 0, .004), (x, .032, .002), .0025), ((x, 0, .004), (x - .016, .026, .002), .0025), ((x, 0, .004), (x + .016, .026, .002), .0025), ((x, 0, .004), (x, -.018, .002), .0025)):
        a, b = Vector(a), Vector(b); d = (b - a).normalized(); u = d.orthogonal(); w = d.cross(u); k = len(vs)
        for q in (a, b): vs += [tuple(q + (u * math.cos(t) + w * math.sin(t)) * r) for t in np.arange(5) * 1.2566]
        fs += [(k + i, k + (i + 1) % 5, k + 5 + (i + 1) % 5, k + 5 + i) for i in range(5)]
    legs.append(tris(vs, fs))
obj('body', [(B, body), (tl, lambda p: (.022, .023, .026) if p.y < -.17 else (.10, .105, .115)), (beak, lambda p: (.05, .047, .045))] + [(ball((s * .021, .110, H + .097), .0052), lambda p: (.35, .07, .015)) for s in (-1, 1)] + [(ball((s * .0245, .1115, H + .0972), .0028), lambda p: (.004, .004, .004)) for s in (-1, 1)] + [(l, lambda p: (.26, .07, .05)) for l in legs])
W = [balls('w', [((s * .044, -.012, H + .004), (.0125, .082, .036), 20), ((s * .034, -.095, H - .028), (.008, .058, .015), 16)], .008) for s in (-1, 1)]; obj('folded', [(w, wing) for w in W])
bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=sys.argv[1] + '/pigeon.glb', export_format='GLB', export_yup=True, export_materials='NONE', export_vertex_color='ACTIVE', export_all_vertex_colors=True, use_selection=True)
print([(o.name, len(o.data.polygons), tuple(round(x, 3) for x in o.dimensions)) for o in bpy.data.objects])
