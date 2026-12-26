# Makes art/states.webp + art/states.js: the "hit already" pictures of the
# obstacles in another colour, so a hit can be seen at a glance (v96).
# Rule: YELLOW = one ordinary match left. ORANGE = two left.
# The hat box is the exception: its hit picture is SKY BLUE (the owner found
# the gold one ugly and picked this from a sheet of seven, 25 Dec. 2026).
#   py tools/art/states.py
import os, re
from PIL import Image

here = os.path.dirname(os.path.abspath(__file__))
art = os.path.join(here, '..', '..', 'art')
text = open(os.path.join(art, 'atlas.js'), encoding='utf8').read()
frames = {m.group(1): [int(v) for v in m.group(2).split(',')] for m in re.finditer(r"'([a-z0-9-]+)': *\[([0-9, ]+)\]", text)}
atlas = Image.open(os.path.join(art, 'atlas.webp')).convert('RGBA')

# name: (hue 0-255 on PIL's wheel, least saturation, brightness gain)
YELLOW, ORANGE = 33, 20
PLAN = {
    'hatbox-1': (150, -0.85, 1.08),  # sky blue; a negative number = multiply the saturation by it
    'trunk-2': (ORANGE, 190, 1.10),
    'trunk-1': (YELLOW, 170, 1.22),
    'strongbox-1': (YELLOW, 140, 1.25),
}

def recolor(im, hue, sat, gain):
    a = im.getchannel('A')
    h, s, v = im.convert('RGB').convert('HSV').split()
    # Coloured parts take the new hue; near-white and near-black parts
    # (ribbons, shines, outlines) keep theirs.
    px_h, px_s, px_v = h.load(), s.load(), v.load()
    for y in range(im.height):
        for x in range(im.width):
            S, V = px_s[x, y], px_v[x, y]
            if V < 45 or (S < 28 and V > 215):
                continue
            px_h[x, y] = hue
            px_s[x, y] = int(S * -sat) if sat < 0 else (max(S, sat) if V > 70 else S)
            px_v[x, y] = min(255, int(V * gain))
    out = Image.merge('HSV', (h, s, v)).convert('RGB').convert('RGBA')
    out.putalpha(a)
    return out

CELL = 148
sheet = Image.new('RGBA', ((CELL + 2) * len(PLAN), CELL))
out = {}
for i, (name, (hue, sat, gain)) in enumerate(PLAN.items()):
    x, y, w, h = frames[name]
    sheet.paste(recolor(atlas.crop((x, y, x + w, y + h)), hue, sat, gain), (i * (CELL + 2), 0))
    out[name] = [i * (CELL + 2), 0, w, h]
sheet.save(os.path.join(art, 'states.webp'), quality=90, method=6)
with open(os.path.join(art, 'states.js'), 'w', newline='\n') as f:
    f.write('// Made by tools/art/states.py. Name: [x, y, width, height] in states.webp.\nexport const STATE_FRAMES = {\n')
    for k, v in out.items():
        f.write(f"  '{k}': {v},\n")
    f.write('};\n')
prev = Image.new('RGBA', (CELL * 9, CELL), (255, 255, 255, 255))
for i, n in enumerate(['crate-1', 'hatbox-2', 'hatbox-1', 'trunk-3', 'trunk-2', 'trunk-1', 'strongbox-2', 'strongbox-1', 'cashbox-1']):
    if n in out:
        x, y, w, h = out[n]; src = sheet
    else:
        x, y, w, h = frames[n]; src = atlas
    prev.alpha_composite(src.crop((x, y, x + w, y + h)), (i * CELL, 0))
import sys
if len(sys.argv) > 1:
    prev.convert('RGB').save(sys.argv[1])
print(len(out), 'pictures', os.path.getsize(os.path.join(art, 'states.webp')) // 1024, 'KB')
