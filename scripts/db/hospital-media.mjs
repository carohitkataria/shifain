#!/usr/bin/env node
/**
 * Stores the pictures prepared by prepare-media.mjs (scripts/db/media) in
 * `media_assets`, the way a console upload is stored, and links them to their
 * hospital or doctor. Needs only the database: the files are already optimized.
 *
 *   MONGODB_URI="mongodb+srv://..." node scripts/db/hospital-media.mjs
 *   MONGODB_URI="..." node scripts/db/hospital-media.mjs --dry-run
 *
 * Ids come from the file's bytes, so re-running stores nothing twice. A logo,
 * cover or doctor photo someone chose in the console is kept; gallery pictures
 * are added after the ones already there, up to the console's limit of 24.
 */
import crypto from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { Binary, MongoClient } from "mongodb";

const DB_NAME = process.env.MONGODB_DB || "shifain";
const DIR = path.join(process.cwd(), "scripts", "db", "media");
const DRY = process.argv.includes("--dry-run");
const MAX_GALLERY = 24;
const OURS = /^m-src-/;

const isWebp = (bytes) => String.fromCharCode(...bytes.subarray(0, 4)) === "RIFF" && String.fromCharCode(...bytes.subarray(8, 12)) === "WEBP";
/** Keeps what someone chose in the console; replaces only a picture this script put there. */
const keepOrOurs = (current, ours) => (current && !OURS.test(current) ? current : ours);

async function main() {
  if (!process.env.MONGODB_URI) throw new Error("Set MONGODB_URI.");
  const { items } = JSON.parse(await readFile(path.join(DIR, "manifest.json"), "utf8"));

  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  try {
    const db = client.db(DB_NAME);
    const assets = db.collection("media_assets");
    const now = new Date().toISOString();
    /** ownerId -> { logo, cover, gallery[], photo } */
    const byOwner = new Map();

    for (const item of items) {
      const body = await readFile(path.join(DIR, item.file));
      if (!isWebp(body)) throw new Error(`${item.file} is not a WebP; run prepare-media.mjs first.`);
      const id = `m-src-${crypto.createHash("sha256").update(body).digest("hex").slice(0, 20)}`;
      const owner = await db.collection(item.owner === "doctor" ? "doctors" : "hospitals").findOne({ _id: item.ownerId }, { projection: { _id: 1 } });
      if (!owner) {
        console.warn(`skipped ${item.file}: no ${item.owner} ${item.ownerId}`);
        continue;
      }
      if (!DRY) {
        await assets.updateOne(
          { _id: id },
          {
            $set: {
              ownerType: item.owner,
              ownerId: item.ownerId,
              kind: item.kind,
              filename: path.basename(item.file),
              mediaType: "image/webp",
              bytes: body.byteLength,
              data: new Binary(body),
              source: { page: item.page, url: item.url, credit: item.credit ?? null, license: item.license ?? null },
            },
            $setOnInsert: { uploadedAt: now },
          },
          { upsert: true },
        );
      }
      const entry = byOwner.get(item.ownerId) ?? { owner: item.owner, gallery: [] };
      if (item.kind === "gallery") entry.gallery.push(id);
      else entry[item.kind] = id;
      byOwner.set(item.ownerId, entry);
      console.log(`${DRY ? "would store" : "stored"} ${item.file} as ${id} (${Math.round(body.byteLength / 1024)} KB)`);
    }

    for (const [ownerId, entry] of byOwner) {
      if (entry.owner === "doctor") {
        const doctor = await db.collection("doctors").findOne({ _id: ownerId }, { projection: { photoId: 1 } });
        const photoId = keepOrOurs(doctor.photoId, entry.photo ?? null);
        if (!DRY) await db.collection("doctors").updateOne({ _id: ownerId }, { $set: { photoId } });
        console.log(`${ownerId}: photo ${photoId}`);
        continue;
      }
      const hospital = await db.collection("hospitals").findOne({ _id: ownerId }, { projection: { media: 1 } });
      const media = hospital.media ?? { logoId: null, coverId: null, galleryIds: [], virtualTourUrl: null, videoUrl: null };
      const next = {
        ...media,
        logoId: entry.logo ? keepOrOurs(media.logoId, entry.logo) : media.logoId ?? null,
        coverId: entry.cover ? keepOrOurs(media.coverId, entry.cover) : media.coverId ?? null,
        galleryIds: [...new Set([...(media.galleryIds ?? []), ...entry.gallery])].slice(0, MAX_GALLERY),
      };
      if (!DRY) await db.collection("hospitals").updateOne({ _id: ownerId }, { $set: { media: next } });
      console.log(`${ownerId}: logo ${next.logoId ?? "-"}, cover ${next.coverId ?? "-"}, ${next.galleryIds.length} in gallery`);
    }
    console.log(DRY ? "Dry run: nothing written." : "Pictures linked.");
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error(error.message ?? error);
  process.exit(1);
});
