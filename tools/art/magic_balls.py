"""Puts the chosen Magic Balls and star into art/powersets.webp (v76).
python magic_balls.py SUPER.png|keep REGULAR.png|keep STAR.png|keep REPO_FOLDER      (needs Pillow)
The star takes the first column (look 'A') of its row; keep = leave that picture as it is."""
import re, sys
from pathlib import Path
from PIL import Image
bright, regular, star, REPO = *sys.argv[1:4], Path(sys.argv[4]); CELL, FILL = 148, 143
def fit(path):
    i = Image.open(path).convert('RGBA'); i = i.crop(i.getbbox()); s = FILL/max(i.size)
    i = i.convert('RGBa').resize((round(i.width*s), round(i.height*s)), Image.LANCZOS).convert('RGBA')
    o = Image.new('RGBA', (CELL, CELL)); o.paste(i, ((CELL-i.width)//2, (CELL-i.height)//2)); return o
rows = re.findall(r"'([a-z-]+)'", re.search(r'rows: \[(.*?)\]', (REPO/'art/powersets.js').read_text()).group(1))
f = REPO/'art/powersets.webp'; sheet = Image.open(f).convert('RGBA')
for path, row in ((bright, 'prism-super'), (regular, 'prism'), (star, 'under')):
    if path != 'keep': sheet.paste(fit(path), (0, rows.index(row)*CELL))
sheet.save(f, quality=95, method=6)
