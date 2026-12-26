# Encore's three scenes (spotlight, roses, royal): ui/games/encore.js.
#   art/encore-bg-<scene>.webp   the background
#   art/encore-<scene>.webp      the chest (closed, open) and the two animals
#                                (two poses); the roses scene has rose and petal
#   art/encore.js                where everything is
#   python tools/art/pack_encore.py <folder with the pieces>
import json
import os
import sys
from PIL import Image

src = sys.argv[1]
art = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art')
SCENES = {
    'spotlight': ('heart', 0.72, ['kitten-lamp', 'kitten-polish'], 0.5),
    'roses': ('classic', 0.6, ['bunny', 'fox'], 0.66),
    'royal': ('jewel', 0.62, ['lion', 'whitecat'], 0.56),
}
WIDE = 1500


def save(im, name, q):
    f = os.path.join(art, name + '.webp')
    im.save(f, quality=q, method=6)
    print(name, im.size, os.path.getsize(f) // 1024, 'KB')


out = {}
for s, (chest, ck, who, wk) in SCENES.items():
    bg = Image.open(os.path.join(src, f'encore-bg-{s}.png')).convert('RGB')
    save(bg.resize((900, 1950), Image.LANCZOS), f'encore-bg-{s}', 80)
    files = {f'chest-{p}': (f'encore-chest-{chest}-{p}', ck) for p in ('closed', 'open')}
    files.update({f'{a}-{p}': (f'encore-{a}-{p}', wk) for a in who for p in ('work', 'cheer')})
    if s == 'roses':
        files.update({'rose': ('encore-rose', 0.25), 'petal': ('encore-petal', 0.16)})
    pics, at = {}, {}
    for n, (file, k) in files.items():
        im = Image.open(os.path.join(src, file + '.png')).convert('RGBA')
        b = im.getchannel('A').point(lambda v: 255 * (v > 12)).getbbox()
        c = im.crop(b)
        pics[n] = (c.resize((round(c.width * k), round(c.height * k)), Image.LANCZOS), b[:2], k)
    x = y = row = 0
    for n in sorted(pics, key=lambda n: -pics[n][0].height):
        q, off, k = pics[n]
        if x + q.width > WIDE:
            x, y, row = 0, y + row + 3, 0
        at[n] = [x, y, *q.size, *off, k]
        x, row = x + q.width + 3, max(row, q.height)
    im = Image.new('RGBA', (WIDE, y + row))
    for n, (q, _, _) in pics.items():
        im.paste(q, tuple(at[n][:2]))
    save(im, f'encore-{s}', 86)
    out[s] = at

with open(os.path.join(art, 'encore.js'), 'w', newline='\n') as f:
    f.write('// Made by tools/art/pack_encore.py. Scene -> piece -> [x, y, w, h] in\n'
            '// art/encore-<scene>.webp, where it starts in its painted picture (1000 x 1200;\n'
            '// the rose and the petal 512 x 512), and how many of its pixels were kept.\n'
            'export const ENCORE = {\n')
    for s, at in out.items():
        f.write(f'  {s}: {{\n')
        for n, v in at.items():
            f.write(f"    '{n}': {json.dumps(v)},\n")
        f.write('  },\n')
    f.write('};\n')
