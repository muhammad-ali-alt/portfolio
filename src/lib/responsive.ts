// Photos uploaded to public/uploads stay as the original JPG (the CMS points at it), and
// tools/images/make-webp.py puts smaller WebP copies beside them: photo-800.webp and
// photo-1400.webp. This adds those as a srcset when they exist, plus the true width and
// height so the page does not jump while they load. A photo without copies just works as before.
import { existsSync } from 'node:fs';
import sharp from 'sharp';

export async function photo(src: string | undefined, sizes = '100vw') {
  if (!src || !src.startsWith('/uploads/') || !/\.jpe?g$/i.test(src)) return { src };
  const file = `public${src}`;
  if (!existsSync(file)) return { src };
  const { width, height } = await sharp(file).metadata();
  const base = src.replace(/\.jpe?g$/i, '');
  const copies = [800, 1400].filter((w) => existsSync(`public${base}-${w}.webp`) && (width ?? 0) >= w * 0.5);
  return {
    src, width, height,
    ...(copies.length ? { srcset: copies.map((w) => `${base}-${w}.webp ${Math.min(w, width ?? w)}w`).join(', '), sizes } : {}),
  };
}
