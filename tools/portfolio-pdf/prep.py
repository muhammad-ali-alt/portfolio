"""Prepares the images for the portfolio PDF into tools/portfolio-pdf/assets (not committed).
Run from the repo root:  python3 tools/portfolio-pdf/prep.py   then   node tools/portfolio-pdf/build.cjs"""
import os, subprocess
from PIL import Image
A = 'tools/portfolio-pdf/assets'; os.makedirs(A, exist_ok=True)
PAPER = (250, 247, 245)
def jpg(src, out, w, q=82):
    im = Image.open(src).convert('RGB'); im.thumbnail((w, w * 3)); im.save(f'{A}/{out}', 'JPEG', quality=q, optimize=True, progressive=True)
def render(src, out, w):  # transparent render flattened onto the page colour
    im = Image.open(src).convert('RGBA'); im = im.crop(im.getbbox()); im.thumbnail((w, w * 3), Image.LANCZOS)
    bg = Image.new('RGB', im.size, PAPER); bg.paste(im, mask=im.split()[3]); bg.save(f'{A}/{out}', 'JPEG', quality=86, optimize=True)
jpg('public/uploads/otv/otv-closeup.jpg', 'otv-closeup.jpg', 1400)
jpg('public/uploads/otv/otv-side.jpg', 'otv-side.jpg', 900)
jpg('public/uploads/otv/otv-front.jpg', 'otv-front.jpg', 900)
render('src/content/projects/robotic-arm/assembly.png', 'arm.jpg', 1000)
for n, f in [('grip', 'cover'), ('actuator', 'actuator'), ('wrist', 'wrist'), ('yoke', 'yoke'), ('shoulder', 'shoulder'), ('upper-arm', 'upper-arm'), ('lower-arm', 'lower-arm'), ('base', 'base')]:
    render(f'src/content/projects/robotic-arm/{f}.png', f'part-{n}.jpg', 420)
render('src/content/projects/egg-holder/cover.png', 'egg-cover.jpg', 1500)
for t in ['0.5', '3.5', '6.5', '9.8']:
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-ss', t, '-i', 'public/uploads/otv/otv-run.mp4', '-frames:v', '1', '-vf', 'scale=640:-1', '-q:v', '4', f'{A}/run-{t}.jpg'], check=True)
subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-ss', '3', '-i', 'public/uploads/otv/otv-index.mp4', '-frames:v', '1', '-vf', 'scale=800:-1', '-q:v', '4', f'{A}/index-frame.jpg'], check=True)
print('assets ready')
