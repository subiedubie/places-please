# THE GEM DIG: its stone blocks and the hole a broken block leaves,
# rendered in Blender (v42, 29 Nov. 2026).
#   blender -b -P tools/art/digblocks.py -- <output folder> [name ...]
# then   py -3.12 tools/art/pack_dig.py <output folder>
# which builds art/dig.webp + art/dig.js (its own sheet, not the main atlas).
#
# Pictures (each a square, seen from straight above, light from the top left):
#   block-0 .. block-3     a sandstone block with a carved panel and a rune
#                          (circle, triangle, square, diamond); each has its
#                          own colour
#   crack-0 .. crack-3     the same block, cracked (shown while the hammer
#                          lands, faded in over the whole one)
#   hole                   the pit in the earth once the block is gone
# Units: the cell is 1 x 1; the block is BLOCK wide.
import bpy, bmesh, math, os, sys, random
from mathutils import Vector

OUT = '.'
ONLY = set()
if '--' in sys.argv:
    a = sys.argv[sys.argv.index('--') + 1:]
    OUT = a[0] if a else '.'
    ONLY = set(a[1:])
os.makedirs(OUT, exist_ok=True)

# ---- The look (change here) ----
PX = 256            # each picture is PX x PX pixels (one cell)
SAMPLES = 96
BLOCK = 0.92        # block width (the cell is 1)
HEIGHT = 0.45       # block height
BEVEL = 0.085       # rounded edges
PANEL = 0.62        # the carved panel, square
PANEL_DEPTH = 0.03
RUNE_DEPTH = 0.035
CRACK_DEPTH = 0.09
# (base colour, darker colour) per block, sandstone hues
STONES = [
    ('#f0bf78', '#a8642c'),
    ('#e6a45e', '#94501e'),
    ('#f4c888', '#b0743c'),
    ('#dc9a5a', '#86461a'),
]
RUNES = ['circle', 'triangle', 'square', 'diamond']
RUNE_INK = '#6a3a14'   # inside the carved rune
CRACK_INK = '#2a1206'  # inside a crack
EARTH = ('#6a4020', '#2a160a')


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
    s.render.film_transparent = True
    s.render.resolution_x = PX
    s.render.resolution_y = PX
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGBA'
    s.view_settings.view_transform = 'Standard'
    s.view_settings.look = 'None'
    # camera: straight down, the frame is exactly one cell
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = 1.0
    cam.location = (0, 0, 5)
    s.collection.objects.link(cam)
    s.camera = cam
    # key light from the top left, a soft fill, a dim world
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 3.6
    sun.data.angle = math.radians(8)
    sun.rotation_euler = (math.radians(38), 0, math.radians(-135))
    s.collection.objects.link(sun)
    sun.rotation_euler = (math.radians(35), math.radians(-25), 0)
    fill = bpy.data.objects.new('fill', bpy.data.lights.new('fill', 'AREA'))
    fill.data.energy = 60
    fill.data.size = 4
    fill.location = (1.5, -1.5, 3)
    fill.rotation_euler = (math.radians(30), math.radians(30), 0)
    s.collection.objects.link(fill)
    w = bpy.data.worlds.new('w')
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (*hexrgb('#fff2e0'), 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = 0.7
    s.world = w


def stone_mat(name, base, dark, seed):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    N, Ln = nt.nodes, nt.links
    bsdf = N['Principled BSDF']
    bsdf.inputs['Roughness'].default_value = 0.82
    tc = N.new('ShaderNodeTexCoord')
    mp = N.new('ShaderNodeMapping')
    mp.inputs['Location'].default_value = (seed * 3.1, seed * 1.7, 0)
    Ln.new(tc.outputs['Object'], mp.inputs['Vector'])
    # broad mottling
    nz = N.new('ShaderNodeTexNoise')
    nz.inputs['Scale'].default_value = 3.2
    nz.inputs['Detail'].default_value = 6
    Ln.new(mp.outputs['Vector'], nz.inputs['Vector'])
    ramp = N.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = (*hexrgb(dark), 1)
    ramp.color_ramp.elements[1].position = 0.7
    ramp.color_ramp.elements[1].color = (*hexrgb(base), 1)
    Ln.new(nz.outputs['Fac'], ramp.inputs['Fac'])
    # sandy layers (faint horizontal bands)
    wave = N.new('ShaderNodeTexWave')
    wave.inputs['Scale'].default_value = 2.2
    wave.inputs['Distortion'].default_value = 6
    Ln.new(mp.outputs['Vector'], wave.inputs['Vector'])
    mix = N.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    mix.blend_type = 'MULTIPLY'
    mix.inputs['Factor'].default_value = 0.12
    Ln.new(ramp.outputs['Color'], mix.inputs[6])
    Ln.new(wave.outputs['Color'], mix.inputs[7])
    Ln.new(mix.outputs[2], bsdf.inputs['Base Color'])
    # pitted surface
    vor = N.new('ShaderNodeTexVoronoi')
    vor.inputs['Scale'].default_value = 26
    Ln.new(mp.outputs['Vector'], vor.inputs['Vector'])
    fine = N.new('ShaderNodeTexNoise')
    fine.inputs['Scale'].default_value = 60
    Ln.new(mp.outputs['Vector'], fine.inputs['Vector'])
    add = N.new('ShaderNodeMath')
    add.operation = 'ADD'
    Ln.new(vor.outputs['Distance'], add.inputs[0])
    Ln.new(fine.outputs['Fac'], add.inputs[1])
    bump = N.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.5
    bump.inputs['Distance'].default_value = 0.02
    Ln.new(add.outputs['Value'], bump.inputs['Height'])
    Ln.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    return m


def flat_mat(name, col, rough=0.9):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*hexrgb(col), 1)
    b.inputs['Roughness'].default_value = rough
    return m


def box(name, size, loc):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    o.location = loc
    bpy.context.scene.collection.objects.link(o)
    return o


def prism(name, pts, z0, z1):
    """An upright prism over the polygon pts [(x, y)], from z0 to z1."""
    area = sum(pts[i][0] * pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * pts[i][1] for i in range(len(pts)))
    if area < 0:
        pts = pts[::-1]  # (counter-clockwise, so the faces point outward)
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    vb = [bm.verts.new((x, y, z0)) for x, y in pts]
    vt = [bm.verts.new((x, y, z1)) for x, y in pts]
    bm.faces.new(vb[::-1])
    bm.faces.new(vt)
    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((vb[i], vb[j], vt[j], vt[i]))
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


CUT_MATS = {}


def cut(target, cutter, inside=None):
    """Carve `cutter` out of `target`; the carved faces get colour `inside`."""
    m = target.modifiers.new('cut', 'BOOLEAN')
    m.operation = 'DIFFERENCE'
    m.solver = 'EXACT'
    m.object = cutter
    if inside:
        if inside not in CUT_MATS:
            CUT_MATS[inside] = flat_mat('in' + inside, inside, 0.95)
        cutter.data.materials.append(CUT_MATS[inside])
        m.material_mode = 'TRANSFER'
        if CUT_MATS[inside].name not in [x.name for x in target.data.materials]:
            target.data.materials.append(CUT_MATS[inside])
    cutter.hide_render = True
    cutter.display_type = 'WIRE'


def rune(kind, top):
    z0, z1 = top - RUNE_DEPTH, top + 0.1
    r = 0.13
    if kind == 'circle':
        pts = [(r * math.cos(a), r * math.sin(a)) for a in [i * math.tau / 40 for i in range(40)]]
        outer = prism('rune', pts, z0, z1)
        # a ring: cut the rune out, then put the middle back
        inner = [(r * 0.55 * math.cos(a), r * 0.55 * math.sin(a)) for a in [i * math.tau / 40 for i in range(40)]]
        keep = prism('rune-mid', inner, z0 - 0.01, z1 + 0.01)
        cut(outer, keep)
        return [outer]
    if kind == 'triangle':
        pts = [(r * 1.2 * math.cos(a), r * 1.2 * math.sin(a)) for a in (math.pi / 2, math.pi / 2 + math.tau / 3, math.pi / 2 + 2 * math.tau / 3)]
        return [prism('rune', pts, z0, z1)]
    if kind == 'square':
        s = r * 0.85
        return [prism('rune', [(-s, -s), (s, -s), (s, s), (-s, s)], z0, z1)]
    s = r * 1.15
    return [prism('rune', [(0, -s), (s, 0), (0, s), (-s, 0)], z0, z1)]


def cracks(seed, top):
    """A star of cracks out from where the hammer hit (a little off centre)."""
    rnd = random.Random(seed)
    out = []
    hx, hy = rnd.uniform(-0.08, 0.08), rnd.uniform(-0.06, 0.1)
    rays = 6
    for k in range(rays):
        a = k * math.tau / rays + rnd.uniform(-0.35, 0.35)
        x, y = hx, hy
        reach = rnd.uniform(0.3, 0.46)
        steps = 4
        for j in range(steps):
            a += rnd.uniform(-0.45, 0.45)
            L = reach / steps
            nx, ny = x + math.cos(a) * L, y + math.sin(a) * L
            w0 = 0.016 * (1 - j / steps) + 0.003
            w1 = 0.016 * (1 - (j + 1) / steps) + 0.002
            px, py = -math.sin(a), math.cos(a)
            pts = [(x + px * w0, y + py * w0), (nx + px * w1, ny + py * w1), (nx - px * w1, ny - py * w1), (x - px * w0, y - py * w0)]
            out.append(prism(f'crack{k}{j}', pts, top - CRACK_DEPTH, top + 0.2))
            if j == 1 and rnd.random() < 0.6:  # a short branch
                b = a + rnd.choice((-1, 1)) * rnd.uniform(0.6, 1.0)
                bx, by = nx + math.cos(b) * L * 0.9, ny + math.sin(b) * L * 0.9
                qx, qy = -math.sin(b) * w1, math.cos(b) * w1
                out.append(prism(f'branch{k}', [(nx + qx, ny + qy), (bx, by), (nx - qx, ny - qy)], top - CRACK_DEPTH, top + 0.2))
            x, y = nx, ny
    return out


def clear():
    for o in list(bpy.context.scene.collection.objects):
        if o.type == 'MESH':
            bpy.data.objects.remove(o, do_unlink=True)


def render(name):
    bpy.context.scene.render.filepath = os.path.join(OUT, name + '.png')
    bpy.ops.render.render(write_still=True)
    print('wrote', name)


def make_block(i, cracked):
    clear()
    base, dark = STONES[i]
    top = HEIGHT
    b = box('block', (BLOCK, BLOCK, HEIGHT), (0, 0, HEIGHT / 2))
    bev = b.modifiers.new('bevel', 'BEVEL')
    bev.width = BEVEL
    bev.segments = 5
    bev.limit_method = 'NONE'
    b.data.materials.append(stone_mat('stone', base, dark, i + 1))
    # the carved panel: a shallow square recess with soft corners
    s = PANEL / 2
    c = s * 0.25
    panel = prism('panel', [(-s + c, -s), (s - c, -s), (s, -s + c), (s, s - c), (s - c, s), (-s + c, s), (-s, s - c), (-s, -s + c)], top - PANEL_DEPTH, top + 0.1)
    cut(b, panel)
    for r in rune(RUNES[i], top - PANEL_DEPTH):
        cut(b, r, RUNE_INK)
    if cracked:
        for k in cracks(100 + i * 7, top):
            cut(b, k, CRACK_INK)
    render(f"{'crack' if cracked else 'block'}-{i}")


def make_hole():
    clear()
    # the rim of earth around the pit and the pit's floor, seen from above
    rim = box('rim', (1.0, 1.0, 0.5), (0, 0, -0.25))
    pit = box('pit', (0.9, 0.9, 0.6), (0, 0, -0.05))
    bev = pit.modifiers.new('bevel', 'BEVEL')
    bev.width = 0.1
    bev.segments = 4
    cut(rim, pit)
    m = stone_mat('earth', EARTH[0], EARTH[1], 9)
    m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.95
    rim.data.materials.append(m)
    # a few pebbles at the bottom
    rnd = random.Random(5)
    for k in range(7):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=rnd.uniform(0.03, 0.06),
                                              location=(rnd.uniform(-0.3, 0.3), rnd.uniform(-0.3, 0.3), -0.42))
        p = bpy.context.object
        p.scale = (1, rnd.uniform(0.7, 1), 0.6)
        p.data.materials.append(flat_mat('pebble', '#8a6a48'))
    render('hole')


setup()
for i in range(len(STONES)):
    for cracked in (False, True):
        name = f"{'crack' if cracked else 'block'}-{i}"
        if not ONLY or name in ONLY:
            make_block(i, cracked)
if not ONLY or 'hole' in ONLY:
    make_hole()
