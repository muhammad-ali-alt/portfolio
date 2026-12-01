"""Make smaller WebP copies of the photos in public/uploads, next to each original:
photo.jpg -> photo-800.webp and photo-1400.webp (never wider than the original).
The site picks them up automatically (src/lib/responsive.ts). EXIF and GPS are not copied.
Run after adding photos:  python3 tools/images/make-webp.py"""
import os, glob
from PIL import Image, ImageOps
WIDTHS = (800, 1400)
for f in glob.glob('public/uploads/**/*.jpg', recursive=True) + glob.glob('public/uploads/**/*.jpeg', recursive=True):
    base = os.path.splitext(f)[0]
    im = ImageOps.exif_transpose(Image.open(f)).convert('RGB')
    for w in WIDTHS:
        out = f'{base}-{w}.webp'
        if os.path.exists(out) and os.path.getmtime(out) > os.path.getmtime(f): continue
        cw = min(w, im.width)
        im.resize((cw, round(im.height * cw / im.width)), Image.LANCZOS).save(out, 'WEBP', quality=78, method=6)
        print(out, os.path.getsize(out) // 1024, 'KB')
