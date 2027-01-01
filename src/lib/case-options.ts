import "server-only";
import crypto from "node:crypto";
import { getDb, readOr } from "./db";
import { getCase, type PatientCase } from "./cases";
import { syncReferralWithCase } from "./referrals";
import { notifyCase } from "./telegram-notify";
import type { L } from "./content-types";
import { distanceTo } from "./place-rules";
import { listSpecialties, priceBandsFor, publishedHospitals, type Disease, type Doctor, type Hospital, type HospitalDoctorLink } from "./catalogue";
import { allDiseases, ratesForDiseases } from "./pricing";
import { resolvePrice, type HospitalRate } from "./pricing-rules";
import { estimateFor } from "./ai/estimate";
import { CASE_FIELDS, applyLabEdits, FIELD_LIMIT, IDENTITY_FIELDS, emptyValues, withoutIdentity, type CaseField, type CaseFile } from "./case-reader-rules";
import { MIN_SHOWN, REPLY_HOURS, SHOWN_HOSPITALS, fitOf, flowOf, hasAccepted, replyProblem, suggestHospitals, type CaseFlow, type CheckinKey, type Feeling, type Fit, type HoldReason, type HospitalReply, type HospitalRequest, type ReplyInput } from "./flow-rules";
import { addTask, careContext, sendPortalMessage, setBilling, setCare, type JourneyCase } from "./journey";
import { alertTeam } from "./team-alerts";
import { getSettings } from "./settings";
import { send } from "./mailer";
import { opsEmailHtml, siteBase } from "./ops-links";
import type { Tieup } from "./onboarding";
import type { PartnerUser } from "./partner-auth";

/**
 * From the plan to a hospital the patient said yes to: which hospitals and
 * doctors they can choose, the case file each hospital reads (never with a
 * name or number on it), the hospital's answer through its private link, and
 * the patient accepting a price. flow-rules.ts decides what step that makes.
 */

type FlowCase = JourneyCase & { caseFile?: CaseFile | null; flow?: CaseFlow | null };

const now = () => new Date().toISOString();
const newId = () => crypto.randomBytes(6).toString("hex");

async function change(reference: string, set: Record<string, unknown>, what: string, via: "portal" | "coordinator", filter: Record<string, unknown> = {}): Promise<boolean> {
  const at = now();
  const result = await (await getDb()).collection<PatientCase>("cases").updateOne(
    { _id: reference, ...filter } as never,
    { $set: { ...set, updatedAt: at }, $push: { planEdits: { at, via, change: what } } } as never,
  );
  return result.matchedCount === 1;
}

// ---------------------------------------------------------------- what the patient can choose

export type HospitalOption = {
  id: string;
  name: string;
  city: string;
  accreditations: string[];
  /** Shown first and chosen by default. */
  suggested: boolean;
  /** The specialty it is a centre of excellence in, when that suits this case. */
  excels: L | null;
  estimate: { currency: string; min: number; max: number } | null;
  stayDays: number | null;
  doctors: { id: string; name: string; designation: string | null; experienceYears: number | null; /** Works in the specialty this case needs. */ match: boolean }[];
  /** The basics shown beside the list, and where the full profile is. */
  profile: { href: string; cover: string | null; beds: number | null; since: number | null; about: L | null; airport: string | null; airportKm: number | null };
};

async function commissions(): Promise<Map<string, number>> {
  const rows = await readOr<Pick<Tieup, "hospitalId" | "commissionPercent">[]>([], (db) =>
    db.collection<Tieup>("tieups").find({ status: "active" }, { projection: { hospitalId: 1, commissionPercent: 1 } }).toArray(),
  );
  const out = new Map<string, number>();
  for (const row of rows) if (row.commissionPercent !== null) out.set(row.hospitalId, Math.max(row.commissionPercent, out.get(row.hospitalId) ?? 0));
  return out;
}

export type RankedHospital = { hospital: Hospital; fit: Fit; /** The specialty it is a centre of excellence in, when that suits the case. */ excels: L | null };

/** Every published hospital, best suited to this case first: specialised, then nearer (flow-rules.ts has the order). */
export async function rankedHospitals(record: PatientCase): Promise<{ ranked: RankedHospital[]; rates: HospitalRate[]; disease: Disease | null; field: string[] }> {
  const code = record.plan?.diseaseCode ?? null;
  const [hospitals, rates, pays, diseases, specialties, centres] = await Promise.all([
    publishedHospitals({ limit: 200 }),
    ratesForDiseases(code ? [code] : []),
    commissions(),
    code ? allDiseases() : Promise.resolve([]),
    listSpecialties(),
    readOr<{ hospitalId: string; specialtyCode: string }[]>([], (db) =>
      db.collection<{ hospitalId: string; specialtyCode: string }>("hospital_specialty_map").find({ isCentreOfExcellence: true } as never, { projection: { hospitalId: 1, specialtyCode: 1 } }).toArray(),
    ),
  ]);
  const disease = diseases.find((item) => item._id === code) ?? null;
  const specialty = record.plan?.specialtyCode ?? disease?.primarySpecialtyCode ?? null;
  const category = specialties.find((item) => item._id === specialty)?.categoryCode;
  const field = category ? specialties.filter((item) => item.categoryCode === category).map((item) => item._id) : specialty ? [specialty] : [];
  const excellence = new Map<string, Set<string>>();
  for (const row of centres) excellence.set(row.hospitalId, (excellence.get(row.hospitalId) ?? new Set()).add(row.specialtyCode));
  const priced = new Set(rates.filter((rate) => rate.active).map((rate) => rate.hospitalId));

  const fits = new Map(
    hospitals.map((hospital) => [hospital._id, fitOf({ offers: hospital.specialtyCodes ?? [], excellence: excellence.get(hospital._id) ?? new Set(), specialty, field, priced: priced.has(hospital._id) })]),
  );
  const ranked = suggestHospitals(hospitals, rates, pays, { fit: (hospital) => fits.get(hospital._id)!, km: (hospital) => distanceTo(hospital, record.patient) }).map((hospital) => {
    const fit = fits.get(hospital._id)!;
    const own = excellence.get(hospital._id);
    const excels = fit === "specialised" ? specialty : fit === "related" ? field.find((item) => own?.has(item)) : null;
    return { hospital, fit, excels: specialties.find((item) => item._id === excels)?.name ?? null };
  });
  // A hospital the patient came for stays first: they already chose it.
  const asked = ranked.findIndex((item) => item.hospital._id === record.requested?.hospitalId);
  if (asked > 0) ranked.unshift(...ranked.splice(asked, 1));
  return { ranked, rates, disease, field: specialty && !field.includes(specialty) ? [specialty, ...field] : field };
}

const clip = (value: string | null | undefined) => {
  const text = (value ?? "").replace(/\s+/g, " ").trim();
  return text.length > 420 ? `${text.slice(0, 417).replace(/\s+\S*$/, "")}…` : text;
};

/** The hospitals for this case: the first few suggested, the rest for "see all". */
export async function optionsFor(record: PatientCase): Promise<{ shown: HospitalOption[]; more: HospitalOption[] }> {
  const plan = record.plan;
  const code = plan?.diseaseCode ?? null;
  const [{ ranked, rates, disease, field }, bands] = await Promise.all([rankedHospitals(record), priceBandsFor(plan?.recommendedTreatmentCode ? [plan.recommendedTreatmentCode] : [])]);
  // The listed doctors at these hospitals, looked up by hospital (a capped list of every doctor missed some).
  const links = await readOr<HospitalDoctorLink[]>([], (db) =>
    db
      .collection<HospitalDoctorLink>("hospital_doctor_map")
      .find({ hospitalId: { $in: ranked.map((item) => item.hospital._id) }, current: { $ne: false }, stale: { $ne: true } } as never)
      .toArray(),
  );
  const doctors = links.length
    ? await readOr<Doctor[]>([], (db) =>
        db
          .collection<Doctor>("doctors")
          .find({ _id: { $in: [...new Set(links.map((link) => link.doctorId))] }, consentToList: true, "publication.state": "published" } as never)
          .toArray(),
      )
    : [];
  const band = estimateFor(plan?.recommendedTreatmentCode ?? null, bands);
  const byId = new Map(doctors.map((doctor) => [doctor._id, doctor]));
  const wanted = new Set(field);
  const works = (link: HospitalDoctorLink) => {
    const doctor = byId.get(link.doctorId)!;
    const codes = [link.specialtyCode, doctor.specialtyCode, ...(doctor.specialties ?? []).map((item) => item.code)].filter(Boolean) as string[];
    return !wanted.size || codes.some((code) => wanted.has(code));
  };
  const suitable = ranked.filter((item) => item.fit !== "none").length;

  const option = ({ hospital, fit, excels }: RankedHospital, index: number): HospitalOption => {
    const price = code ? resolvePrice(code, disease, rates, { hospitalId: hospital._id }) : null;
    const estimate =
      price && price.min !== null && price.max !== null && price.currency
        ? { currency: price.currency, min: price.min, max: price.max }
        : band.kind === "none"
          ? null
          : { currency: "USD", min: band.min, max: band.max };
    const seen = new Set<string>();
    const own = links.filter((link) => link.hospitalId === hospital._id && byId.has(link.doctorId) && !seen.has(link.doctorId) && seen.add(link.doctorId));
    return {
      id: hospital._id,
      name: hospital.name,
      city: hospital.city,
      accreditations: (hospital.accreditations ?? []).map((item) => (typeof item === "string" ? item : item.name ?? item.body)).filter(Boolean).slice(0, 3),
      suggested: index === 0 && (fit !== "none" || !suitable),
      excels,
      estimate,
      stayDays: price?.stayDays ?? null,
      // Doctors in the case's specialty first; the others still show, so a hospital is never without a list.
      doctors: own
        .map((link) => ({ doctor: byId.get(link.doctorId) as Doctor, match: works(link) }))
        .sort((a, b) => Number(b.match) - Number(a.match) || (b.doctor.experienceYears ?? 0) - (a.doctor.experienceYears ?? 0) || a.doctor.name.localeCompare(b.doctor.name))
        .slice(0, 30)
        .map(({ doctor, match }) => ({ id: doctor._id, name: doctor.name, designation: doctor.designation ?? null, experienceYears: doctor.experienceYears, match })),
      profile: {
        href: `/hospitals/${encodeURIComponent(hospital._id)}`,
        cover: hospital.media?.coverId ? `/api/media/${encodeURIComponent(hospital.media.coverId)}` : null,
        beds: hospital.beds ?? null,
        since: hospital.yearEstablished ?? null,
        about: hospital.about || hospital.aboutRu || hospital.aboutUz ? { en: clip(hospital.about), ru: clip(hospital.aboutRu ?? hospital.about), uz: clip(hospital.aboutUz ?? hospital.about) } : null,
        airport: hospital.nearestAirport ?? hospital.nearestAirportIata ?? null,
        airportKm: hospital.airportDistanceKm ?? null,
      },
    };
  };
  const list = ranked.map(option);
  // Hospitals with nothing on record for this condition wait under "see all", unless there would be nothing to compare.
  const shown = suitable ? Math.min(SHOWN_HOSPITALS, Math.max(MIN_SHOWN, ...ranked.map((item, index) => (item.fit !== "none" ? index + 1 : 0)))) : SHOWN_HOSPITALS;
  return { shown: list.slice(0, shown), more: list.slice(shown) };
}

/** The patient's choice: a hospital and doctor, or "let my coordinator choose". */
export async function chooseHospital(record: FlowCase, input: { hospitalId: string | null; doctorId: string | null; alsoAsk: string[] }): Promise<"ok" | "gone" | "late"> {
  if (hasAccepted(record as never)) return "late";
  const { shown, more } = await optionsFor(record);
  const options = [...shown, ...more];
  const hospital = input.hospitalId ? options.find((item) => item.id === input.hospitalId) : null;
  if (input.hospitalId && !hospital) return "gone";
  const doctor = hospital?.doctors.find((item) => item.id === input.doctorId) ?? null;
  const flow = flowOf(record);
  const others = input.alsoAsk.map((id) => options.find((item) => item.id === id)).filter((item): item is HospitalOption => Boolean(item) && item!.id !== hospital?.id).slice(0, SHOWN_HOSPITALS - 1);

  const requests = [...flow.requests];
  for (const item of [...(hospital ? [hospital] : []), ...others]) {
    const known = requests.findIndex((request) => request.hospitalId === item.id);
    const forDoctor = item === hospital ? doctor : null;
    if (known < 0) requests.push(newRequest(item, forDoctor));
    // Not sent yet: the doctor may still change. Already sent: the hospital is answering that one.
    else if (!requests[known].sentAt) requests[known] = { ...requests[known], doctorId: forDoctor?.id ?? null, doctorName: forDoctor?.name ?? null };
  }
  // Hospitals no longer wanted, and not asked yet, drop off.
  const wanted = new Set([hospital?.id, ...others.map((item) => item.id)]);
  const kept = requests.filter((request) => request.sentAt || wanted.has(request.hospitalId));
  await change(
    record._id,
    {
      "flow.choice": { hospitalId: hospital?.id ?? null, hospitalName: hospital?.name ?? null, doctorId: doctor?.id ?? null, doctorName: doctor?.name ?? null, alsoAsk: others.map((item) => item.id), at: now() },
      "flow.requests": kept,
      "flow.sharingAt": now(),
      "flow.hold": null,
    },
    hospital ? `Patient chose ${hospital.name}${doctor ? `, ${doctor.name}` : ", coordinator to choose the doctor"}${others.length ? ` and asks ${others.length} more for a price` : ""}` : "Patient asked the coordinator to choose the hospital",
    "portal",
  );
  await alertTeam(record._id, hospital ? "The patient chose a hospital. Check the case file and send it." : "The patient asks you to choose the hospital. Check the case file and send it.").catch(() => undefined);
  return "ok";
}

const newRequest = (hospital: { id: string; name: string; city: string | null }, doctor: { id: string; name: string } | null): HospitalRequest => ({
  id: newId(),
  hospitalId: hospital.id,
  hospitalName: hospital.name,
  city: hospital.city,
  doctorId: doctor?.id ?? null,
  doctorName: doctor?.name ?? null,
  createdAt: now(),
  sentAt: null,
  reply: null,
});

// ---------------------------------------------------------------- the case file, checked by a coordinator

/** The case file; for a case opened in the chat or by a doctor, one started from what they wrote. */
export function caseFileOf(record: Pick<FlowCase, "caseFile" | "description" | "plan" | "patient">): CaseFile {
  if (record.caseFile) return record.caseFile;
  const values = { ...emptyValues(), name: record.patient.name, phone: record.patient.phone ?? "", country: record.patient.country, summary: record.description ?? "", diagnosis: "" };
  return { values, english: { ...values, summary: record.description || record.plan?.understanding || "" }, marks: {}, sources: {}, labs: [], files: [], names: [], confirmedAt: null, checkedAt: null, checkedBy: null };
}

/** Saves the coordinator's corrections to the English file and marks it as checked against the reports. */
export async function checkCaseFile(record: FlowCase, input: { english: Partial<Record<CaseField, string>>; labs: Record<string, string>; checked: boolean }, by: string): Promise<void> {
  const file = caseFileOf(record);
  const english = { ...file.english };
  for (const field of CASE_FIELDS) {
    const value = input.english[field];
    if (typeof value === "string" && !(IDENTITY_FIELDS as readonly string[]).includes(field)) english[field] = value.trim().slice(0, FIELD_LIMIT(field));
  }
  // Only results that were really changed: the rest keep their mark until the file is ticked as checked.
  const changed = Object.fromEntries(file.labs.filter((lab) => input.labs[lab.id] !== undefined && input.labs[lab.id].trim() !== lab.value).map((lab) => [lab.id, input.labs[lab.id]]));
  const labs = applyLabEdits(file.labs, changed).map((lab) => ({ ...lab, checked: input.checked, mark: input.checked ? null : lab.mark }));
  await change(record._id, { caseFile: { ...file, english, labs, ...(input.checked ? { marks: {}, checkedAt: now(), checkedBy: by } : { checkedAt: null, checkedBy: null }) } }, input.checked ? "Case file checked against the reports" : "Case file edited", "coordinator");
}

export type HospitalView = { reference: string; country: string; age: string; sex: string; fields: { key: CaseField; text: string }[]; labs: CaseFile["labs"]; files: string[]; doctorName: string | null; answer: string | null };

/** What a hospital reads: the checked English file with every name and number taken out. */
export function hospitalView(record: FlowCase, request: HospitalRequest): HospitalView {
  const file = caseFileOf(record);
  const names = [record.patient.name, file.values.name, file.helper?.name ?? "", ...file.names.map((item) => item.name)].filter(Boolean);
  const phones = [record.patient.phone ?? "", file.values.phone].filter(Boolean);
  const clean = (text: string) => withoutIdentity(text, names, phones);
  const skip = new Set<CaseField>([...IDENTITY_FIELDS, "country", "age", "sex"]);
  return {
    // The case number is on messages to the patient; the hospital gets the request's own.
    reference: request.id.toUpperCase(),
    country: record.patient.country,
    age: file.english.age,
    sex: file.english.sex,
    fields: CASE_FIELDS.filter((field) => !skip.has(field) && file.english[field]).map((key) => ({ key, text: clean(file.english[key]) })),
    labs: file.labs.map((lab) => ({ ...lab, name: clean(lab.name) })),
    files: file.files.filter((item) => item.title).map((item) => clean([item.title, item.date].filter(Boolean).join(", "))),
    doctorName: request.doctorName,
    answer: request.answer ? clean(request.answer.text) : null,
  };
}

// ---------------------------------------------------------------- the hospital's private link

const TOKENS = "hospital_case_tokens";
const TOKEN_DAYS = 30;
const hash = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

export type SendResult = "sent" | "portal" | "unchecked" | "no-consent" | "no-email" | "mail-failed" | "gone";

/**
 * Emails a hospital the private link to the case file, at the address its
 * record keeps for this. Only once a coordinator has checked the file. The
 * email itself holds nothing about the patient.
 */
export async function sendToHospital(record: FlowCase, requestId: string): Promise<{ result: SendResult; to?: string }> {
  if (!caseFileOf(record).checkedAt) return { result: "unchecked" };
  const flow = flowOf(record);
  if (!record.consentAt && !flow.sharingAt) return { result: "no-consent" };
  const request = flow.requests.find((item) => item.id === requestId);
  if (!request) return { result: "gone" };
  const hospital = await (await getDb()).collection<Hospital>("hospitals").findOne({ _id: request.hospitalId });
  const to = hospital?.internationalDesk?.email?.trim();
  // A hospital that signs in to its portal sees the case there, email or not.
  const portal = hospital ? await hasPortalLogin(hospital) : false;
  const onPortal = async (): Promise<{ result: SendResult }> => {
    await setRequest(record._id, requestId, { sentAt: now() });
    await change(record._id, {}, `Case file sent to ${request.hospitalName} (hospital portal)`, "coordinator");
    return { result: "portal" };
  };
  if (!to) return portal ? onPortal() : { result: "no-email" };

  const token = crypto.randomBytes(24).toString("base64url");
  await (await getDb()).collection<{ _id: string; reference: string; requestId: string; createdAt: Date; expiresAt: Date }>(TOKENS).insertOne({ _id: hash(token), reference: record._id, requestId, createdAt: new Date(), expiresAt: new Date(Date.now() + TOKEN_DAYS * 86_400_000) });
  const lines = [
    `Dear ${hospital!.internationalDesk?.contactName || "international patient desk"},`,
    "",
    "A patient of Shifain would like your opinion and a price. The case file opens with the private link below. It has no name or contact details; you receive those when the patient accepts.",
    "",
    `Open the case and reply: ${siteBase()}/en/hospital-case/${token}`,
    "",
    `Please reply within ${REPLY_HOURS} hours. The link works for ${TOKEN_DAYS} days and is for your hospital only.`,
  ];
  if (!(await send(to, `Case for your opinion: ${request.id.toUpperCase()}`, lines.join("\n"), opsEmailHtml(lines)).catch(() => false))) return portal ? onPortal() : { result: "mail-failed" };
  await setRequest(record._id, requestId, { sentAt: now() });
  await change(record._id, {}, `Case file sent to ${request.hospitalName}`, "coordinator");
  return { result: "sent", to };
}

/** The hospitals someone can see on the hospital portal: an active login for the hospital itself or for its group. */
export async function portalHospitalIds(hospitals: Pick<Hospital, "_id" | "groupId">[]): Promise<Set<string>> {
  if (!hospitals.length) return new Set();
  const groups = [...new Set(hospitals.map((item) => item.groupId).filter((id): id is string => Boolean(id)))];
  const users = await (await getDb())
    .collection<PartnerUser>("partner_users")
    .find({ role: "hospital", status: "active", $or: [{ hospitalId: { $in: hospitals.map((item) => item._id) } }, { groupId: { $in: groups } }] } as never, { projection: { hospitalId: 1, groupId: 1 } })
    .toArray();
  const ids = new Set(users.map((user) => user.hospitalId).filter((id): id is string => Boolean(id)));
  const signedGroups = new Set(users.map((user) => user.groupId).filter(Boolean));
  for (const item of hospitals) if (item.groupId && signedGroups.has(item.groupId)) ids.add(item._id);
  return ids;
}

async function hasPortalLogin(hospital: Hospital): Promise<boolean> {
  return (await portalHospitalIds([hospital])).has(hospital._id);
}

/** Changes one request on the case, leaving the others as another hospital may just have written them. */
async function setRequest(reference: string, requestId: string, patch: Partial<HospitalRequest>): Promise<boolean> {
  const set = Object.fromEntries(Object.entries(patch).map(([key, value]) => [`flow.requests.$.${key}`, value]));
  const result = await (await getDb()).collection<PatientCase>("cases").updateOne({ _id: reference, "flow.requests.id": requestId } as never, { $set: { ...set, updatedAt: now() } } as never);
  return result.matchedCount === 1;
}

/** Adds a hospital the coordinator wants a price from. */
export async function addHospitalRequest(record: FlowCase, hospitalId: string): Promise<boolean> {
  const hospital = await (await getDb()).collection<Hospital>("hospitals").findOne({ _id: hospitalId });
  if (!hospital || flowOf(record).requests.some((item) => item.hospitalId === hospitalId)) return false;
  const flow = flowOf(record);
  return change(
    record._id,
    { "flow.requests": [...flow.requests, newRequest({ id: hospital._id, name: hospital.name, city: hospital.city }, null)], "flow.choice": flow.choice ?? { hospitalId: null, hospitalName: null, doctorId: null, doctorName: null, alsoAsk: [], at: now() } },
    `Hospital added: ${hospital.name}`,
    "coordinator",
  );
}

export async function requestForToken(token: string): Promise<{ record: FlowCase; request: HospitalRequest } | null> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  const row = await (await getDb()).collection<{ _id: string; reference: string; requestId: string; expiresAt: Date }>(TOKENS).findOne({ _id: hash(token) });
  if (!row || new Date(row.expiresAt).getTime() <= Date.now()) return null;
  const record = (await getCase(row.reference)) as FlowCase | null;
  const request = record ? flowOf(record).requests.find((item) => item.id === row.requestId) : null;
  return record && request ? { record, request } : null;
}

/** The hospital's answer: can treat, needs more, a price, or cannot. The patient is told at once. */
export async function saveHospitalReply(record: FlowCase, request: HospitalRequest, input: ReplyInput, via: "hospital" | "coordinator"): Promise<ReturnType<typeof replyProblem> | "closed"> {
  // Once the patient has said yes, prices no longer move here.
  if (flowOf(record).accepted) return "closed";
  const problem = replyProblem(input);
  if (problem) return problem;
  const reply: HospitalReply = { ...input, kind: input.kind as HospitalReply["kind"], price: input.kind === "quote" ? input.price : null, at: now() };
  await setRequest(record._id, request.id, { reply, sentAt: request.sentAt ?? reply.at });
  await change(record._id, {}, `${request.hospitalName} replied: ${reply.kind}${reply.price !== null ? ` ${reply.currency} ${reply.price}` : ""}`, "coordinator");
  const words = {
    quote: `${request.hospitalName} has confirmed a price. Open “My options” to see it and decide.`,
    "can-treat": `${request.hospitalName} can treat you. The price follows.`,
    "need-info": `${request.hospitalName} needs a little more information. Open “My options” to answer.`,
    cannot: `${request.hospitalName} cannot take this case. Your coordinator is looking at the next hospital.`,
  }[reply.kind];
  await sendPortalMessage(record._id, { name: "Shifain", direction: "outbound" }, words).catch(() => undefined);
  if (via === "hospital") await alertTeam(record._id, `${request.hospitalName} replied to the case file (${reply.kind}).`).catch(() => undefined);
  return null;
}

// ---------------------------------------------------------------- the patient's answers

/** The patient answers what a hospital asked; the coordinator adds it to the file and sends it on. */
export async function answerHospital(record: FlowCase, requestId: string, text: string): Promise<boolean> {
  const request = flowOf(record).requests.find((item) => item.id === requestId);
  const clean = text.trim().slice(0, 2000);
  if (!request || !clean) return false;
  await setRequest(record._id, requestId, { answer: { text: clean, at: now() } });
  await addTask(record._id, { title: `Pass the patient's answer to ${request.hospitalName}`, detail: clean, due: null, owner: "desk", section: "case" }, "portal");
  await alertTeam(record._id, `The patient answered what ${request.hospitalName} asked.`).catch(() => undefined);
  return true;
}

/**
 * The patient says yes to a hospital and its price. Only now does the hospital
 * learn who they are. Taken once: a second press or another tab changes nothing.
 */
export async function acceptQuote(record: FlowCase, requestId: string, seen: string): Promise<boolean> {
  const request = flowOf(record).requests.find((item) => item.id === requestId);
  const reply = request?.reply;
  // The price they saw is the price they accept: `seen` is when the reply on their screen was given.
  if (!request || reply?.kind !== "quote" || reply.price === null || reply.at !== seen) return false;
  const taken = await change(
    record._id,
    { "flow.accepted": { requestId, at: now() }, "flow.hold": null, status: "confirmed" },
    `Patient accepted ${request.hospitalName} at ${reply.currency} ${reply.price}`,
    "portal",
    { "flow.accepted": null, "flow.requests": { $elemMatch: { id: requestId, "reply.at": reply.at } } },
  );
  if (!taken) return false;
  await setBilling(record._id, { quote: reply.price, currency: reply.currency }, "portal");
  await setCare(record._id, { hospitalId: request.hospitalId, doctorId: request.doctorId }, "portal");
  await syncReferralWithCase(record._id, "confirmed").catch(() => undefined);
  await notifyCase(record._id, { kind: "status", status: "confirmed" }).catch(() => undefined);
  await tellAccepted(record, request).catch((error) => console.error("[shifain] could not tell the hospital", record._id, error));
  return true;
}

async function tellAccepted(record: FlowCase, request: HospitalRequest): Promise<void> {
  const hospital = await (await getDb()).collection<Hospital>("hospitals").findOne({ _id: request.hospitalId });
  const reply = request.reply!;
  const to = hospital?.internationalDesk?.email?.trim();
  const lines = [
    `The patient of case ${request.id.toUpperCase()} has accepted your price of ${reply.currency} ${reply.price!.toLocaleString("en-US")}.`,
    "",
    `Patient: ${record.patient.name}`,
    `Country: ${record.patient.country}`,
    `Shifain case: ${record._id}`,
    ...(request.doctorName ? [`Doctor: ${request.doctorName}`] : []),
    "",
    "Your Shifain coordinator will write to you about dates, the reports and the visa letter.",
  ];
  const mailed = to ? await send(to, `Accepted: case ${request.id.toUpperCase()}`, lines.join("\n"), opsEmailHtml(lines)).catch(() => false) : false;
  await alertTeam(record._id, `The patient accepted ${request.hospitalName}. ${mailed ? "The hospital has been told." : "Please tell the hospital yourself: the email could not be sent."}`);
}

export async function holdCase(record: FlowCase, reason: HoldReason, note: string | null): Promise<void> {
  await change(record._id, { "flow.hold": { reason, note: note?.slice(0, 1000) || null, at: now() } }, `Patient paused the case: ${reason}`, "portal");
  await alertTeam(record._id, `The patient paused the case (${reason}). Please offer help.`).catch(() => undefined);
}

export async function resumeCase(record: FlowCase): Promise<void> {
  await change(record._id, { "flow.hold": null }, "Patient continued the case", "portal");
}

/** A recovery check-in. Feeling worse reaches the team at once. */
export async function saveCheckin(record: FlowCase, key: CheckinKey, feeling: Feeling, note: string | null): Promise<void> {
  const flow = flowOf(record);
  if (flow.checkins.some((item) => item.key === key)) return;
  await change(record._id, { "flow.checkins": [...flow.checkins, { key, feeling, note: note?.slice(0, 1000) || null, at: now() }] }, `Recovery check-in: ${feeling}`, "portal");
  if (feeling === "worse") {
    await addTask(record._id, { title: "Patient feels worse at the recovery check-in: call today", detail: note, due: now().slice(0, 10), owner: "desk", section: "case" }, "portal");
    await alertTeam(record._id, "The patient feels worse at a recovery check-in. Please call today.").catch(() => undefined);
  }
}

/** Makes the passport's name the case's name, once the patient has said it is theirs. */
export async function passportNameOnCase(reference: string): Promise<void> {
  const record = (await getCase(reference)) as (FlowCase & { visa?: { details?: { fullName?: string } | null } | null }) | null;
  const name = record?.visa?.details?.fullName?.trim();
  if (name) await change(reference, { "patient.name": name.slice(0, 120) }, "Patient confirmed the name as in the passport", "portal");
}

/** Who the patient's coordinator is, or the team's address, for a hospital's question. */
export async function deskEmailFor(record: FlowCase): Promise<string | null> {
  const [ctx, settings] = await Promise.all([careContext(record), getSettings()]);
  return ctx.coordinator?.email || settings.opsEmail || process.env.OPS_EMAIL?.trim() || null;
}
