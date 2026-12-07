"""Draws the app icon (the garage of the web app's icon) at 1024 px: default, dark and tinted."""
import sys
from PIL import Image, ImageDraw

S = 4096  # drawn big, then scaled down for smooth edges
out = sys.argv[1]

def garage(draw, color, scale=S / 512):
    w = 30 * scale
    dy = -12
    pts = [(96, 250 + dy), (256, 132 + dy), (416, 250 + dy), (416, 396 + dy), (96, 396 + dy)]
    pts = [(x * scale, y * scale) for x, y in pts]
    for a, b in zip(pts, pts[1:] + pts[:1]):
        draw.line([a, b], fill=color, width=int(w))
    for x, y in pts:
        draw.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=color)
    for y in (262, 306, 350):
        draw.rounded_rectangle([168 * scale, (y + dy) * scale, 344 * scale, (y + 24 + dy) * scale], radius=12 * scale, fill=color)

def make(bg_top, bg_bottom, fg, name, transparent=False):
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0) if transparent else bg_top)
    if not transparent:
        d = ImageDraw.Draw(img)
        for y in range(S):
            t = y / S
            c = tuple(int(bg_top[i] + (bg_bottom[i] - bg_top[i]) * t) for i in range(3)) + (255,)
            d.line([(0, y), (S, y)], fill=c)
    garage(ImageDraw.Draw(img), fg)
    img = img.resize((1024, 1024), Image.LANCZOS)
    if not transparent:
        img = img.convert("RGB")
    img.save(f"{out}/{name}")

make((58, 58, 64, 255), (18, 18, 20, 255), (250, 250, 250, 255), "icon.png")
make((0, 0, 0, 0), (0, 0, 0, 0), (250, 250, 250, 255), "icon-dark.png", transparent=True)
make((0, 0, 0, 0), (0, 0, 0, 0), (220, 220, 220, 255), "icon-tinted.png", transparent=True)
