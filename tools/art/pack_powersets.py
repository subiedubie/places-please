"""Cuts the chosen star and bomb pictures out of their white background and packs them for the game.
python pack_powersets.py ROUND2_FOLDER REPO_FOLDER      (needs Pillow, numpy, scipy)
One row for stars, one for bombs; one column per choice (A, B, C, D).
The star row has a fifth: 'Tilt', the star from atlas.webp turned an eighth of a turn."""
import re, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as nd
R, REPO = Path(sys.argv[1]), Path(sys.argv[2]); CELL, FILL, WHITE = 148, 143, 232   # FILL: longest side, same as today's pieces
SETS = {'under': ['qwen/game_star_101', 'flux/game_star_102', 'flux/game_star_101', 'qwen/game_star_102'],
        'show': ['flux/game_bomb_102', 'flux/game_bomb_101', 'qwen/game_bomb_100', 'qwen/game_bomb_102']}
NAMES = {'under': ['A', 'B', 'C', 'D', 'Tilt'], 'show': ['A', 'B', 'C', 'D']}
def cut(p):
    i = Image.open(p).convert('RGBA'); a = np.array(i); a[:3] = a[-1:] = 255; a[:, :3] = a[:, -3:] = 255   # Qwen leaves a stray line on the edge
    i = Image.alpha_composite(Image.new('RGBA', i.size, 'white'), Image.fromarray(a)).convert('RGB'); rgb = np.array(i).astype(float)
    lab, _ = nd.label(rgb.min(2) >= WHITE); bg = lab == lab[0, 0]
    obj, n = nd.label(~bg); big = obj == 1 + np.argmax(nd.sum(~bg, obj, range(1, n+1))); 
    top, bot = np.where(big.any(1))[0][[0, -1]]
    if 'bomb' in p.name:                                                        # white seen through the loop of the fuse is background too
        for k in range(1, lab.max()+1):
            m = lab == k
            if m.sum() > 200 and not m[0, 0] and np.where(m)[0].mean() < top+0.25*(bot-top): big &= ~nd.binary_dilation(m, iterations=2)
    solid = nd.binary_erosion(big, iterations=2); alpha = np.clip(nd.gaussian_filter(solid.astype(float), 1.2)*1.0, 0, 1)
    ys, xs = np.where(big); near = nd.distance_transform_edt(~solid, return_indices=True)[1]; rgb = rgb[near[0], near[1]]   # edge color comes from inside, so no white halo
    im = Image.fromarray(np.dstack([rgb, alpha*255]).round().astype('uint8'), 'RGBA').crop((xs.min(), ys.min(), xs.max()+1, ys.max()+1))
    s = FILL/max(im.size); pre = im.convert('RGBa').resize((round(im.width*s), round(im.height*s)), Image.LANCZOS).convert('RGBA')
    c = Image.new('RGBA', (CELL, CELL)); c.paste(pre, ((CELL-pre.width)//2, (CELL-pre.height)//2)); return c
def tilted():
    x, y, w, h = map(int, re.search(r"'under-bare': \[(\d+), (\d+), (\d+), (\d+)\]", (REPO/'art/atlas.js').read_text()).groups())
    i = Image.open(REPO/'art/atlas.webp').convert('RGBA').crop((x, y, x+w, y+h)); a = np.array(i); a[a[..., 3] < 100] = 0   # drop the soft shadow
    c = Image.new('RGBA', (w*2, h*2)); c.paste(Image.fromarray(a), (w//2, h//2)); c = c.convert('RGBa').rotate(45, Image.BICUBIC).convert('RGBA')
    c = c.crop(c.getbbox()); s = 130/max(c.size); c = c.convert('RGBa').resize((round(c.width*s), round(c.height*s)), Image.LANCZOS).convert('RGBA')
    o = Image.new('RGBA', (CELL, CELL)); o.paste(c, ((CELL-c.width)//2, (CELL-c.height)//2)); return o
sheet = Image.new('RGBA', (CELL*5, CELL*2))
for r, ps in enumerate(SETS.values()):
    for c, p in enumerate(ps): sheet.paste(cut(R/(p+'.png')), (c*CELL, r*CELL))
sheet.paste(tilted(), (4*CELL, 0))
sheet.save(REPO/'art/powersets.webp', quality=95, method=6)
(REPO/'art/powersets.js').write_text(f"""// Made by tools/art/pack_powersets.py. powersets.webp has one row per power-up
// and one column per choice, each `cell` pixels square.
export const POWER_SETS = {{ rows: {list(SETS)}, names: {NAMES}, cell: {CELL} }};
""")
