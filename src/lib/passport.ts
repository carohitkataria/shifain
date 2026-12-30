import "server-only";
import { readIntoForm } from "./ai/case-reader";
import { PASSPORT_SCHEMA, fillFromPassport, normalisePassport, passportPrompt } from "./passport-rules";
import { DETAIL_FIELDS, detailProblems, type VisaDetails } from "./visa-rules";
import { loadVisa, saveDetails } from "./visa";
import { sniffMediaType } from "./upload-guard";

/** Reads the passport page the patient just uploaded and fills in the visa form with it. The patient checks and saves. */
export async function readPassport(reference: string, file: File): Promise<boolean> {
  const body = Buffer.from(await file.arrayBuffer());
  const mediaType = sniffMediaType(body);
  if (!mediaType) return false;
  const read = normalisePassport(await readIntoForm({ file: { fileId: "passport", filename: "passport", mediaType, body } }, passportPrompt, PASSPORT_SCHEMA));
  if (!Object.keys(read).length) return false;
  const loaded = await loadVisa(reference);
  if (!loaded) return false;
  const empty = Object.fromEntries(DETAIL_FIELDS.map((field) => [field, ""])) as VisaDetails;
  const details = fillFromPassport(loaded.visa.details, read, empty);
  // Never "done" by itself: the patient looks at it and presses save.
  await saveDetails(reference, details, Boolean(loaded.visa.steps.details?.status === "done" && !Object.keys(detailProblems(details, new Date().toISOString().slice(0, 10))).length));
  return true;
}
