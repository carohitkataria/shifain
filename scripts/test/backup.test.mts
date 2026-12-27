/**
 * A console backup restores: dates, binary files and ids come back as they
 * were, empty collections are filled, live ones are left alone unless asked.
 */
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { BSON } from "mongodb";
const { resetFakeDb, fakeCollection, getDb } = await import("./fakes/db.mts");
// @ts-expect-error plain ESM script without types
const { readBackup, restoreBackup } = await import("../db/restore-backup.mjs");
const { backupText } = await import("../../src/lib/backup.ts");

const when = new Date("2026-12-20T10:00:00Z");
const image = new BSON.Binary(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
// What the console's download writes, from a database holding a case, an image and an empty collection.
resetFakeDb({ cases: [{ _id: "SHF-1", createdAt: when }], media_assets: [{ _id: "img-1", data: image }], leads: [] });
const pieces: string[] = [];
for await (const piece of backupText(await getDb(), { now: new Date("2026-12-27T10:00:00Z") })) pieces.push(piece);
const file = gzipSync(pieces.join(""));
let small = "";
for await (const piece of backupText(await getDb(), { withFiles: false })) small += piece;
assert.ok(!small.includes("media_assets") && small.includes('"media":false'), "without files: images and reports left out");

const backup = readBackup(file);
assert.equal(backup.exportedAt, "2026-12-27T10:00:00.000Z");
assert.ok(backup.collections.cases[0].createdAt instanceof Date, "dates come back as dates");
// Stored files (BSON binary, which the in-memory database does not model) come back byte for byte.
const withFile = readBackup(Buffer.from(`{"format":"shifain-backup","collections":{"media_assets":[${BSON.EJSON.stringify({ _id: "img-2", data: image }, { relaxed: false })}]}}`));
assert.deepEqual(Buffer.from(withFile.collections.media_assets[0].data.buffer), Buffer.from([0x89, 0x50, 0x4e, 0x47]), "files come back byte for byte");
assert.throws(() => readBackup(Buffer.from('{"hello":1}')), /Not a Shifain backup/);

resetFakeDb({ cases: [{ _id: "LIVE-1" }] });
const db = await getDb();
assert.deepEqual(await restoreBackup(db, backup, { dryRun: true }), ["cases: skipped, it already holds 1 (use --replace)", "leads: would restore 0", "media_assets: would restore 1"]);
assert.equal(fakeCollection("media_assets").length, 0, "a dry run writes nothing");

assert.deepEqual(await restoreBackup(db, backup), ["cases: skipped, it already holds 1 (use --replace)", "leads: restored 0", "media_assets: restored 1"]);
assert.deepEqual(fakeCollection("cases").map((row) => row._id), ["LIVE-1"], "live data is never overwritten by default");

assert.deepEqual(await restoreBackup(db, backup, { only: ["cases"], replace: true }), ["cases: restored 1"]);
assert.deepEqual(fakeCollection("cases").map((row) => row._id), ["SHF-1"]);

console.log("backup: read, dates and files intact, empty-only by default, replace and dry run pass");
