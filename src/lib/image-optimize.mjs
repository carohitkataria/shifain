/**
 * Pictures shown to patients are re-encoded before they are stored: WebP, no
 * larger than the page ever shows them, metadata stripped. A 900 KB PNG from a
 * hospital's site becomes a 60–150 KB WebP that looks the same on screen.
 *
 * Plain JavaScript so the console (src/lib/media.ts) and the import scripts
 * (scripts/db) use one set of sizes.
 */
import sharp from "sharp";

/**
 * Per kind: the largest box the picture is shrunk to fit (never enlarged) and
 * the WebP quality. Sizes are about twice what the pages display, for sharp
 * phone and retina screens.
 */
export const IMAGE_PRESETS = {
  // Shown in a 56 px tile and on the console; wide logos need the width.
  logo: { width: 480, height: 240, quality: 90 },
  // The hospital page's hero, about half the page wide on a desktop.
  cover: { width: 1600, height: 1200, quality: 78 },
  // Gallery tiles, opened no larger than this.
  gallery: { width: 1280, height: 960, quality: 76 },
  // Doctor portraits are shown at 96 px.
  photo: { width: 480, height: 600, quality: 80 },
};

export const OPTIMIZED_TYPE = "image/webp";

/**
 * Re-encodes one picture for its use. Returns the original bytes when they are
 * already a WebP within the size and the re-encode would not be smaller.
 */
export async function optimizeImage(input, kind) {
  const preset = IMAGE_PRESETS[kind];
  if (!preset) throw new Error(`No image preset for "${kind}"`);
  const source = sharp(input, { failOn: "error", animated: false, limitInputPixels: 120_000_000 });
  const meta = await source.metadata();
  const { data, info } = await source
    .rotate()
    .resize({ width: preset.width, height: preset.height, fit: "inside", withoutEnlargement: true })
    .webp({ quality: preset.quality, alphaQuality: 90, effort: 5, smartSubsample: true })
    .toBuffer({ resolveWithObject: true });

  const fits = (meta.width ?? Infinity) <= preset.width && (meta.height ?? Infinity) <= preset.height;
  if (fits && meta.format === "webp" && input.byteLength <= data.byteLength) {
    return { body: Buffer.from(input), mediaType: OPTIMIZED_TYPE, width: meta.width, height: meta.height };
  }
  return { body: data, mediaType: OPTIMIZED_TYPE, width: info.width, height: info.height };
}
