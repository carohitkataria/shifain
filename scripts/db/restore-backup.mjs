#!/usr/bin/env node
/**
 * Restores a backup downloaded from the console (Settings → Database →
 * Download backup), a .json.gz file of MongoDB Extended JSON.
 *
 *   MONGODB_URI="mongodb+srv://..." npm run db:restore -- shifain-backup-2026-12-27-10-00.json.gz
 *
 * By default it only fills collections that are empty, and reports the rest:
 * it never overwrites live data unless asked.
 *   --only=cases,leads   restore just these collections
 *   --replace            empty each restored collection first (asks you to add --yes)
 *   --dry-run            show what would happen, write nothing
 */
import { readFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { BSON, MongoClient } from "mongodb";

/** The collections and documents in a backup file's bytes. */
export function readBackup(bytes) {
  const text = (bytes[0] === 0x1f && bytes[1] === 0x8b ? gunzipSync(bytes) : bytes).toString("utf8");
  const parsed = JSON.parse(text);
  if (parsed?.format !== "shifain-backup" || typeof parsed.collections !== "object") throw new Error("Not a Shifain backup file.");
  const collections = {};
  for (const [name, docs] of Object.entries(parsed.collections)) collections[name] = docs.map((doc) => BSON.EJSON.deserialize(doc, { relaxed: false }));
  return { exportedAt: parsed.exportedAt, database: parsed.database, media: parsed.media, collections };
}

/** Writes a backup into a database; returns one line per collection. */
export async function restoreBackup(db, backup, { only = null, replace = false, dryRun = false } = {}) {
  const lines = [];
  for (const [name, docs] of Object.entries(backup.collections)) {
    if (only && !only.includes(name)) continue;
    const collection = db.collection(name);
    const existing = await collection.countDocuments({});
    if (existing > 0 && !replace) {
      lines.push(`${name}: skipped, it already holds ${existing} (use --replace)`);
      continue;
    }
    if (dryRun) {
      lines.push(`${name}: would ${existing ? `replace ${existing} with` : "restore"} ${docs.length}`);
      continue;
    }
    if (existing) await collection.deleteMany({});
    if (docs.length) await collection.insertMany(docs, { ordered: false });
    lines.push(`${name}: restored ${docs.length}`);
  }
  return lines;
}

async function main() {
  const args = process.argv.slice(2);
  const file = args.find((arg) => !arg.startsWith("--"));
  const flag = (name) => args.includes(`--${name}`);
  const onlyArg = args.find((arg) => arg.startsWith("--only="));
  if (!file || !process.env.MONGODB_URI) {
    console.error("Usage: MONGODB_URI=... npm run db:restore -- <backup.json.gz> [--only=a,b] [--replace --yes] [--dry-run]");
    process.exit(2);
  }
  if (flag("replace") && !flag("yes") && !flag("dry-run")) {
    console.error("--replace empties collections before restoring. Run with --dry-run first, then add --yes.");
    process.exit(2);
  }
  const backup = readBackup(await readFile(file));
  console.log(`Backup of "${backup.database}" from ${backup.exportedAt}${backup.media ? "" : " (without images and report files)"}`);
  const client = new MongoClient(process.env.MONGODB_URI);
  try {
    const db = client.db(process.env.MONGODB_DB || "shifain");
    const lines = await restoreBackup(db, backup, { only: onlyArg ? onlyArg.slice(7).split(",") : null, replace: flag("replace"), dryRun: flag("dry-run") });
    for (const line of lines) console.log(`  ${line}`);
  } finally {
    await client.close();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
