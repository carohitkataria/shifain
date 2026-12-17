#!/usr/bin/env node
/**
 * Stores Wellmed Hospitals' own pictures the way the console stores an upload
 * (src/lib/media.ts): bytes in `media_assets`, type taken from the file's first
 * bytes, and only the id on the hospital or doctor record.
 *
 *   MONGODB_URI="mongodb+srv://..." node scripts/db/wellmed-media.mjs
 *
 * The hospital, its doctors and their mappings were entered separately and are
 * left alone; this only adds pictures. Every picture comes from the hospital's
 * own site (https://www.wellmedhospitals.co.in/). Ids are fixed, so re-running
 * replaces the same rows rather than adding copies, and a logo, cover or photo
 * someone has since chosen in the console is not overwritten.
 *
 * Not taken, on purpose: the site's building banner (newhtml/images/img/hospital-img.jpg),
 * which looks like another hospital's campus left over from the site's template.
 */
import { MongoClient, Binary } from "mongodb";

const DB_NAME = process.env.MONGODB_DB || "shifain";
const SITE = "https://www.wellmedhospitals.co.in/";
const HOSPITAL_ID = "h-wellmed-hospitals-gurgaon";
const MAX_BYTES = 8 * 1024 * 1024;
const OURS = /^m-wellmed-/;

/** Each picture: where it is on the hospital's site, whose it is, and what it is. */
const PICTURES = [
  { id: "m-wellmed-logo", path: "newhtml/images/logo/logo.png", owner: ["hospital", HOSPITAL_ID], kind: "logo" },
  { id: "m-wellmed-cathlab", path: "assets/images/addedup/cathlab.png", owner: ["hospital", HOSPITAL_ID], kind: "cover" },
  { id: "m-wellmed-gallery-cathlab", path: "assets/images/addedup/cathlab.png", owner: ["hospital", HOSPITAL_ID], kind: "gallery" },
  { id: "m-wellmed-gallery-ot", path: "assets/images/1/ot.png", owner: ["hospital", HOSPITAL_ID], kind: "gallery" },
  { id: "m-wellmed-gallery-labour-room", path: "assets/images/1/labourroom.png", owner: ["hospital", HOSPITAL_ID], kind: "gallery" },
  { id: "m-wellmed-gallery-nicu", path: "assets/images/addedup/nicu.png", owner: ["hospital", HOSPITAL_ID], kind: "gallery" },
  { id: "m-wellmed-gallery-icu", path: "assets/images/1/icu.png", owner: ["hospital", HOSPITAL_ID], kind: "gallery" },
  {
    id: "m-wellmed-dr-ashish-gupta",
    path: "assets/images/1/DrAshishGuptaMBBSMDDMWELLMEDHOSPITALS-Gurugram-HR.jpeg",
    owner: ["doctor", "d-dr-ashish-gupta"],
    kind: "photo",
  },
  { id: "m-wellmed-dr-priyanka-gupta", path: "assets/images/1/dr-priyanka-gupta-5be68cbbd0dbb.jpg", owner: ["doctor", "d-dr-priyanka-gupta"], kind: "photo" },
];

/** The same check as src/lib/upload-guard.ts, for the image types media.ts accepts. */
function imageType(bytes) {
  const starts = (signature) => signature.every((value, index) => bytes[index] === value);
  const ascii = (from, to) => String.fromCharCode(...bytes.subarray(from, to));
  if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (starts([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (ascii(0, 6) === "GIF87a" || ascii(0, 6) === "GIF89a") return "image/gif";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  return null;
}

async function download(path) {
  const response = await fetch(new URL(path, SITE));
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_BYTES) throw new Error(`${path}: ${bytes.byteLength} bytes`);
  const mediaType = imageType(bytes);
  if (!mediaType) throw new Error(`${path}: not a PNG, JPEG, WebP or GIF`);
  return { bytes, mediaType };
}

/** Keeps a picture someone chose in the console; replaces nothing but our own. */
const keepOrOurs = (current, ours) => (current && !OURS.test(current) ? current : ours);

async function main() {
  if (!process.env.MONGODB_URI) throw new Error("Set MONGODB_URI.");
  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  try {
    const db = client.db(DB_NAME);
    const hospital = await db.collection("hospitals").findOne({ _id: HOSPITAL_ID });
    if (!hospital) throw new Error(`${HOSPITAL_ID} is not in the database; enter the hospital first.`);

    const now = new Date().toISOString();
    for (const picture of PICTURES) {
      const { bytes, mediaType } = await download(picture.path);
      await db.collection("media_assets").replaceOne(
        { _id: picture.id },
        {
          ownerType: picture.owner[0],
          ownerId: picture.owner[1],
          kind: picture.kind,
          filename: picture.path.split("/").pop().slice(0, 160),
          mediaType,
          bytes: bytes.byteLength,
          data: new Binary(Buffer.from(bytes)),
          uploadedAt: now,
          sourceUrl: new URL(picture.path, SITE).href,
        },
        { upsert: true },
      );
      console.log(`stored ${picture.id} (${mediaType}, ${bytes.byteLength} bytes)`);
    }

    const media = hospital.media ?? { logoId: null, coverId: null, galleryIds: [], virtualTourUrl: null, videoUrl: null };
    const gallery = PICTURES.filter((picture) => picture.kind === "gallery").map((picture) => picture.id);
    await db.collection("hospitals").updateOne(
      { _id: HOSPITAL_ID },
      {
        $set: {
          media: {
            ...media,
            logoId: keepOrOurs(media.logoId, "m-wellmed-logo"),
            coverId: keepOrOurs(media.coverId, "m-wellmed-cathlab"),
            galleryIds: [...new Set([...(media.galleryIds ?? []), ...gallery])].slice(0, 24),
          },
          "onboarding.updatedAt": now,
        },
      },
    );

    for (const picture of PICTURES.filter((item) => item.kind === "photo")) {
      const doctor = await db.collection("doctors").findOne({ _id: picture.owner[1] }, { projection: { photoId: 1 } });
      if (!doctor) {
        console.warn(`skipped photo for ${picture.owner[1]}: no such doctor`);
        continue;
      }
      await db.collection("doctors").updateOne({ _id: doctor._id }, { $set: { photoId: keepOrOurs(doctor.photoId, picture.id) } });
    }
    console.log("Wellmed pictures linked.");
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error(error.message ?? error);
  process.exit(1);
});
