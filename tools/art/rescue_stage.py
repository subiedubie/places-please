# SAVE THE VIOLINIST: the four stage backdrops, rendered in Blender (v40).
#   blender -b -P tools/art/rescue_stage.py -- <output folder> [name ...]
# then  py -3.12 tools/art/pack_rescue.py <output folder>  (same sheet as her)
# Each backdrop is the scene behind her with NOTHING that moves: the water,
# flames, ropes, sandbag and trapdoor are drawn by ui/games/rescue.js on top.
#   stage-flood     the orchestra pit: wood panelling, footlights along the lip
#   stage-fire      velvet drapes and a gold-fringed valance (they catch fire)
#   stage-sandbags  backstage brick wall with the steel batten
#   stage-trapdoor  a starry painted backcloth between drapes
# anchors.json gets each one's floor line ('floor': [x, y], x = the middle).
import bpy, bmesh, math, os, sys, json, random
from mathutils import Vector

OUT = '.'
ONLY = set()
if '--' in sys.argv:
    a = sys.argv[sys.argv.index('--') + 1:]
    OUT = a[0] if a else '.'
    ONLY = set(a[1:])

PPU = 90             # pixels per unit
FRAME = (8.0, 4.6)   # width, height in units (about the scene's shape on a phone)
FLOOR_FROM_BOTTOM = 0.45  # the floor line sits this far above the bottom edge
SAMPLES = 96
TILT = math.radians(7)


def hexrgb(h):
    h = h.lstrip('#')
    v = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in v)


def setup():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.samples = SAMPLES
    s.cycles.use_denoising = True
    try:
        p = bpy.context.preferences.addons['cycles'].preferences
        for t in ('OPTIX', 'CUDA'):
            try:
                p.compute_device_type = t
                break
            except TypeError:
                pass
        p.get_devices()
        for d in p.devices:
            d.use = d.type != 'CPU'
        s.cycles.device = 'GPU'
    except Exception as e:
        print('GPU not used:', e)
    s.render.film_transparent = False
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGBA'
    s.view_settings.view_transform = 'Standard'
    s.render.resolution_x = round(FRAME[0] * PPU)
    s.render.resolution_y = round(FRAME[1] * PPU)
    w = bpy.data.worlds.new('w')
    s.world = w
    try:
        w.use_nodes = True
    except Exception:
        pass
    w.node_tree.nodes['Background'].inputs[0].default_value = (.02, .01, .03, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = 1
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    s.collection.objects.link(cam)
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = FRAME[0]
    s.camera = cam
    d = Vector((0, math.cos(TILT), -math.sin(TILT)))
    # the floor line (z = 0 at y = 0) sits FLOOR_FROM_BOTTOM above the bottom
    centre_z = FRAME[1] / 2 - FLOOR_FROM_BOTTOM
    cam.location = Vector((0, 0, centre_z / math.cos(TILT))) - d * 30
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    bpy.context.view_layer.update()
    return s, cam


def mat(color, rough=.5, metal=0, coat=0, emit=0, sheen=0):
    m = bpy.data.materials.new('m')
    try:
        m.use_nodes = True
    except Exception:
        pass
    i = m.node_tree.nodes['Principled BSDF'].inputs
    c = hexrgb(color)
    i['Base Color'].default_value = (*c, 1)
    i['Roughness'].default_value = rough
    i['Metallic'].default_value = metal
    i['Coat Weight'].default_value = coat
    if sheen:
        i['Sheen Weight'].default_value = sheen
    if emit:
        i['Emission Color'].default_value = (*c, 1)
        i['Emission Strength'].default_value = emit
    return m


def box(coll, m, loc, dim, bevel=.02):
    me = bpy.data.meshes.new('c')
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new('c', me)
    coll.objects.link(o)
    o.location = loc
    o.scale = dim
    me.materials.append(m)
    if bevel:
        b = o.modifiers.new('b', 'BEVEL')
        b.width = bevel
        b.segments = 3
        b.use_clamp_overlap = True
    for p in me.polygons:
        p.use_smooth = True
    return o


def ball(coll, m, loc, r, scale=(1, 1, 1)):
    me = bpy.data.meshes.new('b')
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=12, radius=r)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new('b', me)
    coll.objects.link(o)
    o.location = loc
    o.scale = scale
    me.materials.append(m)
    for p in me.polygons:
        p.use_smooth = True
    return o


def light(coll, kind, loc, power, size=1, color=(1, 1, 1), target=(0, 1, 1), spot=0.6):
    l = bpy.data.lights.new('l', kind)
    l.energy = power
    l.color = color
    if kind == 'AREA':
        l.size = size
    if kind == 'SPOT':
        l.spot_size = spot
        l.spot_blend = .6
        l.shadow_soft_size = size
    o = bpy.data.objects.new('l', l)
    coll.objects.link(o)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()


def drape(coll, x0, x1, top, m, folds=7, depth=0.12, y=0.3):
    # A hanging velvet curtain: a wavy sheet from x0 to x1, top to the floor.
    me = bpy.data.meshes.new('d')
    bm = bmesh.new()
    nx, nz = 60, 20
    vs = []
    for j in range(nz + 1):
        z = top * j / nz
        row = []
        for i in range(nx + 1):
            t = i / nx
            x = x0 + (x1 - x0) * t
            yy = y + math.sin(t * folds * 2 * math.pi) * depth * (0.7 + 0.3 * (1 - j / nz))
            row.append(bm.verts.new((x, yy, z)))
        vs.append(row)
    for j in range(nz):
        for i in range(nx):
            bm.faces.new((vs[j][i], vs[j][i + 1], vs[j + 1][i + 1], vs[j + 1][i]))
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new('d', me)
    coll.objects.link(o)
    me.materials.append(m)
    for p in me.polygons:
        p.use_smooth = True
    s = o.modifiers.new('s', 'SOLIDIFY')
    s.thickness = 0.03
    return o


def floor(coll, tone='#7a4422'):
    a = mat(tone, rough=.35, coat=.5)
    b = mat('#5e3018', rough=.4, coat=.4)
    rnd = random.Random(3)
    for k in range(-1, 14):
        y = -1.6 + k * 0.22
        x = -5 + rnd.uniform(0, 1.5)
        while x < 5:
            ln = rnd.uniform(1.4, 2.6)
            box(coll, a if rnd.random() < .5 else b, (x + ln / 2, y, -0.03), (ln - 0.02, 0.2, 0.06), bevel=.01)
            x += ln


def lip_lights(coll, z, y=-0.05):
    # the row of warm footlight bulbs along a ledge
    bulb = mat('#ffe7a0', emit=6)
    ledge = mat('#3a1a0c', rough=.4, coat=.4)
    box(coll, ledge, (0, y + 0.1, z - 0.06), (9, 0.3, 0.16), bevel=.03)
    for i in range(-8, 9):
        ball(coll, bulb, (i * 0.5, y - 0.05, z + 0.03), 0.07)
        light(coll, 'POINT', (i * 0.5, y - 0.2, z + 0.05), 6, color=(1, .85, .6))


def valance(coll, top, m_vel, gold):
    # a swagged valance across the top with a gold fringe
    for i in range(-5, 5):
        x = i * 0.9 + 0.45
        ball(coll, m_vel, (x, 0.15, top - 0.05), 0.55, (1, .35, .55))
        for j in range(9):
            fx = x - 0.4 + j * 0.1
            sag = 0.3 * (1 - ((j - 4) / 4.5) ** 2)
            box(coll, gold, (fx, -0.12, top - 0.32 - sag), (0.025, 0.02, 0.16), bevel=0)
    box(coll, m_vel, (0, 0.2, top + 0.4), (10, 0.3, 0.6), bevel=.05)
    box(coll, gold, (0, -0.0, top + 0.1), (10, 0.06, 0.06), bevel=.01)


def stage_flood(coll):
    floor(coll, '#5a3420')
    panel = mat('#4a2414', rough=.35, coat=.5)
    frame = mat('#2e140a', rough=.4, coat=.4)
    for i in range(-5, 6):
        box(coll, frame, (i * 0.9, 0.6, 1.6), (0.08, 0.1, 3.2), bevel=.02)
        box(coll, panel, (i * 0.9 + 0.45, 0.65, 1.0), (0.78, 0.08, 1.6), bevel=.04)
        box(coll, panel, (i * 0.9 + 0.45, 0.65, 2.45), (0.78, 0.08, 0.9), bevel=.04)
    box(coll, frame, (0, 0.6, 1.95), (10, 0.12, 0.12), bevel=.02)
    lip_lights(coll, 3.15, y=0.35)
    box(coll, mat('#1a0a06'), (0, 0.8, 3.8), (10, 0.2, 1.2), bevel=0)
    light(coll, 'AREA', (-2, -4, 4), 500, size=4, color=(1, .9, .8), target=(0, 0.6, 1))
    light(coll, 'AREA', (3, -3, 1), 120, size=3, color=(.6, .7, 1), target=(0, 0.6, 1))


def stage_fire(coll):
    floor(coll, '#6a3a20')
    box(coll, mat('#2a0c34', rough=.8, sheen=.5), (0, 1.2, 2.5), (10, 0.1, 5), bevel=0)
    vel = mat('#a8102c', rough=.75, sheen=1)
    gold = mat('#ffc43a', rough=.25, metal=1)
    drape(coll, -4.2, -2.9, 4.4, vel, folds=4)
    drape(coll, 2.9, 4.2, 4.4, vel, folds=4)
    for x in (-2.95, 2.95):  # gold tie-backs
        ball(coll, gold, (x, 0.15, 1.5), 0.09)
    valance(coll, 3.55, vel, gold)
    light(coll, 'SPOT', (0, -3, 6), 900, size=.5, color=(1, .95, .85), target=(0, 0, 0), spot=.7)
    light(coll, 'AREA', (-3, -4, 3), 160, size=4, color=(1, .7, .7), target=(0, 1, 1.5))
    light(coll, 'AREA', (3, -3, 2), 90, size=3, color=(.7, .7, 1), target=(0, 1, 1.5))


def stage_sandbags(coll):
    floor(coll, '#5a3420')
    brick = [mat(c, rough=.85) for c in ('#7a2a20', '#8a3424', '#6a241c', '#7e3020')]
    mortar = mat('#3a1e18', rough=.9)
    box(coll, mortar, (0, 1.05, 2.5), (10, 0.1, 5), bevel=0)
    rnd = random.Random(5)
    h, w = 0.26, 0.62
    for r in range(18):
        z = 0.14 + r * (h + 0.04)
        off = (w / 2) if r % 2 else 0
        x = -5 + off
        while x < 5:
            box(coll, brick[rnd.randrange(4)], (x, 0.98, z), (w - 0.04, 0.1, h), bevel=.03)
            x += w + 0.04
    steel = mat('#b8bccc', rough=.25, metal=1)
    pipe = box(coll, steel, (0, 0.2, 3.62), (10, 0.12, 0.12), bevel=.05)
    for x in (-3.5, 3.5):  # chains up to the grid
        box(coll, mat('#555a66', rough=.3, metal=1), (x, 0.2, 4.2), (0.04, 0.04, 1.2), bevel=0)
    light(coll, 'SPOT', (0, -3, 6), 800, size=.6, color=(1, .92, .8), target=(0, 0, 0), spot=.75)
    light(coll, 'AREA', (-4, -3, 3), 140, size=4, color=(1, .8, .6), target=(0, 1, 2))
    light(coll, 'AREA', (4, -2, 2), 70, size=3, color=(.6, .7, 1), target=(0, 1, 2))


def stage_trapdoor(coll):
    floor(coll, '#6a4426')
    cloth = mat('#152a64', rough=.85, sheen=.4)
    box(coll, cloth, (0, 1.2, 2.5), (10, 0.1, 5), bevel=0)
    rnd = random.Random(9)
    for i in range(46):
        r = rnd.uniform(0.02, 0.06)
        ball(coll, mat('#fff0b0', emit=rnd.uniform(2, 5)), (rnd.uniform(-4.8, 4.8), 1.12, rnd.uniform(0.9, 4.4)), r)
    ball(coll, mat('#fff6d0', emit=2.5), (2.6, 1.1, 3.6), 0.4)  # a painted moon
    ball(coll, cloth, (2.78, 1.0, 3.7), 0.36)
    vel = mat('#5a1a8a', rough=.75, sheen=1)
    gold = mat('#ffc43a', rough=.25, metal=1)
    drape(coll, -4.2, -3.1, 4.4, vel, folds=3)
    drape(coll, 3.1, 4.2, 4.4, vel, folds=3)
    valance(coll, 3.75, vel, gold)
    light(coll, 'SPOT', (0, -3, 6), 800, size=.5, color=(.9, .95, 1), target=(0, 0, 0), spot=.7)
    light(coll, 'AREA', (-3, -4, 3), 120, size=4, color=(.7, .8, 1), target=(0, 1, 1.5))


def main():
    s, cam = setup()
    from bpy_extras.object_utils import world_to_camera_view
    anchors = {}
    for name, fn in (('stage-flood', stage_flood), ('stage-fire', stage_fire), ('stage-sandbags', stage_sandbags), ('stage-trapdoor', stage_trapdoor)):
        coll = bpy.data.collections.new(name)
        s.collection.children.link(coll)
        fn(coll)
        v = world_to_camera_view(s, cam, Vector((0, 0, 0)))
        anchors[name] = {'floor': [round(v.x * FRAME[0] * PPU, 1), round((1 - v.y) * FRAME[1] * PPU, 1)]}
    for name in anchors:
        if ONLY and name not in ONLY:
            continue
        for c in s.collection.children:
            c.hide_render = c.name != name
        s.render.filepath = os.path.join(OUT, name + '.png')
        bpy.ops.render.render(write_still=True)
        print('rendered', name)
    path = os.path.join(OUT, 'anchors.json')
    data = json.load(open(path)) if os.path.exists(path) else {'ppu': 150, 'pics': {}}
    data['pics'].update(anchors)
    json.dump(data, open(path, 'w'), indent=1)
    print('done')


main()
