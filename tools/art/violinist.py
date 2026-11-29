# SAVE THE VIOLINIST: her pictures, rendered in Blender (v40, 29 Nov. 2026).
#   blender -b -P tools/art/violinist.py -- <output folder> [name ...]
# then   py -3.12 tools/art/pack_rescue.py <output folder>
# which builds art/rescue.webp + art/rescue.js (its own sheet, not the main
# atlas, so the board's pictures are never touched by this).
#
# She is built in layers so the screen (ui/games/rescue.js) can move them:
#   body-*   her body in one pose, WITHOUT the head (a fixed frame, so every
#            body lines up on the same floor point)
#   head-*   her head with one face, in its own small square frame
#   chair, stand, sandbag, duck, rose   props, in the body frame
# anchors.json says where the floor point and the neck are in each picture.
#
# Units: 1 = one Blender unit; she sits about 3 units tall. The camera looks
# at her from the front (from -Y), a little from above.
import bpy, bmesh, math, os, sys, json
from mathutils import Vector, Matrix, Quaternion
from bpy_extras.object_utils import world_to_camera_view

OUT = '.'
ONLY = set()
if '--' in sys.argv:
    a = sys.argv[sys.argv.index('--') + 1:]
    OUT = a[0] if a else '.'
    ONLY = set(a[1:])
os.makedirs(OUT, exist_ok=True)

# ---- The look (change here) ----
PPU = 150            # pixels per unit in the body frame
FRAME = (2.6, 4.0)   # body frame: width, height in units
FRAME_Z = 1.9        # body frame centre height
HEAD_FRAME = 1.4     # head frame: a square this many units across
SAMPLES = 128
TILT = math.radians(5)  # the camera looks down this much

SKIN = '#f3c29c'
SKIN_SHADE = '#d98f6a'
HAIR = '#2b1830'
DRESS = '#c8102e'
DRESS_DEEP = '#7a0418'
GOLD = '#ffc43a'
WOOD = '#8a3c14'      # the violin
WOOD_DARK = '#4a1c08'
CHAIR_WOOD = '#5a2a12'
VELVET = '#a0102a'
INK = '#2a0f1c'

HEAD_R = 0.44         # her head (big: a mobile-game proportion)
SEAT_HEAD = Vector((0, 0, 2.28))
STAND_HEAD = Vector((0, 0, 2.58))


def hexrgb(h):
    h = h.lstrip('#')
    v = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in v)


# ---- Scene, camera and lights ----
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
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGBA'
    s.view_settings.view_transform = 'Standard'
    s.view_settings.look = 'None'
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    s.collection.objects.link(cam)
    cam.data.type = 'ORTHO'
    s.camera = cam
    w = bpy.data.worlds.new('w')
    s.world = w
    try:
        w.use_nodes = True
    except Exception:
        pass
    bg = w.node_tree.nodes['Background']
    bg.inputs[0].default_value = (.55, .5, .7, 1)  # a soft violet stage glow
    bg.inputs[1].default_value = .35
    # key: a big warm soft box, front left, above (the stage spotlight)
    light((-3.5, -5, 6), 4, 620, (1, .95, .88))
    # fill: cool, front right, low
    light((4.5, -4, 2), 4, 170, (.8, .85, 1))
    # rim: from behind, right and left (the edge glow of commercial renders)
    light((3, 4, 4), 2.5, 700, (1, .9, .95))
    light((-3, 4, 3.5), 2.5, 420, (.9, .9, 1))
    return s, cam


def light(loc, size, power, color):
    l = bpy.data.lights.new('l', 'AREA')
    l.energy = power
    l.size = size
    l.color = color
    o = bpy.data.objects.new('l', l)
    bpy.context.scene.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (Vector((0, 0, 1.4)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()


def aim(cam, centre, height, width):
    s = bpy.context.scene
    cam.data.ortho_scale = max(height, width)
    s.render.resolution_x = round(width * PPU)
    s.render.resolution_y = round(height * PPU)
    s.render.resolution_percentage = 100
    d = Vector((0, math.cos(TILT), -math.sin(TILT)))  # looking +Y, a little down
    cam.location = Vector(centre) - d * 20
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    bpy.context.view_layer.update()  # (so the anchors below use this camera)


# ---- Materials ----
_mats = {}


def mat(color, rough=.45, metal=0, coat=0, sss=0, sheen=0, emit=0, alpha=1, spec=.5):
    key = (color, rough, metal, coat, sss, sheen, emit, alpha, spec)
    if key in _mats:
        return _mats[key]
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
    i['Coat Roughness'].default_value = .08
    i['Specular IOR Level'].default_value = spec
    if sss:
        i['Subsurface Weight'].default_value = sss
        i['Subsurface Radius'].default_value = (1, .35, .2)
        i['Subsurface Scale'].default_value = .05
    if sheen:
        i['Sheen Weight'].default_value = sheen
        i['Sheen Tint'].default_value = (1, .85, .9, 1)
    if emit:
        i['Emission Color'].default_value = (*c, 1)
        i['Emission Strength'].default_value = emit
    if alpha < 1:
        i['Alpha'].default_value = alpha
    _mats[key] = m
    return m


M = {}


def materials():
    M['skin'] = mat(SKIN, rough=.5, sss=.25, spec=.35)
    M['hair'] = mat(HAIR, rough=.32, coat=.4)
    M['dress'] = mat(DRESS, rough=.42, sheen=.2, coat=.1)
    M['deep'] = mat(DRESS_DEEP, rough=.5, sheen=.4)
    M['gold'] = mat(GOLD, rough=.25, metal=1)
    M['wood'] = mat(WOOD, rough=.2, coat=.9)
    M['wooddark'] = mat(WOOD_DARK, rough=.3, coat=.6)
    M['ebony'] = mat('#151012', rough=.25, coat=.5)
    M['string'] = mat('#e8e8f0', rough=.2, metal=1)
    M['bowhair'] = mat('#f6f0e2', rough=.6)
    M['chair'] = mat(CHAIR_WOOD, rough=.32, coat=.6)
    M['velvet'] = mat(VELVET, rough=.7, sheen=1)
    M['ink'] = mat(INK, rough=.3)
    M['white'] = mat('#ffffff', rough=.3, emit=.6)
    M['eyewhite'] = mat('#fbf7f4', rough=.3)
    M['iris'] = mat('#4a2414', rough=.2, coat=1)
    M['blush'] = mat('#ff6a8a', rough=.6, alpha=.45)
    M['mouth'] = mat('#8a1430', rough=.4)
    M['tongue'] = mat('#ff6a7a', rough=.4)
    M['shoe'] = mat('#1a1018', rough=.15, coat=1)
    M['metal'] = mat('#2a2a34', rough=.3, metal=1)
    M['paper'] = mat('#fff8e6', rough=.6)
    M['burlap'] = mat('#c89a5a', rough=.9, sheen=.3)
    M['rope'] = mat('#e2c88a', rough=.8)
    M['duck'] = mat('#ffd21a', rough=.25, coat=.8)
    M['beak'] = mat('#ff7a1a', rough=.3, coat=.6)
    M['rose'] = mat('#d0102a', rough=.45, sheen=.5)
    M['leaf'] = mat('#2a9a3a', rough=.4)
    M['soot'] = mat('#3a3034', rough=.9, alpha=.45)
    M['tear'] = mat('#9ad8ff', rough=.05, coat=1)


# ---- Shape helpers ----
def link(o, coll):
    coll.objects.link(o)
    return o


def smooth(o, sub=0):
    for p in o.data.polygons:
        p.use_smooth = True
    if sub:
        m = o.modifiers.new('s', 'SUBSURF')
        m.levels = sub
        m.render_levels = sub
    return o


def ball(coll, m, loc, r, scale=(1, 1, 1), rot=None):
    me = bpy.data.meshes.new('b')
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=24, radius=r)
    bm.to_mesh(me)
    bm.free()
    o = link(bpy.data.objects.new('b', me), coll)
    o.location = loc
    o.scale = scale
    if rot is not None:
        o.rotation_mode = 'QUATERNION'
        o.rotation_quaternion = rot
    me.materials.append(m)
    return smooth(o)


def box(coll, m, loc, dim, bevel=.03, rot=(0, 0, 0)):
    me = bpy.data.meshes.new('c')
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bm.to_mesh(me)
    bm.free()
    o = link(bpy.data.objects.new('c', me), coll)
    o.location = loc
    o.scale = dim
    o.rotation_euler = rot
    me.materials.append(m)
    if bevel:
        b = o.modifiers.new('b', 'BEVEL')
        b.width = bevel
        b.segments = 4
        b.use_clamp_overlap = True
        bpy.context.view_layer.objects.active = o
    smooth(o)
    o.data.shade_smooth_by_angle(angle=math.radians(40)) if hasattr(o.data, 'shade_smooth_by_angle') else None
    return o


def lathe(coll, m, profile, loc=(0, 0, 0), scale=(1, 1, 1), n=64, folds=0, fold_amp=0.0):
    # profile: [(radius, z)] from bottom to top; spun round Z.
    me = bpy.data.meshes.new('l')
    bm = bmesh.new()
    rings = []
    for (r, z) in profile:
        ring = []
        for k in range(n):
            a = 2 * math.pi * k / n
            rr = r
            if folds:
                # soft folds, deeper toward the hem (the first profile point)
                low = profile[0][1]
                top = profile[-1][1]
                depth = max(0.0, (top - z) / max(1e-6, top - low))
                rr = r * (1 + fold_amp * depth * math.sin(a * folds))
            ring.append(bm.verts.new((math.cos(a) * rr, math.sin(a) * rr, z)))
        rings.append(ring)
    for i in range(len(rings) - 1):
        for k in range(n):
            bm.faces.new((rings[i][k], rings[i][(k + 1) % n], rings[i + 1][(k + 1) % n], rings[i + 1][k]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    o = link(bpy.data.objects.new('l', me), coll)
    o.location = loc
    o.scale = scale
    me.materials.append(m)
    return smooth(o, 1)


def tube(coll, m, pts, r, taper=None, cap=True):
    # A smooth tube through the points (arms, brows, mouths, ropes).
    cu = bpy.data.curves.new('t', 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = r
    cu.bevel_resolution = 6
    cu.resolution_u = 16
    cu.use_fill_caps = cap
    sp = cu.splines.new('BEZIER')
    sp.bezier_points.add(len(pts) - 1)
    for p, q in zip(sp.bezier_points, pts):
        p.co = q
        p.handle_left_type = p.handle_right_type = 'AUTO'
    if taper:
        for p, t in zip(sp.bezier_points, taper):
            p.radius = t
    o = link(bpy.data.objects.new('t', cu), coll)
    cu.materials.append(m)
    return o


def extrude_outline(coll, m, pts2d, depth, loc, rot_q, bevel=.012):
    # A flat outline (x, y) given thickness along local Z.
    me = bpy.data.meshes.new('e')
    bm = bmesh.new()
    vs = [bm.verts.new((x, y, -depth / 2)) for (x, y) in pts2d]
    f = bm.faces.new(vs)
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    top = [v for v in r['geom'] if isinstance(v, bmesh.types.BMVert)]
    for v in top:
        v.co.z += depth
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    o = link(bpy.data.objects.new('e', me), coll)
    o.location = loc
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = rot_q
    me.materials.append(m)
    b = o.modifiers.new('b', 'BEVEL')
    b.width = bevel
    b.segments = 4
    b.limit_method = 'NONE'
    smooth(o)
    return o


def look(frm, to):
    return (Vector(to) - Vector(frm)).to_track_quat('Z', 'Y')


# ---- The violin and the bow ----
def violin_outline(n=60):
    # Half-widths along the length (y from the tail at -0.28 to the neck at +0.28).
    def half(y):
        low = 0.19 * math.sqrt(max(0, 1 - ((y + 0.12) / 0.17) ** 2))
        up = 0.155 * math.sqrt(max(0, 1 - ((y - 0.15) / 0.135) ** 2))
        w = max(low, up)
        waist = 0.05 * math.exp(-((y - 0.03) / 0.045) ** 2)
        return max(0.004, w - waist)
    ys = [-0.29 + 0.575 * k / n for k in range(n + 1)]
    right = [(half(y), y) for y in ys]
    left = [(-half(y), y) for y in reversed(ys)]
    pts = right + left
    # drop near-duplicate points at the ends
    out = []
    for p in pts:
        if not out or (Vector(p) - Vector(out[-1])).length > 1e-3:
            out.append(p)
    return out


def violin(coll, centre, length_dir, up_dir, s=1.0):
    # centre: the middle of the body; length_dir: toward the scroll;
    # up_dir: the side the strings are on (toward the viewer).
    L = Vector(length_dir).normalized()
    U = Vector(up_dir).normalized()
    X = L.cross(U).normalized()
    U = X.cross(L).normalized()
    rot = Matrix((X, L, U)).transposed().to_quaternion()
    c = Vector(centre)
    pts = [(x * s, y * s) for (x, y) in violin_outline()]
    extrude_outline(coll, M['wood'], pts, 0.075 * s, c, rot)
    # a darker rim round the edge
    rim = extrude_outline(coll, M['wooddark'], [(x * 1.015, y * 1.015) for (x, y) in pts], 0.05 * s, c - U * 0.002, rot)
    P = lambda a, b, h=0.0: c + X * a * s + L * b * s + U * h * s
    # fingerboard, neck, pegbox, scroll
    fb = box(coll, M['ebony'], P(0, 0.33, 0.055), (0.05 * s, 0.42 * s, 0.022 * s), bevel=.006)
    fb.rotation_mode = 'QUATERNION'
    fb.rotation_quaternion = rot
    pegbox = box(coll, M['wooddark'], P(0, 0.56, 0.035), (0.045 * s, 0.09 * s, 0.05 * s), bevel=.01)
    pegbox.rotation_mode = 'QUATERNION'
    pegbox.rotation_quaternion = rot
    ball(coll, M['wood'], P(0, 0.62, 0.04), 0.038 * s, (1, 1, .9))
    for k in (-1, 1):
        for j in (0, 1):
            peg = box(coll, M['ebony'], P(k * 0.045, 0.53 + j * 0.05, 0.035), (0.05 * s, 0.012 * s, 0.012 * s), bevel=.004)
            peg.rotation_mode = 'QUATERNION'
            peg.rotation_quaternion = rot
    # tailpiece, bridge, chinrest
    tp = extrude_outline(coll, M['ebony'], [(-0.03, -0.25), (0.03, -0.25), (0.045, -0.12), (-0.045, -0.12)], 0.015 * s, P(0, 0, 0.045), rot, bevel=.004)
    br = box(coll, M['paper'], P(0, -0.04, 0.07), (0.1 * s, 0.01 * s, 0.05 * s), bevel=.003)
    br.rotation_mode = 'QUATERNION'
    br.rotation_quaternion = rot
    ball(coll, M['ebony'], P(-0.09, -0.24, 0.045), 0.06 * s, (1.2, .8, .35), rot)
    # f-holes: two thin dark slits
    for k in (-1, 1):
        tube(coll, M['ink'], [P(k * 0.06, -0.09, 0.039), P(k * 0.075, -0.03, 0.039), P(k * 0.06, 0.03, 0.039)], 0.006 * s)
    # strings
    for k in (-1.5, -0.5, 0.5, 1.5):
        tube(coll, M['string'], [P(k * 0.012, -0.12, 0.05), P(k * 0.009, 0.54, 0.075)], 0.0025 * s, cap=False)


def bow(coll, frog, tip):
    frog, tip = Vector(frog), Vector(tip)
    d = (tip - frog).normalized()
    side = d.cross(Vector((0, -1, 0))).normalized()
    tube(coll, M['wooddark'], [frog, frog.lerp(tip, .5) + side * .015, tip], 0.012, cap=True)
    tube(coll, M['bowhair'], [frog + side * .045 + d * .06, tip + side * .02 - d * .02], 0.008)
    b = box(coll, M['ebony'], frog + side * .025 + d * .04, (0.05, 0.03, 0.1), bevel=.01)
    b.rotation_mode = 'QUATERNION'
    b.rotation_quaternion = d.to_track_quat('Z', 'Y')
    ball(coll, M['gold'], tip, 0.018)


# ---- Her ----
def skirt(coll, sitting):
    if sitting:
        prof = [(0.62, 0.02), (0.62, 0.1), (0.59, 0.4), (0.55, 0.72), (0.46, 0.92), (0.33, 1.12), (0.29, 1.28)]
        o = lathe(coll, M['dress'], prof, loc=(0, -0.05, 0), scale=(1, .82, 1), folds=9, fold_amp=.05)
        hem = 0.06
    else:
        prof = [(0.66, 0.02), (0.66, 0.1), (0.6, 0.45), (0.48, 0.9), (0.36, 1.3), (0.3, 1.56)]
        o = lathe(coll, M['dress'], prof, loc=(0, 0, 0), scale=(1, .8, 1), folds=9, fold_amp=.05)
        hem = 0.06
    # the gold hem
    t = bpy.data.objects.new('hem', bpy.data.meshes.new('hem'))
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=False, segments=64, radius1=prof[0][0] * 1.012, radius2=prof[0][0] * 1.012, depth=0.05)
    bm.to_mesh(t.data)
    bm.free()
    link(t, coll)
    t.location = (0, -0.05 if sitting else 0, hem)
    t.scale = (1, .82 if sitting else .8, 1)
    t.data.materials.append(M['gold'])
    smooth(t)
    # shoes peeking out
    for k in (-1, 1):
        ball(coll, M['shoe'], (k * 0.17, -0.58 if sitting else -0.5, 0.05), 0.1, (0.8, 1.3, .5))
    return o


def torso(coll, waist_z):
    z = waist_z
    # the bodice (dress) and the skin above it
    lathe(coll, M['dress'], [(0.28, z - 0.02), (0.3, z + 0.12), (0.33, z + 0.3), (0.31, z + 0.44), (0.27, z + 0.5)], loc=(0, 0, 0), scale=(1, .72, 1))
    ball(coll, M['skin'], (0, 0.0, z + 0.5), 0.29, (1.05, .62, .42))   # shoulders and chest
    # the gold neckline trim
    tube(coll, M['gold'], [(-0.27, -0.12, z + 0.48), (-0.12, -0.2, z + 0.44), (0, -0.21, z + 0.42), (0.12, -0.2, z + 0.44), (0.27, -0.12, z + 0.48)], 0.018)
    # a little gold brooch
    ball(coll, M['gold'], (0, -0.23, z + 0.4), 0.035, (1, .5, 1))
    # puffed sleeves
    for k in (-1, 1):
        ball(coll, M['dress'], (k * 0.33, 0.0, z + 0.47), 0.13, (1, .9, 1))
    # neck
    tube(coll, M['skin'], [(0, 0.02, z + 0.5), (0, 0.02, z + 0.72)], 0.075)
    # sash at the waist
    lathe(coll, M['gold'], [(0.3, z - 0.03), (0.305, z + 0.035)], scale=(1, .76, 1))


def arm(coll, shoulder, elbow, hand, hand_r=0.075):
    tube(coll, M['skin'], [Vector(shoulder), Vector(elbow), Vector(hand)], 0.058, taper=[1.1, .95, .85])
    ball(coll, M['skin'], hand, hand_r, (1, .85, 1.1))


def play_arms(coll, waist_z, stroke):
    # stroke: -1 .. 1, where the bow hand is along the bow stroke.
    z = waist_z
    sh_l = Vector((0.34, -0.02, z + 0.44))   # her left (screen right)
    sh_r = Vector((-0.34, -0.02, z + 0.44))
    # The violin rests on her left shoulder, under her chin, the scroll out
    # to the screen right, tipped up and toward us.
    vc = Vector((0.26, -0.3, z + 0.52))
    vl = Vector((0.9, -0.35, 0.3)).normalized()    # toward the scroll
    vu = Vector((-0.25, -0.85, 0.45))               # strings face us, a little up
    violin(coll, vc, vl, vu, 1.25)
    # left hand round the neck, near the scroll
    neck = vc + vl * 0.62 + Vector((0, -0.05, -0.05))
    arm(coll, sh_l, sh_l + Vector((0.14, -0.22, -0.22)), neck)
    # the bow crosses the strings near the bridge; the hand slides along it
    contact = vc + vl * -0.03 + Vector((0, -0.1, 0.05))
    bd = Vector((-0.95, -0.15, -0.2)).normalized()   # from the contact toward the frog
    frog = contact + bd * (0.3 + 0.2 * stroke)
    tip = frog - bd * 1.15
    bow(coll, frog, tip)
    elbow = Vector((-0.58 - 0.08 * stroke, -0.12, z + 0.32))
    arm(coll, sh_r, elbow, frog + Vector((0, -0.03, -0.02)))


def up_arms(coll, waist_z):
    z = waist_z
    for k in (-1, 1):
        sh = Vector((k * 0.34, -0.02, z + 0.44))
        hand = Vector((k * 0.5, -0.1, z + 1.42))
        arm(coll, sh, sh + Vector((k * 0.24, -0.06, 0.38)), hand)
    # violin held up in her left hand (screen right), bow in her right
    hl = Vector((0.5, -0.12, z + 1.46))
    violin(coll, hl + Vector((0.12, -0.04, 0.3)), Vector((-0.3, 0, -1)), Vector((0.1, -1, 0.1)), 0.9)
    hr = Vector((-0.5, -0.12, z + 1.46))
    bow(coll, hr + Vector((0.02, 0, -0.06)), hr + Vector((-0.5, -0.05, 0.95)))


def out_arms(coll, waist_z):
    z = waist_z
    for k in (-1, 1):
        sh = Vector((k * 0.34, -0.02, z + 0.44))
        hand = Vector((k * 0.78, -0.16, z + 0.02))
        arm(coll, sh, sh + Vector((k * 0.26, -0.08, -0.2)), hand)
    hl = Vector((0.78, -0.18, z + 0.02))
    violin(coll, hl + Vector((0.08, -0.02, -0.28)), Vector((-0.15, 0, 1)), Vector((0.2, -1, 0)), 0.85)
    hr = Vector((-0.78, -0.18, z + 0.02))
    bow(coll, hr, hr + Vector((-0.35, -0.05, -0.9)))


def build_body(name, pose):
    coll = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(coll)
    if pose.startswith('stand'):
        skirt(coll, False)
        wz = 1.56
    else:
        skirt(coll, True)
        wz = 1.26
    torso(coll, wz)
    if pose.startswith('play'):
        play_arms(coll, wz, [-1, -0.33, 0.33, 1][int(pose[-1])])
    elif pose in ('situp', 'standup'):
        up_arms(coll, wz)
    elif pose == 'standout':
        out_arms(coll, wz)
    head_at = SEAT_HEAD if wz < 1.4 else STAND_HEAD
    return coll, head_at


# ---- Her head ----
def on_head(c, yaw, pitch, r=HEAD_R, out=0.0):
    # A point on the head's surface: yaw left/right, pitch up/down (radians),
    # face toward -Y. Returns (point, normal).
    n = Vector((math.sin(yaw) * math.cos(pitch), -math.cos(yaw) * math.cos(pitch), math.sin(pitch)))
    sc = Vector((1, .95, .97))
    p = Vector(c) + Vector((n.x * sc.x, n.y * sc.y, n.z * sc.z)) * (r + out)
    return p, n


def flat_on(coll, m, c, yaw, pitch, size, depth=0.02, out=0.004, spin=0.0):
    p, n = on_head(c, yaw, pitch, out=out)
    q = n.to_track_quat('Z', 'Y') @ Quaternion((0, 0, 1), spin)
    return ball(coll, m, p, 1, (size[0], size[1], depth), q)


def arc_on(coll, m, c, pts, r, out=0.006):
    # pts: [(yaw, pitch)] along the head's surface
    return tube(coll, m, [on_head(c, a, b, out=out)[0] for (a, b) in pts], r)


def eyes_open(coll, c, look=0.0, big=1.0, pupil=1.0, worried=False):
    for k in (-1, 1):
        yaw = k * 0.36
        flat_on(coll, M['eyewhite'], c, yaw, -0.02, (0.085 * big, 0.11 * big), depth=.025)
        flat_on(coll, M['iris'], c, yaw + look, -0.04, (0.065 * big * pupil, 0.09 * big * pupil), depth=.03, out=.012)
        flat_on(coll, M['ink'], c, yaw + look, -0.04, (0.032 * big * pupil, 0.045 * big * pupil), depth=.03, out=.018)
        flat_on(coll, M['white'], c, yaw - 0.04 + look, 0.03, (0.022, 0.026), depth=.02, out=.026)
        flat_on(coll, M['white'], c, yaw + 0.04 + look, -0.1, (0.011, 0.011), depth=.02, out=.026)
        # lashes along the top
        arc_on(coll, M['ink'], c, [(yaw - k * 0.13, 0.08), (yaw, 0.15 * big), (yaw + k * 0.15, 0.1)], 0.014, out=.02)
        # brows
        if worried:
            arc_on(coll, M['hair'], c, [(yaw + k * 0.12, 0.32), (yaw - k * 0.1, 0.4)], 0.014, out=.01)
        else:
            arc_on(coll, M['hair'], c, [(yaw - k * 0.12, 0.33), (yaw, 0.37), (yaw + k * 0.12, 0.33)], 0.013, out=.01)


def eyes_shut(coll, c, happy=False):
    for k in (-1, 1):
        yaw = k * 0.36
        if happy:   # ^ ^
            arc_on(coll, M['ink'], c, [(yaw - 0.12, -0.06), (yaw, 0.06), (yaw + 0.12, -0.06)], 0.018, out=.012)
        else:       # u u, eyes closed, lost in the music
            arc_on(coll, M['ink'], c, [(yaw - 0.12, 0.0), (yaw, -0.07), (yaw + 0.12, 0.0)], 0.017, out=.012)
            arc_on(coll, M['ink'], c, [(yaw + k * 0.1, -0.02), (yaw + k * 0.16, 0.0)], 0.009, out=.012)
        arc_on(coll, M['hair'], c, [(yaw - 0.12, 0.3), (yaw, 0.34), (yaw + 0.12, 0.3)], 0.013, out=.01)


def eyes_spiral(coll, c):
    for k in (-1, 1):
        yaw = k * 0.36
        flat_on(coll, M['eyewhite'], c, yaw, -0.02, (0.085, 0.1), depth=.025)
        pts = []
        for i in range(26):
            a = i * 0.55
            r = 0.012 + i * 0.0026
            pts.append((yaw + math.cos(a) * r * 1.0, -0.02 + math.sin(a) * r * 1.2))
        arc_on(coll, M['ink'], c, pts, 0.013, out=.042)


def blush(coll, c, amount=1.0):
    for k in (-1, 1):
        flat_on(coll, M['blush'], c, k * 0.56, -0.2, (0.07 * amount, 0.04 * amount), depth=.01, out=.003)


def build_head(name, face):
    coll = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(coll)
    c = SEAT_HEAD
    ball(coll, M['skin'], c, HEAD_R, (1, .95, .97))
    # ears
    for k in (-1, 1):
        ball(coll, M['skin'], c + Vector((k * HEAD_R * .97, 0.04, -0.04)), 0.07, (.5, .8, 1))
        ball(coll, M['gold'], c + Vector((k * HEAD_R * .99, -0.0, -0.13)), 0.03)  # earrings
    # a little nose
    p, n = on_head(c, 0, -0.18)
    ball(coll, M['skin'], p, 0.035, (1, .8, .8))
    # ---- hair ----
    wet = face == 'soggy'
    frizz = face == 'soot'
    if frizz:
        # singed into a big frizz
        import random
        rnd = random.Random(7)
        n = 0
        while n < 46:
            d = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))).normalized()
            if d.z < -0.25 or (d.y < -0.25 and d.z < 0.5):
                continue  # keep the face and chin clear
            ball(coll, M['hair'], c + d * HEAD_R * 1.0, rnd.uniform(0.12, 0.18))
            n += 1
    else:
        # the cap of hair over the back and top
        cap = ball(coll, M['hair'], c + Vector((0, 0.05, 0.05)), HEAD_R * 1.05, (1.04, 1.0, 1.0))
        cut = bpy.data.objects.new('cut', bpy.data.meshes.new('cut'))
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        bm.to_mesh(cut.data)
        bm.free()
        link(cut, coll)
        cut.location = c + Vector((0, -0.62, -0.42))
        cut.scale = (1.4, 0.9, 1.0)
        cut.rotation_euler = (math.radians(-28), 0, 0)
        bo = cap.modifiers.new('cut', 'BOOLEAN')
        bo.operation = 'DIFFERENCE'
        bo.object = cut
        bo.solver = 'EXACT'
        cut.hide_render = True
        # side-swept bangs
        for (yaw, pitch, sx, sz, spin) in ((-0.2, 0.55, .3, .12, .3), (0.3, 0.52, .22, .1, -.5)):
            flat_on(coll, M['hair'], c, yaw, pitch, (sx, sz), depth=.07, out=.0, spin=spin)
        if wet:
            # dripping strands and a soggy bun slid to one side
            for k in (-1, 1):
                tube(coll, M['hair'], [c + Vector((k * 0.42, -0.05, 0.0)), c + Vector((k * 0.47, -0.1, -0.3)), c + Vector((k * 0.43, -0.12, -0.52))], 0.05, taper=[1, .8, .4])
            ball(coll, M['hair'], c + Vector((0.32, 0.12, 0.36)), 0.17, (1, .9, .7))
            ball(coll, M['tear'], c + Vector((0.46, -0.14, -0.6)), 0.03, (1, 1, 1.4))
        else:
            # the bun with its gold band
            ball(coll, M['hair'], c + Vector((0, 0.12, HEAD_R + 0.12)), 0.2)
            t = tube(coll, M['gold'], [c + Vector((-0.17, 0.0, HEAD_R + 0.02)), c + Vector((0, -0.08, HEAD_R + 0.0)), c + Vector((0.17, 0.0, HEAD_R + 0.02))], 0.025)
    # ---- the face ----
    if face == 'calm':
        eyes_shut(coll, c)
        arc_on(coll, M['mouth'], c, [(-0.1, -0.42), (0, -0.46), (0.1, -0.42)], 0.016)
        blush(coll, c)
    elif face == 'worried':
        eyes_open(coll, c, look=0.04, worried=True)
        arc_on(coll, M['mouth'], c, [(-0.09, -0.45), (-0.03, -0.42), (0.03, -0.45), (0.09, -0.42)], 0.014)
        ball(coll, M['tear'], on_head(c, 0.72, 0.25, out=.03)[0], 0.035, (.8, .6, 1.3))  # a bead of sweat
        blush(coll, c, .8)
    elif face == 'scared':
        eyes_open(coll, c, big=1.12, pupil=.62, worried=True)
        flat_on(coll, M['mouth'], c, 0, -0.45, (0.07, 0.085), depth=.03, out=.004)
        flat_on(coll, M['tongue'], c, 0, -0.5, (0.045, 0.03), depth=.03, out=.012)
    elif face == 'happy':
        eyes_shut(coll, c, happy=True)
        flat_on(coll, M['mouth'], c, 0, -0.42, (0.1, 0.06), depth=.03, out=.004)
        flat_on(coll, M['tongue'], c, 0, -0.46, (0.06, 0.03), depth=.03, out=.012)
        blush(coll, c, 1.2)
    elif face == 'soggy':
        for k in (-1, 1):   # flat, fed-up eyes
            yaw = k * 0.36
            flat_on(coll, M['eyewhite'], c, yaw, -0.04, (0.085, 0.06), depth=.025)
            flat_on(coll, M['ink'], c, yaw, -0.06, (0.03, 0.03), depth=.03, out=.016)
            arc_on(coll, M['skin'], c, [(yaw - 0.13, 0.02), (yaw + 0.13, 0.02)], 0.03, out=.012)  # heavy lids
        arc_on(coll, M['mouth'], c, [(-0.1, -0.44), (-0.05, -0.41), (0, -0.44), (0.05, -0.41), (0.1, -0.44)], 0.012)
    elif face == 'soot':
        flat_on(coll, M['soot'], c, -0.55, -0.22, (0.09, 0.06), depth=.01, out=.002)
        flat_on(coll, M['soot'], c, 0.6, 0.12, (0.07, 0.05), depth=.01, out=.002)
        flat_on(coll, M['soot'], c, 0.05, -0.38, (0.1, 0.06), depth=.01, out=.002)
        for k in (-1, 1):   # wide white eyes blinking out of the soot
            yaw = k * 0.36
            flat_on(coll, M['eyewhite'], c, yaw, -0.02, (0.08, 0.09), depth=.025, out=.01)
            flat_on(coll, M['ink'], c, yaw, -0.02, (0.025, 0.03), depth=.03, out=.02)
        flat_on(coll, M['ink'], c, 0, -0.44, (0.035, 0.035), depth=.03)
    elif face == 'dizzy':
        eyes_spiral(coll, c)
        arc_on(coll, M['mouth'], c, [(-0.09, -0.44), (0, -0.41), (0.09, -0.46)], 0.014)
        blush(coll, c, .7)
    return coll


# ---- Props ----
def build_chair():
    coll = bpy.data.collections.new('chair')
    bpy.context.scene.collection.children.link(coll)
    W, D, seat = 0.92, 0.7, 0.78
    for x in (-1, 1):
        for y in (-1, 1):
            box(coll, M['chair'], (x * (W / 2 - 0.06), 0.15 + y * (D / 2 - 0.06), seat / 2 - 0.02), (0.07, 0.07, seat - 0.05), bevel=.02)
    box(coll, M['chair'], (0, 0.15, seat - 0.04), (W, D, 0.08), bevel=.03)
    box(coll, M['velvet'], (0, 0.13, seat + 0.04), (W - 0.06, D - 0.08, 0.1), bevel=.05)
    # the back: two posts and a curved top rail with a velvet panel
    for x in (-1, 1):
        box(coll, M['chair'], (x * (W / 2 - 0.07), 0.47, seat + 0.62), (0.08, 0.07, 1.26), bevel=.02)
        ball(coll, M['gold'], (x * (W / 2 - 0.07), 0.47, seat + 1.28), 0.06)
    box(coll, M['chair'], (0, 0.47, seat + 1.18), (W - 0.06, 0.07, 0.16), bevel=.03)
    box(coll, M['velvet'], (0, 0.45, seat + 0.7), (W - 0.24, 0.06, 0.6), bevel=.04)
    for x in (-0.3, -0.1, 0.1, 0.3):
        ball(coll, M['gold'], (x, 0.41, seat + 1.0), 0.022)
    return coll


def build_stand():
    coll = bpy.data.collections.new('stand')
    bpy.context.scene.collection.children.link(coll)
    for a in (0, 2.1, 4.2):
        tube(coll, M['metal'], [(0, 0.2, 0.25), (math.sin(a) * 0.32, 0.2 + math.cos(a) * 0.2, 0.01)], 0.02)
    tube(coll, M['metal'], [(0, 0.2, 0.0), (0, 0.2, 1.5)], 0.025)
    desk = box(coll, M['metal'], (0, 0.16, 1.62), (0.7, 0.03, 0.42), bevel=.01, rot=(math.radians(-20), 0, 0))
    sheet = box(coll, M['paper'], (0.0, 0.13, 1.66), (0.62, 0.012, 0.4), bevel=.004, rot=(math.radians(-20), 0, 0))
    # staves and a few notes
    for i in range(5):
        z = 1.78 - i * 0.065
        y = 0.13 - 0.016 - (z - 1.66) * math.tan(math.radians(20))
        box(coll, M['ink'], (0, y, z), (0.52, 0.004, 0.006), bevel=0, rot=(math.radians(-20), 0, 0))
    for i, (x, dz) in enumerate(((-0.18, 0.02), (-0.06, -0.03), (0.07, 0.01), (0.18, -0.05))):
        z = 1.72 - (i % 3) * 0.065 + dz
        y = 0.13 - 0.022 - (z - 1.66) * math.tan(math.radians(20))
        ball(coll, M['ink'], (x, y, z), 0.022, (1.2, .5, 1))
    return coll


def build_sandbag():
    coll = bpy.data.collections.new('sandbag')
    bpy.context.scene.collection.children.link(coll)
    lathe(coll, M['burlap'], [(0.01, 0.0), (0.34, 0.08), (0.42, 0.3), (0.38, 0.52), (0.18, 0.7), (0.1, 0.78)], loc=(0, 0, 0.9), scale=(1, .8, 1), folds=7, fold_amp=.06)
    lathe(coll, M['burlap'], [(0.1, 0.78), (0.16, 0.86), (0.2, 0.92), (0.03, 0.95)], loc=(0, 0, 0.9), folds=5, fold_amp=.25)
    tube(coll, M['rope'], [(-0.12, -0.1, 1.66), (0, -0.13, 1.65), (0.12, -0.1, 1.66)], 0.025)
    tube(coll, M['rope'], [(0.0, -0.1, 1.66), (0.0, -0.02, 1.95)], 0.02)
    return coll


def build_duck():
    coll = bpy.data.collections.new('duck')
    bpy.context.scene.collection.children.link(coll)
    ball(coll, M['duck'], (0, 0, 0.55), 0.38, (1.25, .9, .75))
    ball(coll, M['duck'], (0.32, -0.02, 0.98), 0.24)
    ball(coll, M['duck'], (-0.42, 0, 0.75), 0.12, (1, .8, 1.3))   # tail
    ball(coll, M['beak'], (0.55, -0.04, 0.94), 0.09, (1.4, .9, .55))
    ball(coll, M['ink'], (0.4, -0.2, 1.05), 0.04)
    ball(coll, M['white'], (0.39, -0.23, 1.07), 0.013)
    return coll


def build_rose():
    coll = bpy.data.collections.new('rose')
    bpy.context.scene.collection.children.link(coll)
    tube(coll, M['leaf'], [(0, 0, 0.0), (0.02, -0.02, 0.5), (0, 0, 0.95)], 0.025)
    ball(coll, M['leaf'], (0.12, -0.04, 0.5), 0.1, (1.4, .4, .7), Quaternion((0, 1, 0), 0.6))
    for i in range(7):
        a = i * 2.4
        r = 0.04 + i * 0.022
        ball(coll, M['rose'], (math.cos(a) * r * .5, math.sin(a) * r * .5 - 0.02, 1.05 + 0.02 * (6 - i) * .3), 0.08 + i * 0.012, (1, .75, .8))
    return coll


# ---- Rendering ----
def render(cam, coll_show, name, centre, size):
    if ONLY and name not in ONLY:
        return None
    for c in bpy.context.scene.collection.children:
        c.hide_render = c is not coll_show
    aim(cam, centre, size[1], size[0])
    s = bpy.context.scene
    s.render.filepath = os.path.join(OUT, name + '.png')
    bpy.ops.render.render(write_still=True)
    print('rendered', name)
    return True


def to_px(cam, p, size):
    s = bpy.context.scene
    v = world_to_camera_view(s, cam, Vector(p))
    return [round(v.x * size[0] * PPU, 1), round((1 - v.y) * size[1] * PPU, 1)]


def main():
    s, cam = setup()
    materials()
    anchors = {'ppu': PPU, 'pics': {}}
    bodyc = (0, 0, FRAME_Z)
    bodies = ['play0', 'play1', 'play2', 'play3', 'situp', 'standup', 'standout']
    for b in bodies:
        coll, head_at = build_body('body-' + b, b)
        aim(cam, bodyc, FRAME[1], FRAME[0])
        anchors['pics']['body-' + b] = {'floor': to_px(cam, (0, 0, 0), FRAME), 'head': to_px(cam, head_at, FRAME)}
        render(cam, coll, 'body-' + b, bodyc, FRAME)
    for name, builder in (('chair', build_chair), ('stand', build_stand), ('sandbag', build_sandbag), ('duck', build_duck), ('rose', build_rose)):
        coll = builder()
        aim(cam, bodyc, FRAME[1], FRAME[0])
        anchors['pics'][name] = {'floor': to_px(cam, (0, 0, 0), FRAME)}
        render(cam, coll, name, bodyc, FRAME)
    hs = (HEAD_FRAME, HEAD_FRAME)
    hc = SEAT_HEAD + Vector((0, 0, 0.12))
    for face in ('calm', 'worried', 'scared', 'happy', 'soggy', 'soot', 'dizzy'):
        coll = build_head('head-' + face, face)
        aim(cam, hc, hs[1], hs[0])
        anchors['pics']['head-' + face] = {'head': to_px(cam, SEAT_HEAD, hs)}
        render(cam, coll, 'head-' + face, hc, hs)
    path = os.path.join(OUT, 'anchors.json')
    try:
        old = json.load(open(path))
        old['pics'].update(anchors['pics'])
        anchors = {**old, 'ppu': PPU, 'pics': old['pics']}
    except Exception:
        pass
    with open(path, 'w') as f:
        json.dump(anchors, f, indent=1)
    print('done')


main()
