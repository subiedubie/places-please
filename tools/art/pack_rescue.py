# Packs the Violinist's pictures (tools/art/violinist.py) into their own
# sheet: art/rescue.webp + art/rescue.js (frames and anchor points).
#   py -3.12 tools/art/pack_rescue.py <folder with the PNGs and anchors.json>
# Kept apart from the main atlas (art/atlas.webp) on purpose.
import glob, json, os, sys
from PIL import Image

SCALE = 0.8   # the renders are a little bigger than any phone needs
src = sys.argv[1]
dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art')
A = json.load(open(os.path.join(src, 'anchors.json')))
items = []
for f in sorted(glob.glob(os.path.join(src, '*.png'))):
    name = os.path.splitext(os.path.basename(f))[0]
    if name.startswith('_') or name not in A['pics']:
        continue
    im = Image.open(f).convert('RGBA')
    l, t, r, b = im.getbbox()
    l, t = max(0, l - 2), max(0, t - 2)
    r, b = min(im.width, r + 2), min(im.height, b + 2)
    im = im.crop((l, t, r, b))
    sc = 1.0 if name.startswith('stage-') else SCALE  # (backdrops are not reduced)
    im = im.resize((max(1, round(im.width * sc)), max(1, round(im.height * sc))), Image.Resampling.LANCZOS)
    pts = {k: [round((v[0] - l) * sc, 1), round((v[1] - t) * sc, 1)] for k, v in A['pics'][name].items()}
    items.append((name, im, pts))
items.sort(key=lambda i: (-i[1].height, i[0]))
W = 2048
x = y = row = 0
frames = {}
for name, im, pts in items:
    if x + im.width + 2 > W:
        x, y, row = 0, y + row, 0
    frames[name] = ([x, y, im.width, im.height], pts)
    x += im.width + 2
    row = max(row, im.height + 2)
sheet = Image.new('RGBA', (W, y + row))
for name, im, pts in items:
    sheet.paste(im, tuple(frames[name][0][:2]))
sheet.save(os.path.join(dst, 'rescue.webp'), quality=86, method=6)
with open(os.path.join(dst, 'rescue.js'), 'w', newline='\n') as f:
    f.write('// Made by tools/art/pack_rescue.py from tools/art/violinist.py renders.\n')
    f.write('// Name: { at: [x, y, w, h] in rescue.webp, floor / head: anchor points in the picture }.\n')
    f.write(f"// PPU: picture pixels per Blender unit (she sits about 3 units tall).\nexport const PPU = {A['ppu'] * SCALE};\nexport const RESCUE_FRAMES = {{\n")
    for k, (at, pts) in frames.items():
        f.write(f"  '{k}': {{ at: {at}, " + ', '.join(f'{p}: {v}' for p, v in pts.items()) + ' },\n')
    f.write('};\n')
print(len(items), 'pictures', sheet.size, os.path.getsize(os.path.join(dst, 'rescue.webp')) // 1024, 'KB')
