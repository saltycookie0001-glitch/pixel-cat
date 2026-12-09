# helper: zoom crops of redrawn regions. usage: python anim_idle_zoom.py pose x0 y0 x1 y1 zoom cols out frames(comma)
import sys
from PIL import Image
import os; D = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
pose, x0, y0, x1, y1, z, cols, out = sys.argv[1], *map(int, sys.argv[2:7]), int(sys.argv[7]), sys.argv[8]
fr = [int(v) for v in sys.argv[9].split(',')]
w, h = (x1 - x0) * z, (y1 - y0) * z
rows = (len(fr) + cols - 1) // cols
sh = Image.new('RGBA', (cols * (w + 4), rows * (h + 4)), (110, 20, 90, 255))
for i, k in enumerate(fr):
    im = Image.open(D + r'\assets\sprites\anim\%s_%d.png' % (pose, k)).convert('RGBA')
    bg = Image.new('RGBA', im.size, (110, 20, 90, 255)); bg.alpha_composite(im)
    sh.paste(bg.crop((x0, y0, x1, y1)).resize((w, h), Image.NEAREST), ((i % cols) * (w + 4), (i // cols) * (h + 4)))
sh.save(D + '\\tools\\' + out)
