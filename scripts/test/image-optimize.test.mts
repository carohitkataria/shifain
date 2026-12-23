/**
 * Pictures for patients are shrunk to their preset and stored as WebP; small
 * ones are never enlarged.
 */
import assert from "node:assert/strict";
import sharp from "sharp";
import { IMAGE_PRESETS, optimizeImage } from "../../src/lib/image-optimize.mjs";

const png = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 4, background: { r: 30, g: 120, b: 200, alpha: 1 } } }).png().toBuffer();

// A large PNG cover comes out as a WebP inside the cover box, and much smaller.
{
  const input = await png(4000, 3000);
  const out = await optimizeImage(input, "cover");
  const meta = await sharp(out.body).metadata();
  assert.equal(out.mediaType, "image/webp");
  assert.equal(meta.format, "webp");
  assert.ok(meta.width! <= IMAGE_PRESETS.cover.width && meta.height! <= IMAGE_PRESETS.cover.height);
  assert.equal(meta.width, 1600);
  assert.ok(out.body.byteLength < input.byteLength);
}

// A small logo keeps its size and its transparency.
{
  const input = await sharp({ create: { width: 200, height: 80, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
  const out = await optimizeImage(input, "logo");
  const meta = await sharp(out.body).metadata();
  assert.equal(meta.width, 200);
  assert.equal(meta.height, 80);
  assert.equal(meta.hasAlpha, true);
}

// A portrait photo fits the photo box whichever side is longer.
{
  const out = await optimizeImage(await png(1200, 2400), "photo");
  assert.ok(out.height <= IMAGE_PRESETS.photo.height && out.width <= IMAGE_PRESETS.photo.width);
}

// Only the four picture kinds have presets.
await assert.rejects(optimizeImage(await png(10, 10), "certificate" as never));

console.log("image optimize: WebP, shrunk to preset, never enlarged, transparency kept");
