import "server-only";
import { BSON, type Db } from "mongodb";

/** Collections that hold stored files (images, uploaded reports): the bulk of a backup. */
export const FILE_COLLECTIONS = new Set(["media_assets", "case_reports"]);

/**
 * The whole database as MongoDB Extended JSON text, a piece at a time, so a
 * large database never sits in memory. Dates, binary files and ids survive;
 * scripts/db/restore-backup.mjs reads it back.
 */
export async function* backupText(db: Db, { withFiles = true, now = new Date() } = {}): AsyncGenerator<string> {
  const names = (await db.listCollections({}, { nameOnly: true }).toArray())
    .map((entry) => entry.name)
    .filter((name) => !name.startsWith("system.") && (withFiles || !FILE_COLLECTIONS.has(name)))
    .sort();
  yield `{"format":"shifain-backup","version":1,"exportedAt":${JSON.stringify(now.toISOString())},"database":${JSON.stringify(db.databaseName)},"media":${withFiles},"collections":{`;
  for (const [index, name] of names.entries()) {
    yield `${index ? "," : ""}${JSON.stringify(name)}:[`;
    let first = true;
    for await (const doc of db.collection(name).find({})) {
      yield `${first ? "" : ","}\n${BSON.EJSON.stringify(doc, { relaxed: false })}`;
      first = false;
    }
    yield "]";
  }
  yield "}}\n";
}
