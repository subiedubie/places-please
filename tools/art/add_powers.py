"""Adds the new power-up and booster pictures to art/powersets.webp, keeping the looks already in it.
python add_powers.py PICTURES_FOLDER REPO_FOLDER      (needs Pillow, numpy)
PICTURES_FOLDER holds one see-through square PNG per picture. One row per piece, one column per choice."""
import re, sys
from pathlib import Path
import numpy as np
from PIL import Image
R, REPO = Path(sys.argv[1]), Path(sys.argv[2]); CELL, FILL = 148, 143
OLD = {'under': ['A', 'B', 'C', 'D', 'Tilt'], 'show': ['A', 'B', 'C', 'D']}      # rows 0 and 1, already packed
NEW = {'under': {'1': ('star-1', 0), '1 tilt': ('star-1', 30), '3': ('star-3', 0), '3 tilt': ('star-3', 30)}, 'show': {},
       'spot-h': {'17': ('missile-17', 0), '19': ('missile-19', 0)}, 'spot-v': {'17': ('missile-17', 90), '19': ('missile-19', 90)},
       'prism': {'22': ('ball-22', 0)}, 'prism-super': {'22': ('ball-22', 0)}, 'drill': {'27': ('drill-27', 0)},
       'stageleft': {'24': ('stageleft-24', 0)}, 'trapdoor': {'25': ('trapdoor-25', 0)}, 'coinflip': {'28': ('coinflip-28', 0)}}
def fit(i, size):
    i = i.crop(i.getbbox()); s = size/max(i.size); i = i.convert('RGBa').resize((round(i.width*s), round(i.height*s)), Image.LANCZOS).convert('RGBA')
    o = Image.new('RGBA', (CELL, CELL)); o.paste(i, ((CELL-i.width)//2, (CELL-i.height)//2)); return o
def picture(row, name, turn):
    i = Image.open(R/(name+'.png')).convert('RGBA'); b = Image.new('RGBA', (i.width*3//2, i.height*3//2)); b.paste(i, (i.width//4, i.height//4))
    b = fit(b.convert('RGBa').rotate(turn, Image.BICUBIC).convert('RGBA'), FILL)
    if row != 'prism-super': return b
    x, y, w, h = map(int, re.search(r"'prism-super': \[(\d+), (\d+), (\d+), (\d+)\]", (REPO/'art/atlas.js').read_text()).groups())   # today's gold rim, with the new ball inside
    rim = Image.open(REPO/'art/atlas.webp').convert('RGBA').crop((x, y, x+w, y+h)); a = np.array(rim); a[a[..., 3] < 100] = 0; l, t, r, d = Image.fromarray(a).getbbox()
    ball = b.resize((round((r-l)*.80),)*2, Image.LANCZOS); rim.alpha_composite(ball, ((l+r-ball.width)//2, (t+d-ball.height)//2)); return rim
old = Image.open(REPO/'art/powersets.webp').convert('RGBA'); names, sheet = {}, Image.new('RGBA', (CELL*9, CELL*len(NEW)))
for r, (row, add) in enumerate(NEW.items()):
    had = OLD.get(row, []); names[{'spot-h': 'spot', 'spot-v': 'spot', 'prism-super': 'prism'}.get(row, row)] = had+list(add)
    if had: sheet.paste(old.crop((0, r*CELL, len(had)*CELL, (r+1)*CELL)), (0, r*CELL))
    for c, (name, turn) in enumerate(add.values(), len(had)): sheet.paste(picture(row, name, turn), (c*CELL, r*CELL))
sheet.save(REPO/'art/powersets.webp', quality=95, method=6)
(REPO/'art/powersets.js').write_text(f"""// Made by tools/art/pack_powersets.py and tools/art/add_powers.py.
// powersets.webp has one row per picture and one column per choice, each
// `cell` pixels square. names: the choices of each piece ('spot' = both
// Missiles, 'prism' = the Magic Ball and its Super form).
export const POWER_SETS = {{ rows: {list(NEW)}, names: {names}, cell: {CELL} }};
""")
