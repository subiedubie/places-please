"""The five pictures of Home's bottom bar -> art/tabs.webp (one row, 200 px cells; shown by ui/home.css).
python pack_tabs.py FOLDER REPO_FOLDER [shop=2 company=3 ...]      (needs Pillow, numpy)
FOLDER holds tab-shop-1.png, tab-playbill-1.png ...; name=N uses version N of that picture.
EXTRA evens out their dark outlines."""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter
R, REPO = Path(sys.argv[1]), Path(sys.argv[2]); pick = dict(a.split('=') for a in sys.argv[3:])
NAMES = ['shop', 'playbill', 'home', 'company', 'help']; CELL = 200; LINE = 4; INK = (43, 24, 62)
EXTRA = {'shop': 2, 'playbill': 1, 'home': 1, 'company': 2, 'help': 3}      # line added round each: most are painted with one already
SIZE = {'shop': .97, 'playbill': .97, 'home': 1, 'company': 1, 'help': 1}      # how much of the cell each fills
sheet = Image.new('RGBA', (CELL*len(NAMES), CELL))
for k, n in enumerate(NAMES):
    i = Image.open(R/f'tab-{n}-{pick.get(n, 1)}.png').convert('RGBA')
    i = i.crop(i.getchannel('A').point(lambda a: 255 if a > 40 else 0).getbbox())
    s = (CELL*SIZE[n]-2*LINE-2)/max(i.size); i = i.convert('RGBa').resize((round(i.width*s), round(i.height*s)), Image.LANCZOS).convert('RGBA')
    c = Image.new('RGBA', (CELL, CELL)); c.paste(i, ((CELL-i.width)//2, CELL-i.height-LINE-1))
    big = c.getchannel('A').resize((CELL*3,)*2, Image.LANCZOS).filter(ImageFilter.MaxFilter(EXTRA[n]*6+1)).filter(ImageFilter.GaussianBlur(2)).resize((CELL,)*2, Image.LANCZOS)
    o = Image.new('RGBA', (CELL, CELL), INK+(0,)); o.putalpha(big); o.alpha_composite(c); sheet.paste(o, (k*CELL, 0))
sheet.save(REPO/'art/tabs.webp', quality=90, method=6); print(sheet.size)
