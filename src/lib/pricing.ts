import "server-only";
import crypto from "node:crypto";
import { getDb, readOr } from "./db";
import type { Disease } from "./catalogue";
import type { DiseaseSettings, HospitalRate } from "./pricing-rules";

/**
 * Reads and writes disease settings and hospital rates. The rules (which price
 * wins, when a row may be saved) are in pricing-rules.ts.
 */

const RATES = "hospital_rates";

export async function allDiseases(): Promise<Disease[]> {
  return readOr<Disease[]>([], (db) => db.collection<Disease>("diseases").find({}).sort({ categoryCode: 1, _id: 1 }).toArray());
}

export async function saveDiseaseSettings(code: string, settings: Required<DiseaseSettings>, by: string): Promise<boolean> {
  const db = await getDb();
  const result = await db.collection<Disease>("diseases").updateOne(
    { _id: code },
    { $set: { description: settings.description, stay: settings.stay, generalCost: settings.generalCost, settingsUpdatedAt: new Date().toISOString(), settingsUpdatedBy: by } } as never,
  );
  return result.matchedCount === 1;
}

export async function ratesForHospital(hospitalId: string): Promise<HospitalRate[]> {
  return readOr<HospitalRate[]>([], (db) => db.collection<HospitalRate>(RATES).find({ hospitalId }).sort({ diseaseCode: 1, doctorId: 1 }).toArray());
}

/** Active rates for diseases, across hospitals (for "from" prices and hospital lists). */
export async function ratesForDiseases(codes: string[]): Promise<HospitalRate[]> {
  if (codes.length === 0) return [];
  return readOr<HospitalRate[]>([], (db) => db.collection<HospitalRate>(RATES).find({ diseaseCode: { $in: codes }, active: true }).toArray());
}

/** How many hospitals map each disease, for the disease list. */
export async function hospitalCountByDisease(): Promise<Map<string, number>> {
  const rows = await readOr<{ _id: string; hospitals: string[] }[]>([], (db) =>
    db
      .collection<HospitalRate>(RATES)
      .aggregate<{ _id: string; hospitals: string[] }>([{ $match: { active: true } }, { $group: { _id: "$diseaseCode", hospitals: { $addToSet: "$hospitalId" } } }])
      .toArray(),
  );
  return new Map(rows.map((row) => [row._id, row.hospitals.length]));
}

export async function saveRate(rate: Omit<HospitalRate, "_id" | "updatedAt"> & { _id?: string | null }): Promise<string> {
  const db = await getDb();
  await db.collection(RATES).createIndex({ hospitalId: 1, diseaseCode: 1, doctorId: 1 }, { unique: true }).catch(() => undefined);
  const id = rate._id || `rate_${crypto.randomBytes(8).toString("hex")}`;
  await db.collection<HospitalRate>(RATES).updateOne(
    { _id: id },
    { $set: { ...rate, _id: id, updatedAt: new Date().toISOString() } },
    { upsert: true },
  );
  return id;
}

export async function deleteRate(hospitalId: string, id: string): Promise<void> {
  const db = await getDb();
  await db.collection<HospitalRate>(RATES).deleteOne({ _id: id, hospitalId });
}
