#!/usr/bin/env node
/**
 * Downloads every picture in scripts/db/media/manifest.json from its source and
 * writes the optimized WebP (src/lib/image-optimize.mjs) next to the manifest.
 * Needs no database; review the files, then store them with hospital-media.mjs.
 *
 *   node scripts/db/prepare-media.mjs            # only files not yet prepared
 *   node scripts/db/prepare-media.mjs --force    # all of them again
 */
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { optimizeImage } from "../../src/lib/image-optimize.mjs";

const DIR = path.join(process.cwd(), "scripts", "db", "media");
const FORCE = process.argv.includes("--force");
const MAX_DOWNLOAD = 40 * 1024 * 1024;

const exists = (file) => stat(file).then(() => true, () => false);

async function main() {
  const { items } = JSON.parse(await readFile(path.join(DIR, "manifest.json"), "utf8"));
  let before = 0;
  let after = 0;
  for (const item of items) {
    const target = path.join(DIR, item.file);
    if (!FORCE && (await exists(target))) continue;
    const response = await fetch(item.url, { headers: { "User-Agent": "ShifainCatalogue/1.0 (https://shifain.com)" } });
    if (!response.ok) throw new Error(`${item.url}: HTTP ${response.status}`);
    const input = new Uint8Array(await response.arrayBuffer());
    if (input.byteLength === 0 || input.byteLength > MAX_DOWNLOAD) throw new Error(`${item.url}: ${input.byteLength} bytes`);
    const { body, width, height } = await optimizeImage(input, item.kind);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, body);
    before += input.byteLength;
    after += body.byteLength;
    console.log(`${item.file}: ${Math.round(input.byteLength / 1024)} KB → ${Math.round(body.byteLength / 1024)} KB, ${width}×${height}`);
  }
  if (before) console.log(`Total ${Math.round(before / 1024)} KB → ${Math.round(after / 1024)} KB`);
}

main().catch((error) => {
  console.error(error.message ?? error);
  process.exit(1);
});
