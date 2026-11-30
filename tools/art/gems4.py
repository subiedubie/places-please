# The five gems, version 4: chunky cut stones rendered in Blender.
#   blender -b -P tools/art/gems4.py -- <output folder> [gem0 ...]
# Each stone is a thick slab with a short straight side, a sloping crown of a
# few big facets and a flat table on top, every edge softly bevelled, in a
# glossy coated colour. Seen from a little below the top, so the side shows
# and it reads as a solid toy-like jewel rather than a flat drawing.
# Afterwards (run with ordinary Python): py -3.12 tools/art/gems4.py --post <folder>
import sys, os, math

TAU = math.tau

# Darkest -> palest per stone: [side and shade, body, table glow]
COLORS = {
    # v36 (28 Nov. 2026): cut gems again, no white reflections. Following
    # match-3 readability practice the five differ in LIGHTNESS as well as
    # hue and shape: yellow lightest, then green, red, blue, purple darkest.
    # Body colours calibrated so the middle of each finished gem measures
    # as the hex in its comment.
    'gem0': ('#54360a', '#dc8d19', '#efcc98'),   # topaz: yellow (lightest), shows as #ffd21f
    'gem1': ('#4a0e14', '#b31a26', '#e8a0a8'),   # ruby: the Play button's red since v48 (his pick; #f6665b was too pale, darker reds read as blood), shows as #f8263a
    'gem2': ('#08243e', '#125a96', '#94bce0'),   # sapphire: the down-arrow booster's blue since v48 (old #2f6bff looked green-tinted on the iPhone), shows as #258fea
    'gem3': ('#0a2b10', '#1a722b', '#98c0a0'),   # emerald: green, shows as #12c43a
    'gem4': ('#241e33', '#5f4e87', '#b7afc9'),   # amethyst: LAVENDER since v40 (was purple #6c1fd2), shows as #9d7bec
}
# How much a stone glows from inside, and how much its colour is pushed
# afterwards, where it differs from the usual .04 and 1.3.
GLOW = {}
SATURATION = {'gem1': 1.15, 'gem2': 1.0}  # v48: ruby and sapphire matched to the Play button and the down-arrow booster (29 Nov. 2026)


def rounded(pts, r, seg=4):
    out, n = [], len(pts)
    for i, p in enumerate(pts):
        a, b = pts[i - 1], pts[(i + 1) % n]
        da = math.hypot(a[0] - p[0], a[1] - p[1])
        db = math.hypot(b[0] - p[0], b[1] - p[1])
        k = min(r, da * .45, db * .45)
        p1 = (p[0] + (a[0] - p[0]) / da * k, p[1] + (a[1] - p[1]) / da * k)
        p2 = (p[0] + (b[0] - p[0]) / db * k, p[1] + (b[1] - p[1]) / db * k)
        for j in range(seg + 1):
            t = j / seg
            out.append((p1[0] * (1 - t) ** 2 + 2 * p[0] * t * (1 - t) + p2[0] * t * t,
                        p1[1] * (1 - t) ** 2 + 2 * p[1] * t * (1 - t) + p2[1] * t * t))
    return out


def ngon(n, r, rot=0):
    return [(r * math.cos(rot + TAU * i / n), r * math.sin(rot + TAU * i / n)) for i in range(n)]


def heart():
    h = [(0, .5), (.3, .84), (.72, .8), (.92, .42), (.82, -.06), (.44, -.52), (0, -.88)]
    return h + [(-x, y) for x, y in h[-2:0:-1]]


# name: (outline corners, corner rounding, table size, centre of the table)
SHAPES = {
    'gem0': ([(0, .9), (.9, -.66), (-.9, -.66)], .22, .52, (0, -.12)),
    'gem1': (heart(), .08, .55, (0, .02)),
    'gem2': (ngon(12, .88, TAU / 24), .02, .58, (0, 0)),
    'gem3': ([(-.5, -.86), (.5, -.86), (.78, -.58), (.78, .58), (.5, .86), (-.5, .86), (-.78, .58), (-.78, -.58)], .08, .56, (0, 0)),
    'gem4': ([(0, .92), (.74, .2), (.56, -.26), (0, -.92), (-.56, -.26), (-.74, .2)], .1, .5, (0, .06)),
}


def build(name, rig):
    import bpy, bmesh
    corners, r, table, c = SHAPES[name]
    # Facet corners come from the shape's own corners (a few big facets);
    # the rounded outline is used only to soften them.
    ring = rounded(corners, r, 2) if r > .05 else corners
    n = len(ring)
    dark, body, pale = COLORS[name]
    m = rig.mat(body, rough=.55 if NO_SHINE else .06, coat=0 if NO_SHINE else 1)
    i = m.node_tree.nodes['Principled BSDF'].inputs
    i['Coat Roughness'].default_value = .02
    i['Emission Color'].default_value = (*rig.hexrgb(body), 1)
    i['Emission Strength'].default_value = GLOW.get(name, .04)
    i['Specular IOR Level'].default_value = 0 if NO_SHINE else .9
    tab = [(c[0] + (x - c[0]) * table, c[1] + (y - c[1]) * table) for x, y in ring]
    mid = [(c[0] + (x - c[0]) * .86, c[1] + (y - c[1]) * .86) for x, y in ring]
    z0, z1, z2, z3 = -.3, .0, .3, .42
    v = [(x, y, z0) for x, y in [(c[0] + (x - c[0]) * .8, c[1] + (y - c[1]) * .8) for x, y in ring]]  # bottom
    v += [(x, y, z1) for x, y in ring]          # girdle, low
    v += [(x, y, z2 - .12) for x, y in mid]     # crown break
    v += [(x, y, z3) for x, y in tab]           # table
    f = [list(range(n - 1, -1, -1))]
    for k in range(3):
        a, b = k * n, (k + 1) * n
        f += [[a + j, a + (j + 1) % n, b + (j + 1) % n, b + j] for j in range(n)]
    # The table: a very low pyramid of big triangles, in a deeper tone, so it
    # glows dark and light by turns instead of mirroring one flat white.
    v.append((c[0], c[1], z3 + .035))
    top = 4 * n
    f += [[3 * n + j, 3 * n + (j + 1) % n, top] for j in range(n)]
    o = rig.obj(v, f, m, bevel=.035, smooth=False, seg=3)
    o.modifiers['b'].angle_limit = math.radians(12)
    deep = tuple(a * .55 + b * .45 for a, b in zip(rig.hexrgb(body), rig.hexrgb(dark)))
    m2 = rig.mat(deep, rough=.55 if NO_SHINE else .3, coat=0 if NO_SHINE else .6)
    if NO_SHINE:
        m2.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = 0
    i2 = m2.node_tree.nodes['Principled BSDF'].inputs
    i2['Coat Roughness'].default_value = .02
    i2['Emission Strength'].default_value = .35
    o.data.materials.append(m2)
    for p in o.data.polygons[-n:]:
        p.material_index = 1
    # Lean it back a little so the near side shows.
    o.rotation_euler = (math.radians(-16), 0, 0)
    o.location = (0, .05, 0)
    return o


# The pieces are SOLID shapes by default since v34 (his call, 28 Nov. 2026):
# a smooth, domed, satin-gloss shape with no facets and no dark outline.
# Set SOLID = False to get the cut-gem look back. Only the stones listed
# in OUTLINE get the dark outline (the yellow, which needs it on a light
# board).
SOLID = False   # v36: cut gems again (his call), but with no white reflection
NO_SHINE_SKY, NO_SHINE_KEY = .35, 700  # sky strength, extra key light (W)
NO_SHINE = True  # v36: no mirror-like highlights on the cut gems; facets show by light and shade only
OUTLINE = {'gem0'}
SOLID_ROUGH, SOLID_COAT, SOLID_SPEC = .45, .35, .15


def build_solid(name, rig):
    corners, r, _table, c = SHAPES[name]
    ring = rounded(corners, max(r, .12), 6)
    n = len(ring)
    dark, body, pale = COLORS[name]
    # Little broad shine (that greys the colour over); one crisp clear coat
    # for the highlight.
    m = rig.mat(body, rough=SOLID_ROUGH, coat=SOLID_COAT)
    i = m.node_tree.nodes['Principled BSDF'].inputs
    i['Coat Roughness'].default_value = .05
    i['Specular IOR Level'].default_value = SOLID_SPEC
    i['Emission Color'].default_value = (*rig.hexrgb(body), 1)
    i['Emission Strength'].default_value = GLOW.get(name, .04)
    # A pillow: straight low side, then rings stepping in and up to a gently
    # domed top. Smooth shading, so it reads as one solid moulded piece.
    rings = [(.86, -.3), (1.0, -.04), (.97, .12), (.9, .24), (.78, .33), (.6, .39), (.38, .425), (.18, .44)]
    v = []
    for k, z in rings:
        v += [(c[0] + (x - c[0]) * k, c[1] + (y - c[1]) * k, z) for x, y in ring]
    f = [list(range(n - 1, -1, -1))]
    for k in range(len(rings) - 1):
        a, b = k * n, (k + 1) * n
        f += [[a + j, a + (j + 1) % n, b + (j + 1) % n, b + j] for j in range(n)]
    v.append((c[0], c[1], .445))
    top, last = len(v) - 1, (len(rings) - 1) * n
    f += [[last + j, last + (j + 1) % n, top] for j in range(n)]
    o = rig.obj(v, f, m, bevel=.02, smooth=True, seg=2)
    o.rotation_euler = (math.radians(-16), 0, 0)
    o.location = (0, .05, 0)
    return o


def render(out, only):
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import rig, bpy
    for name in SHAPES:
        if only and name not in only:
            continue
        rig.STUDIO = 'plain'  # this script builds its own studio below
        s = rig.reset(1, 1, px=512, samples=160)
        # A studio of soft boxes: a big one top left, a rim from behind
        # right, a low fill; and a sky that is bright above, dark below, so
        # the crown facets show strong light and dark.
        w = s.world.node_tree
        bg = w.nodes['Background']
        tc = w.nodes.new('ShaderNodeTexCoord')
        sep = w.nodes.new('ShaderNodeSeparateXYZ')
        ramp = w.nodes.new('ShaderNodeValToRGB')
        ramp.color_ramp.elements[0].position = .45
        ramp.color_ramp.elements[0].color = (.04, .03, .08, 1)
        ramp.color_ramp.elements[1].position = .6
        ramp.color_ramp.elements[1].color = (2.4, 2.4, 2.6, 1)
        e = ramp.color_ramp.elements.new(.8)
        e.color = (1.6, 1.6, 1.8, 1)
        e = ramp.color_ramp.elements.new(.93)
        e.color = (.05, .04, .1, 1)
        w.links.new(tc.outputs['Generated'], sep.inputs[0])
        w.links.new(sep.outputs['Z'], ramp.inputs['Fac'])
        w.links.new(ramp.outputs['Color'], bg.inputs[0])
        bg.inputs[1].default_value = .9
        rig.area((-2.6, 3.0, 4.5), 2.2, 400)
        rig.area((3.2, 2.6, -.5), 1.4, 260)
        if NO_SHINE and not SOLID:
            # No reflections to show the facets, so the light itself must:
            # a dim sky and one strong key from the top left, so every
            # facet sits at its own shade of the colour.
            bg.inputs[1].default_value = NO_SHINE_SKY
            rig.area((-3.0, 3.4, 3.2), 1.2, NO_SHINE_KEY)
        (build_solid if SOLID else build)(name, rig)
        rig.shoot(os.path.join(out, name + '_raw.png'))


def post(out):
    # Outline in the stone's darkest tone, richer colour, a small shadow,
    # then down to the board's 256 px.
    import numpy as np
    from PIL import Image, ImageFilter
    for name, (dark, body, pale) in COLORS.items():
        p = os.path.join(out, name + '_raw.png')
        if not os.path.exists(p):
            continue
        im = Image.open(p).convert('RGBA')
        a = np.asarray(im, float)
        rgb, al = a[..., :3], a[..., 3:] / 255
        g = rgb @ np.array([.3, .59, .11])
        rgb = g[..., None] + (rgb - g[..., None]) * SATURATION.get(name, 1.3)
        rgb = np.clip(rgb, 0, 255)
        dk = np.array([int(dark[i:i + 2], 16) for i in (1, 3, 5)], float) * .55
        if name in OUTLINE:  # (v36: only the yellow, cut gems too)
            big = np.asarray(Image.fromarray((al[..., 0] * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(13)).filter(ImageFilter.GaussianBlur(1.5)), float)[..., None] / 255
        else:
            big = al  # no outline
        tot = np.maximum(al, big)
        rgb = (rgb * al + dk * (tot - al)) / np.maximum(tot, 1e-4)
        out_im = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), tot * 255]).astype(np.uint8), 'RGBA')
        sh = Image.new('RGBA', out_im.size, (20, 10, 60, 0))
        sh.putalpha(Image.fromarray((np.roll(tot[..., 0], 18, 0) * 110).astype(np.uint8)).filter(ImageFilter.GaussianBlur(10)))
        res = Image.alpha_composite(sh, out_im)
        # a little room round the edge so the outline is not cut off
        canvas = Image.new('RGBA', res.size)
        small = res.resize((int(res.width * .94), int(res.height * .94)), Image.Resampling.LANCZOS)
        canvas.paste(small, ((res.width - small.width) // 2, (res.height - small.height) // 2))
        canvas.resize((256, 256), Image.Resampling.LANCZOS).save(os.path.join(out, name + '.png'))


if __name__ == '__main__':
    if '--post' in sys.argv:
        post(sys.argv[sys.argv.index('--post') + 1])
    else:
        a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
        render(a[0] if a else '.', set(a[1:]))
