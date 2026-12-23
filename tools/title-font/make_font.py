"""Build the site's title font: League Gothic with small capitals in place of lowercase.

Type "Desktop Robotic Arm" and it shows as large and small capitals, so titles need no special
markup and screen readers still read normal words. League Gothic is SIL OFL 1.1 with no reserved
font name; the license sits next to the output and has to stay there.

    pip install fonttools brotli
    python3 tools/title-font/make_font.py <league-gothic-latin-standard-normal.woff2>

The input comes from the npm package @fontsource-variable/league-gothic (5.3.1 was used).
"""
import sys
from pathlib import Path

from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

NAME = "Ali Works Title"
SCALE = 0.79  # small capital height against a full capital
WIDEN = 1.05  # a little wider, so the small letters do not look thinner than the large ones
OUT = Path(__file__).resolve().parents[2] / "src/assets/fonts/ali-works-title.woff2"

font = instantiateVariableFont(TTFont(sys.argv[1]), {"wdth": 100})
cmap, glyf, hmtx = font.getBestCmap(), font["glyf"], font["hmtx"]
glyphs, made = font.getGlyphSet(), {}

for code, small in cmap.items():
    upper = chr(code).upper()
    if chr(code) == upper or len(upper) != 1 or ord(upper) not in cmap:
        continue
    big = cmap[ord(upper)]
    pen = TTGlyphPen(None)
    # decompose accents so every small capital is one outline
    rec = DecomposingRecordingPen(glyphs)
    glyphs[big].draw(rec)
    rec.replay(TransformPen(pen, (SCALE * WIDEN, 0, 0, SCALE, 0, 0)))
    glyph = pen.glyph()
    made[small] = (glyph, round(hmtx[big][0] * SCALE * WIDEN))

for name, (glyph, width) in made.items():
    glyf[name] = glyph
    glyph.recalcBounds(glyf)
    hmtx[name] = (width, glyph.xMin if glyph.numberOfContours else 0)

# the old kerning and hinting were drawn for lowercase shapes
for table in ("GSUB", "GPOS", "GDEF", "fpgm", "prep", "cvt ", "gasp", "STAT", "HVAR", "MVAR"):
    if table in font:
        del font[table]
for glyph in glyf.glyphs.values():
    if hasattr(glyph, "program"):
        glyph.removeHinting()
for record in font["name"].names:
    if record.nameID in (1, 4, 16):
        record.string = NAME
    elif record.nameID == 6:
        record.string = NAME.replace(" ", "")

assert all(ord(c) in cmap for c in "abcdefghijklmnopqrstuvwxyz"), "input is missing letters"
assert glyf[cmap[ord("a")]].yMax < glyf[cmap[ord("A")]].yMax, "small capitals were not scaled"
font.flavor = "woff2"
OUT.parent.mkdir(parents=True, exist_ok=True)
font.save(OUT)
print(f"{OUT.name}: {len(made)} small capitals, {OUT.stat().st_size / 1024:.0f} KB")
