# How the layers of eggs and foam stack in one carrier (egg holder page, src/scripts/load.ts). Needs numpy: python3 tools/egg-layers.py
# Rings of four upright 57 x 44 mm eggs, 33 mm from the middle like the openings in the plate, each ring turned 45 degrees so it sits between the eggs below.
# The next carrier's plate eggs come 162.6 mm above this one's. Finds the ring heights that leave the same foam at every thinnest spot. All in mm.
import numpy as np
a = np.linspace(0, np.pi, 4001); y = -np.cos(a); P = np.c_[22 / 1.0085 * np.sin(a) * (1 - .13 * y), 28.5 * y]  # the egg's outline, blunt end down
rad = lambda c: np.hypot(P[:, 0], P[:, 1] - c).min()
c = np.arange(-28.4, 28.4, .2); r = np.array([rad(q) for q in c]); ok = (r < c + 28.48) & (r < 28.48 - c)
C = np.linspace(c[ok].min(), c[ok].max(), 81); B = np.array([rad(q) for q in C])  # the egg as a row of balls
def gap(turn, high, low_up, up_up):  # between an egg and the one above it. up is 1 with the pointed end up, -1 with it down
    d = 66 * np.sin(np.radians(turn) / 2)
    return (np.hypot(d, high + up_up * C[None, :] - low_up * C[:, None]) - B[None, :] - B[:, None]).min()
def solve(f, lo, hi):  # where the rising f crosses zero
    for _ in range(40): m = (lo + hi) / 2; lo, hi = (m, hi) if f(m) < 0 else (lo, m)
    return hi
STACK, SIT, RINGS = 162.6, 32, [(45, 1, 1), (45, 1, -1), (0, -1, 1)]  # ring 1 to 2, 2 to 3, 3 to the next carrier's ring 1
rise = lambda foam: [solve(lambda h: gap(t, h, p, q) - foam, 0, 95) for t, p, q in RINGS]
foam = solve(lambda f: sum(rise(f)) - STACK, 0, 30); up = rise(foam)
print('ring heights', [SIT, round(SIT + up[0], 1), round(SIT + up[0] + up[1], 1)], '| foam at its thinnest %.1f' % foam, '| top of ring 3 at %.1f, the rim is at 166.4' % (SIT + up[0] + up[1] + 28.5))
four = 4 * min(solve(lambda h: gap(45, h, 1, 1), 0, 95), sum(solve(lambda h: gap(45, h, q, -q), 0, 95) for q in (1, -1)) / 2)  # every ring nests, the next carrier's too
print('a fourth ring needs %.0f even with no foam, there is %.1f' % (four, STACK), '| five in a ring need to stand %.1f out, the wall allows %.1f' % (22 / np.sin(np.pi / 5), 57.1 - 22))
assert foam > 4 and four > STACK
