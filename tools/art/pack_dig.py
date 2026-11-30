# Packs the gem dig's block pictures (tools/art/digblocks.py) into their own
# sheet: art/dig.webp + art/dig.js. Kept apart from the main atlas.
#   py -3.12 tools/art/pack_dig.py <folder with the PNGs>
import glob, os, sys
from PIL import Image

SIZE = 192    # each cell picture, in pixels (a phone draws a cell ~60 px wide x3)
NAMES = [f'block-{i}' for i in range(4)] + [f'crack-{i}' for i in range(4)] + ['hole']
src = sys.argv[1]
dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art')
cols = 3
rows = (len(NAMES) + cols - 1) // cols
sheet = Image.new('RGBA', (cols * (SIZE + 2), rows * (SIZE + 2)))
frames = {}
for k, name in enumerate(NAMES):
    im = Image.open(os.path.join(src, name + '.png')).convert('RGBA').resize((SIZE, SIZE), Image.Resampling.LANCZOS)
    x, y = (k % cols) * (SIZE + 2), (k // cols) * (SIZE + 2)
    sheet.paste(im, (x, y))
    frames[name] = [x, y, SIZE, SIZE]
sheet.save(os.path.join(dst, 'dig.webp'), quality=88, method=6)
with open(os.path.join(dst, 'dig.js'), 'w', newline='\n') as f:
    f.write('// Made by tools/art/pack_dig.py from tools/art/digblocks.py renders.\n')
    f.write('// Name: [x, y, w, h] in dig.webp; each picture is one whole cell.\n')
    f.write('export const DIG_FRAMES = {\n')
    for k, at in frames.items():
        f.write(f"  '{k}': {at},\n")
    f.write('};\n')
print(len(frames), 'pictures', sheet.size, os.path.getsize(os.path.join(dst, 'dig.webp')) // 1024, 'KB')
