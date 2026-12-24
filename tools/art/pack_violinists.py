# The three painted violinists who take turns in Save the Violinist:
#   art/violinist-<who>.webp   seven moods of one of them
#   art/violinist-stage-<who>.webp   the place each one plays at
#   art/violinist-props.webp   what floats, hangs and flies
#   art/violinist-arch.webp    the theater arch and curtain that burn (cut out of
#                              art/rescue-stage.webp, so art/rescue-fire.webp fits on it)
#   art/violinist.js           where everything is
#   python tools/art/pack_violinists.py <folder with the pieces>
import json
import os
import sys
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

src = sys.argv[1]
art = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art')
MOODS = ('calm', 'worried', 'scared', 'happy', 'soggy', 'soot', 'dizzy')
CAST = ('ruby', 'cricket', 'cat')
K = 0.42  # pixels kept of the 1100-tall paintings


def get(name):
    a = np.array(Image.open(os.path.join(src, f'violinist-{name}.png')).convert('RGBA')).astype(int)
    a[..., 1] = np.minimum(a[..., 1], np.maximum(a[..., 0], a[..., 2])) if name.startswith('cat') else a[..., 1]
    return a


def box(a, a0=30):
    ys, xs = np.nonzero(a[..., 3] > a0)
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def sheet(pics, to, wide):
    at, x, y, row = {}, 0, 0, 0
    for n in sorted(pics, key=lambda n: -pics[n].height):
        p = pics[n]
        if x + p.width > wide:
            x, y, row = 0, y + row + 3, 0
        at[n] = (x, y)
        x += p.width + 3
        row = max(row, p.height)
    im = Image.new('RGBA', (wide, y + row))
    for n, p in pics.items():
        im.paste(p, at[n])
    im.save(os.path.join(art, to), quality=86, method=6)
    print(to, im.size, os.path.getsize(os.path.join(art, to)) // 1024, 'KB')
    return {n: [*at[n], *pics[n].size] for n in pics}


cast = {}
for who in CAST:
    feet = None
    pics, spots = {}, {}
    for m in MOODS:
        a = get(f'{who}-{m}')
        if m == 'soot':  # no loose smoke puff: the game draws moving smoke
            lab, n = ndimage.label(a[..., 3] > 20)
            size = ndimage.sum(np.ones_like(lab), lab, range(1, n + 1))
            body = int(np.argmax(size)) + 1
            top = np.nonzero((lab == body).any(1))[0].min()
            for i, spot in enumerate(ndimage.find_objects(lab), 1):
                if i != body and spot[0].start < top + 60:
                    a[lab == i] = 0
            if who == 'cat':  # its puff touches the fur: gone above the ears
                a[:430, :, 3] = 0
        b = box(a)
        if feet is None or who == 'cricket':  # the feet are at one place in every mood (not the cricket's)
            row = np.nonzero((a[b[3] - 40:b[3], :, 3] > 200).any(0))[0]
            feet = (row.min() + row.max()) / 2 / a.shape[1]
            tall = b[3] - b[1] if m == 'calm' else tall
        im = Image.fromarray(a.astype('uint8')).crop(b)
        pics[m] = im.resize((round(im.width * K), round(im.height * K)), Image.LANCZOS)
        spots[m] = [round((feet * a.shape[1] - b[0]) * K, 1), pics[m].height]
    at = sheet(pics, f'violinist-{who}.webp', 1700)
    cast[who] = {'tall': round(tall * K), 'moods': {m: {'at': at[m], 'floor': spots[m]} for m in MOODS}}
    st = Image.open(os.path.join(src, f'violinist-stage-{who}.png')).convert('RGB')
    if who == 'cricket':  # (a dark line along its top edge)
        st = st.crop((0, 8, st.width, st.height))
    st.resize((1200, 960), Image.LANCZOS).save(os.path.join(art, f'violinist-stage-{who}.webp'), quality=82, method=6)

props = {}
for n, tall in (('drums', 480), ('boat', 260), ('duck', 150), ('paperboat', 150), ('swan', 200), ('sandbag', 300), ('rose', 170), ('bucket', 200)):
    if not os.path.exists(os.path.join(src, f'violinist-{n}.png')):
        print('missing', n)
        continue
    a = get(n)
    im = Image.fromarray(a.astype('uint8')).crop(box(a))
    k = tall / im.height
    props[n] = im.resize((round(im.width * k), tall), Image.LANCZOS)
if 'drums' in props:  # one drum of the stack: they stand on a row of three
    d = props.pop('drums')
    props['drum'] = d.crop((0, 0, d.width, round(d.height * 0.418)))
props = sheet(props, 'violinist-props.webp', 1000) if props else {}

# The arch: the old stage without its backcloth, floor and pit.
s = np.array(Image.open(os.path.join(art, 'rescue-stage.webp')).convert('RGBA')).astype(int)
r, g, b = s[..., 0], s[..., 1], s[..., 2]
cool = b > r - 12
seed = np.zeros(cool.shape, bool)
lab, n = ndimage.label(cool[:476])
hole = np.zeros(cool.shape, bool)
hole[:476] = lab == lab[330, 624]
hole = ndimage.binary_fill_holes(ndimage.binary_closing(hole, iterations=6))
hole = ndimage.binary_dilation(hole, iterations=2)
keep = ~hole
keep[476:, 300:950] = False
keep[504:, 195:1055] = False
keep[536:] = False
# (below the backcloth only what stands beside the opening stays)
m = Image.fromarray((keep * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(1.2))
s[..., 3] = np.array(m)
Image.fromarray(s.astype('uint8')).save(os.path.join(art, 'violinist-arch.webp'), quality=86, method=6)

with open(os.path.join(art, 'violinist.js'), 'w', newline='\n') as f:
    f.write('// Made by tools/art/pack_violinists.py. For each violinist: how tall (standing) the\n// picture is, and each mood: at = [x, y, w, h] in art/violinist-<who>.webp,\n// floor = the point between the feet, inside that picture.\nexport const VIOLINISTS = {\n')
    for who, c in cast.items():
        f.write(f"  {who}: {{ tall: {c['tall']}, moods: {{\n")
        for m, v in c['moods'].items():
            f.write(f"    {m}: {{ at: {json.dumps(v['at'])}, floor: {json.dumps(v['floor'])} }},\n")
        f.write('  } },\n')
    f.write('};\n// [x, y, w, h] of each picture in art/violinist-props.webp.\nexport const PROPS = {\n')
    for n, v in props.items():
        f.write(f'  {n}: {json.dumps(v)},\n')
    f.write('};\n')
