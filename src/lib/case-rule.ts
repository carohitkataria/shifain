import "server-only";
import { getDb } from "./db";

type CaseValidator = { $jsonSchema?: { properties?: { status?: { enum?: string[] } } } };

/**
 * A database seeded before enquiries could wait as drafts has a rule on
 * `cases` that does not list "draft", and refuses them: a returning patient's
 * enquiry was then lost to the console. Adds that one word to the rule already
 * there, once at start-up, and leaves the rest of it as it is.
 */
export async function ensureDraftsAllowed(): Promise<boolean> {
  const db = await getDb();
  const [info] = (await db.listCollections({ name: "cases" }).toArray()) as { options?: { validator?: CaseValidator } }[];
  const validator = info?.options?.validator;
  const allowed = validator?.$jsonSchema?.properties?.status?.enum;
  if (!validator || !allowed || allowed.includes("draft")) return false;
  const next = structuredClone(validator);
  next.$jsonSchema!.properties!.status!.enum = ["draft", ...allowed];
  try {
    await db.command({ collMod: "cases", validator: next });
    console.log("[shifain] cases: the database now accepts enquiries waiting to be verified");
    return true;
  } catch (error) {
    console.error("[shifain] cases: could not update the database rule, so unverified enquiries are refused (run npm run db:seed with an admin connection)", (error as { codeName?: string }).codeName ?? error);
    return false;
  }
}
