# Generates the pixel-art icon (SVG + PNGs) from one 16x16 grid.
from PIL import Image
GRID = [
"................",
"..DDDDDDDDDDDD..",
".DCCCCCCCCCCCCD.",
".DCWWWWWWWWWWCD.",
".DCWAAWAAWAAWCD.",
".DCWWWWWWWWWWCD.",
".DCCCCCCCCCCCCD.",
".DGGGGGGGGGGGGD.",
".DCCCCCCCCCCCCD.",
".DCACCCCCCCCACD.",
".DCCCCCCCCCCCCD.",
"..DDDDDDDDDDDD..",
"..KKK......KKK..",
"..KKK......KKK..",
"................",
"................",
]
PAL = {'.':'#000080','C':'#C0C0C0','D':'#808080','W':'#121212','G':'#009A44','A':'#FF9900','K':'#000000'}
assert all(len(r)==16 for r in GRID) and len(GRID)==16
rects = ''.join(f'<rect x="{x}" y="{y}" width="1" height="1" fill="{PAL[c]}"/>' for y,r in enumerate(GRID) for x,c in enumerate(r))
open('public/icon.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">{rects}</svg>\n')
base = Image.new('RGB',(16,16))
for y,r in enumerate(GRID):
    for x,c in enumerate(r):
        base.putpixel((x,y), tuple(int(PAL[c][i:i+2],16) for i in (1,3,5)))
for name,size in [('icon-192',192),('icon-512',512),('apple-touch-icon',180)]:
    base.resize((size,size),Image.NEAREST).save(f'public/{name}.png')
# maskable: shrink art into the safe zone on a navy field
m = Image.new('RGB',(512,512),(0,0,128))
m.paste(base.resize((384,384),Image.NEAREST),(64,64))
m.save('public/icon-maskable-512.png')
