// ─────────────────────────────────────────────────────────────
// PROJECT VIEWERS
// Decides how each project is presented and prepares the data its
// viewers need. Content lives in the project's front matter; the
// viewer components in src/components/viewers only draw it.
//
//   assembly   clickable 3D assembly (model + parts with `node` + a parts file)
//   model      one 3D model
//   compare    several 3D models in a carousel (iterations, variants, parts)
//   annotated  the cover image with callout markers (`hotspots`)
//   stages     a process stepped through in order (`stages`)
//   software   screens, code snippets and a demo link
//   data       charts (`charts`)
//   image      the cover image
//
// `viewer: auto` picks the first one the project can fill, in that order.
// Whatever is not the main view is still shown lower on the page.
// ─────────────────────────────────────────────────────────────
import { getImage } from 'astro:assets';
import type { CollectionEntry } from 'astro:content';
import { md } from './markdown';
import { fmtDay } from './content';

type Project = CollectionEntry<'projects'>;
type Data = Project['data'];
export type ViewerKind = 'assembly' | 'model' | 'compare' | 'annotated' | 'stages' | 'software' | 'data' | 'image';
const ORDER: ViewerKind[] = ['assembly', 'model', 'compare', 'annotated', 'stages', 'software', 'data', 'image'];
// these can also appear lower on the page when they are not the main view
const EXTRAS: ViewerKind[] = ['annotated', 'model', 'stages', 'software', 'data'];

export const VIEWER_LABEL: Record<ViewerKind, string> = {
  assembly: '3D assembly', model: '3D model', compare: '3D comparison', annotated: 'Photo callouts',
  stages: 'Walkthrough', software: 'Software', data: 'Data', image: 'Image',
};

// Part positions for clickable assemblies: src/data/model-parts/<assembly file name>.json
type Layout = { bounds: { min: number[]; max: number[] }; parts: Record<string, { node: string; center: [number, number, number] }[]> };
const layouts = import.meta.glob<Layout>('../data/model-parts/*.json', { eager: true, import: 'default' });
// Joints for posing an assembly: src/data/model-joints/<assembly file name>.json (made by tools/arm-joints)
type JointFile = { joints: any[]; jaws: any[] };
const jointFiles = import.meta.glob<JointFile>('../data/model-joints/*.json', { eager: true, import: 'default' });
const jointsFor = (model?: string) => model ? jointFiles[`../data/model-joints/${model.split('/').pop()!.replace(/\.(glb|gltf)$/i, '')}.json`] : undefined;
const layoutFor = (model?: string) => model ? layouts[`../data/model-parts/${model.split('/').pop()!.replace(/\.(glb|gltf)$/i, '')}.json`] : undefined;

function available(d: Data): Record<ViewerKind, boolean> {
  const layout = layoutFor(d.model);
  return {
    assembly: !!layout && d.models.some((m) => m.node && layout.parts[m.node]),
    model: !!d.model,
    compare: d.models.length > 0,
    annotated: d.hotspots.length > 0 && !!(d.hotspotsImage || d.cover),
    stages: d.stages.length > 0,
    software: d.screens.length + d.snippets.length > 0,
    data: d.charts.length > 0,
    image: !!d.cover,
  };
}

/** The main view and the extra explorers, without loading anything (cheap, for lists). */
export function plan(d: Data) {
  const has = available(d);
  // photos first: a build photo with callouts beats a render, so it leads when there is one
  // (a clickable assembly still leads; it is the real CAD to explore)
  const photoFirst = d.viewer === 'auto' && !!d.hotspotsImage && has.annotated && !has.assembly;
  const hero = d.viewer !== 'auto' && has[d.viewer] ? d.viewer : photoFirst ? 'annotated' : ORDER.find((k) => has[k]) ?? null;
  // the 3D model only moves down here when a build photo took the lead
  const extras = EXTRAS.filter((k) => has[k] && k !== hero && (k !== 'model' || (photoFirst && hero === 'annotated')));
  // the parts carousel stays under a single 3D model; a clickable assembly already
  // shows every part (list, panel, isolated 3D view), so it gets no carousel
  const carousel = has.compare && hero !== 'compare' && hero !== 'assembly';
  return { hero, extras, carousel, has };
}

const src = async (x: unknown, width = 1400) =>
  !x ? undefined : typeof x === 'string' ? x : (await getImage({ src: x as any, width, format: 'webp' })).src;

/** Everything the viewers need, with images resolved and markdown rendered. */
export async function prepare(project: Project) {
  const d = project.data;
  const p = plan(d);
  const layout = layoutFor(d.model);
  const assembly = p.has.assembly && layout ? {
    center: layout.bounds.min.map((v, k) => (v + layout.bounds.max[k]) / 2) as [number, number, number],
    parts: await Promise.all(d.models.filter((m) => m.node && layout.parts[m.node]).map(async (m) => ({
      key: m.node!, label: m.label, src: m.src, position: layout.parts[m.node!][0].center, nodes: layout.parts[m.node!],
      role: m.role, design: m.design, note: m.note, volume: m.volume, material: m.material, orbit: m.orbit, orientation: m.orientation,
      image: await src(m.image, 480),
    }))),
    joints: jointsFor(d.model)?.joints ?? [],
    jaws: jointsFor(d.model)?.jaws ?? [],
    // a build log drives the viewer: each step lists the parts that existed by then
    build: d.revisionKind === 'build' ? d.revisions.map((r, i) => ({
      n: i + 1, date: fmtDay(r.date), note: r.note,
      keys: d.models.filter((m) => m.node && r.note.toLowerCase().startsWith(m.label.toLowerCase())).map((m) => m.node!),
    })) : [],
  } : null;
  return {
    ...p,
    assembly,
    cover: await src(d.cover),
    calloutImage: d.hotspotsImage ?? (await src(d.cover)),
    hotspots: await Promise.all(d.hotspots.map(async (h) => ({ x: h.x, y: h.y, label: h.label, html: md(h.body), image: await src(h.image, 600) }))),
    stages: await Promise.all(d.stages.map(async (s) => ({ title: s.title, caption: s.caption, html: md(s.body), image: await src(s.image) }))),
    screens: await Promise.all(d.screens.map(async (s) => ({ title: s.title, html: md(s.body), image: await src(s.image) }))),
    snippets: d.snippets,
    charts: d.charts,
  };
}

export const EXPLORE_TITLES = { annotated: 'Callouts', model: '3D model', stages: 'Walkthrough', software: 'Software', data: 'Data' } as const;

/** Headings the case study and explorers add to the page's Sections list. */
export function pageHeadings(d: Data) {
  const p = plan(d);
  return [
    d.overview && { slug: 'c-overview', text: 'Overview' },
    (d.role || d.contributions.length) && { slug: 'c-role', text: 'My role' },
    d.learned.length && { slug: 'c-learned', text: 'What I learned' },
    d.challenges.length && { slug: 'c-challenges', text: 'Challenges' },
    ...p.extras.map((k) => ({ slug: `x-${k}`, text: EXPLORE_TITLES[k as keyof typeof EXPLORE_TITLES] })),
  ].filter(Boolean) as { slug: string; text: string }[];
}
