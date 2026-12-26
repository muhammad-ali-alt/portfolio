// The pixel drawings on the front page: his name, the menu, the contact button, and what each menu picture turns into on the way to its page.
// Everything is drawn dot by dot when the site is built and comes out as a small SVG, so there are no picture files. A dot is 1 unit.
type Paint = (x: number, y: number) => string | undefined;
const DARK = '#1c0f07', EDGE = '#441c06', WOOD = '#f1dcc3', PAPER = '#fbf6ef', CREAM = '#fbf1e6', ORANGE = '#fd8546', DEEP = '#c8540c', PEACH = '#ffc6ab';

/** One path for each color, made of flat runs of dots. */
function paths(w: number, h: number, paint: Paint) {
  const by = new Map<string, string>();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; ) {
    const color = paint(x, y), from = x;
    do x++; while (x < w && paint(x, y) === color);
    if (color) by.set(color, `${by.get(color) ?? ''}M${from} ${y}h${x - from}v1h${from - x}z`);
  }
  return [...by].map(([color, d]) => `<path fill="${color}" d="${d}"/>`).join('');
}
const svg = (w: number, h: number, inside: string, name = '') => `<svg class="px ${name}" viewBox="0 0 ${w} ${h}" style="--w:${w};--h:${h}" shape-rendering="crispEdges" aria-hidden="true">${inside}</svg>`;
const on = (rows: string[], x: number, y: number) => rows[y]?.[x] === '#';

// ── lettering ───────────────────────────────────────────────
const bars = '####..####', full = '##########';
/** Big letters, 18 tall. Only the ones in his name. */
const BIG: Record<string, string[]> = {
  M: [...Array(2).fill('####....####'), ...Array(2).fill('#####..#####'), ...Array(4).fill('############'), ...Array(2).fill('####.##.####'), ...Array(8).fill('####....####')],
  U: [...Array(15).fill(bars), full, '.########.', '..######..'],
  H: [...Array(7).fill(bars), ...Array(4).fill(full), ...Array(7).fill(bars)],
  A: ['..######..', '.########.', full, ...Array(5).fill(bars), ...Array(3).fill(full), ...Array(7).fill(bars)],
  D: ['########..', '#########.', full, ...Array(12).fill(bars), full, '#########.', '########..'],
  L: [...Array(14).fill('####....'), ...Array(4).fill('########')],
  I: Array(18).fill('####'),
};
/** Small letters, 7 tall, for the buttons. */
const SMALL: Record<string, string> = {
  W: '#...# #...# #...# #.#.# #.#.# ##.## #...#', O: '.##. #..# #..# #..# #..# #..# .##.', R: '###. #..# #..# ###. #.#. #..# #..#', K: '#..# #..# #.#. ##.. #.#. #..# #..#',
  C: '.##. #..# #... #... #... #..# .##.', A: '.##. #..# #..# #### #..# #..# #..#', D: '###. #..# #..# #..# #..# #..# ###.', E: '### #.. #.. ##. #.. #.. ###',
  S: '.### #... #... .##. ...# ...# ###.', U: '#..# #..# #..# #..# #..# #..# .##.', M: '#...# ##.## #.#.# #.#.# #...# #...# #...#', B: '###. #..# #..# ###. #..# #..# ###.',
  T: '### .#. .#. .#. .#. .#. .#.', N: '#..# ##.# ##.# #.## #.## #..# #..#', ' ': '.. .. .. .. .. .. ..',
};
/** Letters side by side as rows of dots. */
const line = (glyphs: string[][], gap: number) => glyphs[0].map((_, y) => glyphs.map((g) => g[y]).join('.'.repeat(gap)));
const small = (text: string) => line([...text.toUpperCase()].map((c) => SMALL[c].split(' ')), 1);

/** His name, in two sizes: with light and shade for a wide screen, and plain for a phone. Nothing if it has a letter that is not drawn yet. */
export function name(text: string) {
  const words = text.toUpperCase().split(' ');
  if (words.some((w) => [...w].some((c) => !BIG[c]))) return '';
  const drawn = words.map((w) => line([...w].map((c) => BIG[c]), 2)), rows = line(drawn, 5), split = drawn[0][0].length;
  const at = (k: number): Paint => (x, y) => {
    const has = (x: number, y: number) => on(rows, Math.floor(x / k), Math.floor(y / k)), h = 18 * k;
    if (!has(x, y)) return;
    const [mid, light, dark] = x < split * k ? ['#441c06', '#8d5230', '#260e02'] : ['#cf5a12', '#ff9d68', '#7d3304'];
    if (k === 1) return y > 15 ? dark : has(x, y - 1) ? mid : light;
    if (!has(x, y + 1) || !has(x + 1, y) || y >= h - 3) return dark;
    if (!has(x, y - 1) || !has(x - 1, y)) return light;
    return y >= h - 9 && (x + y) % 2 ? dark : mid;
  };
  return [3, 1].map((k) => svg(rows[0].length * k, 18 * k, paths(rows[0].length * k, 18 * k, at(k)), k === 1 ? 'is-small' : 'is-big')).join('');
}

// ── the menu ────────────────────────────────────────────────
const ICON: Record<string, string[]> = {
  car: ['....##....', '.##.##.##.', '.########.', '..##..##..', '###....###', '###....###', '..##..##..', '.########.', '.##.##.##.', '....##....'],
  drone: ['.......##.', '......####', '.....#.###', '....###.#.', '...###.#..', '..###.#...', '.###.#....', '.##.#.....', '.###......', '##........'],
  jet: ['.######...', '.#....##..', '.#....###.', '.#......#.', '.#.####.#.', '.#......#.', '.#.####.#.', '.#......#.', '.#.###..#.', '.########.'],
  rocket: ['...####...', '..######..', '..######..', '..######..', '...####...', '..........', '..######..', '.########.', '##########', '##########'],
};
const SHADE: Record<string, string[]> = { car: [PEACH, ORANGE, DEEP], drone: [ORANGE, '#d9651f', '#a04303'], jet: [ORANGE, '#d9651f', '#a04303'], rocket: ['#f2742f', DEEP, '#7d3304'] };
/** One button: a diamond 51 dots across with a picture and a word. */
export function button(toy: string, label: string) {
  const [light, mid, dark] = SHADE[toy], word = small(label), left = 25 - Math.floor(word[0].length / 2), far = (x: number, y: number) => Math.abs(x - 25) + Math.abs(y - 25);
  const plate: Paint = (x, y) => { const d = far(x, y); return d > 25 ? undefined : d === 25 ? (y < 25 ? light : dark) : d === 24 ? mid : d === 22 && (x + y) % 2 ? '#3a2010' : '#2a170b'; };
  return svg(51, 51, paths(51, 51, plate) + `<g class="ic">${paths(51, 51, (x, y) => (on(ICON[toy], x - 20, y - 11) ? light : undefined))}</g>` + paths(51, 51, (x, y) => (on(word, x - left, y - 26) ? CREAM : undefined))
    + `<g class="ring">${paths(51, 51, (x, y) => (far(x, y) > 23 && far(x, y) < 26 ? CREAM : undefined))}</g>`);
}
/** The big diamond the four buttons sit on. */
export const plate = svg(121, 121, paths(121, 121, (x, y) => { const d = Math.abs(x - 60) + Math.abs(y - 60); return d > 60 ? undefined : d === 60 ? (y < 60 ? '#6b3413' : '#0f0703') : d === 56 && x % 2 ? '#a04303' : DARK; }), 'st-plate');
/** A flat button with a word on it. */
export function bar(label: string) {
  const word = small(label), w = word[0].length + 12, h = 17;
  return svg(w, h, paths(w, h, (x, y) => ((x % (w - 1) === 0 && y % (h - 1) === 0) ? undefined : on(word, x - 6, y - 4) ? CREAM : x % (w - 1) === 0 || y % (h - 1) === 0 ? '#0f0703' : y === 1 ? '#6b3413' : y > h - 4 ? '#441c06' : '#2a170b')));
}

// ── what a menu picture becomes on the blueprint ────────────
/** Gives a shape a dark outline, light from the top left and shade at the bottom right. */
const solid = (inside: (x: number, y: number) => boolean, [light, mid, dark] = [PEACH, ORANGE, DEEP]): Paint => (x, y) => {
  const edge = (x: number, y: number) => !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
  return !inside(x, y) ? undefined : edge(x, y) ? EDGE : edge(x - 1, y - 1) ? light : edge(x + 1, y + 1) ? dark : mid;
};
const poly = (points: number[][]) => (x: number, y: number) => {
  let odd = false;
  points.forEach(([ax, ay], i) => { const [bx, by] = points.at(i - 1)!; if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd; });
  return odd;
};
const gear = (x: number, y: number) => { const dx = x - 16, dy = y - 16, r = Math.hypot(dx, dy), turn = ((Math.atan2(dy, dx) / (2 * Math.PI)) * 8 + 8.5) % 1; return r > 4.4 && r < (Math.abs(turn - 0.5) < 0.23 ? 16.6 : 12.6); };
const pencil: Paint = (x, y) => { // its tip is the bottom left corner
  const u = (x + 29 - y) / Math.SQRT2, w = (x - 29 + y) / Math.SQRT2, half = Math.min(4.3, 0.4 + u * 0.5);
  if (u < 0 || u > 37 || Math.abs(w) > half) return;
  if (Math.abs(w) > half - 1 || u > 36) return EDGE;
  return u < 4 ? DARK : u < 9 ? WOOD : u < 29 ? (w < -1.2 ? PEACH : w > 1.4 ? DEEP : ORANGE) : u < 32 ? '#b9b3ab' : '#8d3a08';
};
const sheet = poly([[0, 0], [16, 0], [24, 8], [24, 31], [0, 31]]), folded = poly([[12, 0], [24, 12], [24, 31], [0, 31], [0, 12]]);
const page: Paint = (x, y) => { const c = solid(sheet, [PAPER, PAPER, '#d8cbbb'])(x, y); return c === PAPER && x > 3 && x < 20 && y > 11 && y % 4 === 0 ? '#8a7a6b' : c === PAPER && x > 3 && x < 10 && y > 2 && y < 9 ? ORANGE : c; };
const fold: Paint = (x, y) => { const c = solid(folded, [PAPER, PAPER, '#d8cbbb'])(x, y); return c === PAPER && y < 13 ? (y === 12 ? EDGE : '#e6dbcd') : c; };
const wing = poly([[0, 1], [37, 9.5], [12, 13]]), keel = poly([[12, 13], [37, 9.5], [16, 21]]);
const plane: Paint = (x, y) => solid(wing, [PAPER, PAPER, PAPER])(x, y) ?? solid(keel, ['#d8cbbb', '#d8cbbb', '#b9a894'])(x, y);
const card = (x: number, y: number) => x >= 0 && x < 27 && y >= 9 && y < 43, strap: Paint = (x, y) => (y < 11 && (Math.abs(x - 13) === Math.round(5 - y / 2.6) || Math.abs(x - 13) === Math.round(4 - y / 2.6)) ? DEEP : undefined);
const front: Paint = (x, y) => {
  const c = solid(card, [PAPER, PAPER, '#d8cbbb'])(x, y);
  if (c !== PAPER) return c ?? strap(x, y);
  return y < 16 ? ORANGE : y === 16 ? EDGE : Math.hypot(x - 13, y - 22) < 4 ? DEEP : y > 27 && y < 34 && Math.abs(x - 13) < Math.min(8, y - 23) ? EDGE : (y === 37 && x > 4 && x < 22) ? '#8a7a6b' : c;
};
const back: Paint = (x, y) => {
  const c = solid(card, [PAPER, PAPER, '#d8cbbb'])(x, y), r = Math.hypot(x - 13, y - 26);
  if (c !== PAPER) return c ?? strap(x, y);
  return r > 10.6 ? c : r > 8.8 ? DEEP : Math.abs(x - 13) < Math.min(2.5, y - 18) && y < 31 ? PAPER : Math.abs(x - 13) < 5 && y > 27 && y < 32 ? ORANGE : '#123f7c';
};
/** The steps each picture goes through, in order. */
export const props: Record<string, string> = {
  car: svg(33, 33, paths(33, 33, solid(gear))),
  drone: svg(30, 30, paths(30, 30, pencil)),
  jet: svg(24, 31, paths(24, 31, page)) + svg(24, 31, paths(24, 31, fold)) + svg(37, 21, paths(37, 21, (x, y) => plane(36 - x, y))),
  rocket: svg(27, 43, paths(27, 43, front)) + svg(27, 43, paths(27, 43, back)),
};

/** The outlines of the last step of each picture, in dots around its middle with y up. The picture turns into this drawing, and the vehicle unfolds out of it (src/scripts/form.ts). The pencil has none, the lines come out of its tip. */
const ring = (cx: number, cy: number, r: number) => Array.from({ length: 40 }, (_, i) => [cx + r * Math.cos((i * Math.PI) / 20), cy + r * Math.sin((i * Math.PI) / 20)]);
const middle = (w: number, h: number, loops: number[][][]) => loops.map((l) => l.map(([x, y]) => [+(x - w / 2).toFixed(2), +(h / 2 - y).toFixed(2)]));
const teeth = Array.from({ length: 8 }, (_, i) => [[12.6, -0.18], [16.6, -0.18], [16.6, 0.18], [12.6, 0.18], [12.6, 0.39]].map(([r, a]) => [16.5 + r * Math.cos((i * Math.PI) / 4 + a), 16.5 + r * Math.sin((i * Math.PI) / 4 + a)])).flat();
const mirrored = (points: number[][]) => points.map(([x, y]) => [37 - x, y]);
export const outlines: Record<string, number[][][]> = {
  car: middle(33, 33, [teeth, ring(16.5, 16.5, 4.4)]),
  drone: [],
  jet: middle(37, 21, [mirrored([[0, 1], [37, 9.5], [12, 13]]), mirrored([[12, 13], [37, 9.5], [16, 21]])]),
  rocket: middle(27, 43, [[[0, 9], [27, 9], [27, 43], [0, 43]], ring(13.5, 26.5, 9.8), [[13.5, 18], [16, 20.5], [16, 31], [11, 31], [11, 20.5]]]),
};
for (const [toy, [w, h]] of Object.entries({ car: [33, 33], jet: [37, 21], rocket: [27, 43] })) props[toy] += svg(w, h, `<path fill="none" stroke="var(--chalk)" stroke-width="1.5" vector-effect="non-scaling-stroke" shape-rendering="auto" d="${outlines[toy].map((l) => `M${l.map(([x, y]) => `${x + w / 2} ${h / 2 - y}`).join('L')}Z`).join('')}"/>`, 'is-ink');
