# The Call Sheet's three scenes (owl, board, mirror): ui/games/callsheet.js.
#   art/callsheet-bg-<scene>.webp   the background
#   art/callsheet.webp              boards, animals (two poses), stamp, trophy
#   art/callsheet.js                where everything is
#   python tools/art/pack_callsheet.py <folder with the pieces> <win-trophy.png>
import json
import os
import sys
from PIL import Image

src, trophy = sys.argv[1:3]
art = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art')
# name in the game: (file, pixels kept)
PIECES = {
    'board-owl': ('callsheet-clipboard', 0.8), 'board-board': ('callsheet-corkboard', 0.8), 'board-mirror': ('callsheet-mirror', 0.8),
    'stamp': ('callsheet-stamp', 0.5),
}
for a, k in (('owl', 0.62), ('kitten', 0.52), ('puppy', 0.52), ('mouse', 0.56)):
    PIECES[f'{a}-work'] = (f'callsheet-{a}-wait', k)
    PIECES[f'{a}-cheer'] = (f'callsheet-{a}-cheer', k)


def save(im, name, q):
    f = os.path.join(art, name + '.webp')
    im.save(f, quality=q, method=6)
    print(name, im.size, os.path.getsize(f) // 1024, 'KB')


for s in ('owl', 'board', 'mirror'):
    im = Image.open(os.path.join(src, f'callsheet-bg-{s}.png')).convert('RGB')
    save(im.resize((900, 1950), Image.LANCZOS), f'callsheet-bg-{s}', 80)

pics, keep, off, full = {}, {}, {}, {}
for n, (file, k) in [*PIECES.items(), ('trophy', (None, 0.22))]:
    im = Image.open(os.path.join(src, file + '.png') if file else trophy).convert('RGBA')
    b = im.getchannel('A').point(lambda v: 255 * (v > 12)).getbbox()
    c = im.crop(b)
    pics[n] = c.resize((round(c.width * k), round(c.height * k)), Image.LANCZOS)
    keep[n], off[n] = k, b[:2]
    full[n.removesuffix('-work').removesuffix('-cheer')] = im.size
at, x, y, row, wide = {}, 0, 0, 0, 1700
for n in sorted(pics, key=lambda n: -pics[n].height):
    q = pics[n]
    if x + q.width > wide:
        x, y, row = 0, y + row + 3, 0
    at[n] = [x, y, *q.size, *off[n]]
    x, row = x + q.width + 3, max(row, q.height)
im = Image.new('RGBA', (wide, y + row))
for n, q in pics.items():
    im.paste(q, tuple(at[n][:2]))
save(im, 'callsheet', 86)

with open(os.path.join(art, 'callsheet.js'), 'w', newline='\n') as f:
    f.write('// Made by tools/art/pack_callsheet.py. at = [x, y, w, h] in art/callsheet.webp,\n'
            '// then where that piece starts in its painted picture; keep = pixels kept;\n'
            '// full = the size of the painted picture.\n'
            'export const CALLSHEET = {\n  at: {\n')
    for n, v in at.items():
        f.write(f"    '{n}': {json.dumps(v)},\n")
    f.write(f'  }},\n  keep: {json.dumps(keep)},\n  full: {json.dumps(full)},\n}};\n')
