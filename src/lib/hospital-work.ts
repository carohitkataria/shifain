import "server-only";
import { getDb } from "./db";
import { getCase, type PatientCase } from "./cases";
import { hospitalView, type HospitalView } from "./case-options";
import { flowOf, type HospitalRequest } from "./flow-rules";
import { arrivalDate } from "./journey-rules";
import { visaOf, visaPathOf } from "./visa";
import { stageOf, visaSummary, type CaseStage, type Visit, type WorkCase } from "./hospital-work-rules";
import type { Hospital, HospitalDoctorLink } from "./catalogue";
import type { HospitalGroup } from "./onboarding";
import type { PartnerUser } from "./partner-auth";

/**
 * What a hospital login may see and do, read from the database. The rules
 * (stages, tasks, schedule) are in hospital-work-rules.ts.
 *
 * Scope: a login with a group sees every hospital in it; one with a hospital
 * sees that one. A case is the hospital's to see once a coordinator has sent
 * it one of the case's requests. Until the patient accepts that hospital's
 * price it sees the file without the patient's name (hospitalView); after,
 * the name, as the visa letter needs it.
 */

export type ScopeHospital = Pick<Hospital, "_id" | "name" | "city">;
export type Scope = { group: HospitalGroup | null; hospitals: ScopeHospital[]; ids: string[] };

type Login = Pick<PartnerUser, "groupId" | "hospitalId">;
type CaseRecord = PatientCase & Record<string, unknown>;

export async function scopeOf(user: Login): Promise<Scope> {
  const db = await getDb();
  const projection = { projection: { name: 1, city: 1 } };
  if (user.groupId) {
    const [group, hospitals] = await Promise.all([
      db.collection<HospitalGroup>("hospital_groups").findOne({ _id: user.groupId }),
      db.collection<Hospital>("hospitals").find({ groupId: user.groupId }, projection).sort({ city: 1, name: 1 }).toArray(),
    ]);
    return { group, hospitals, ids: hospitals.map((item) => item._id) };
  }
  if (user.hospitalId) {
    const hospital = await db.collection<Hospital>("hospitals").findOne({ _id: user.hospitalId }, projection);
    return { group: null, hospitals: hospital ? [hospital] : [], ids: hospital ? [hospital._id] : [] };
  }
  return { group: null, hospitals: [], ids: [] };
}

/** One case row for the hospital, with what the lists show. */
export type HospitalCase = WorkCase & {
  branchName: string;
  /** Only once the patient accepted this hospital. */
  patientName: string | null;
  country: string;
  age: string;
  sex: string;
  /** The first line of the checked file, without the patient's name. */
  summary: string | null;
  arrival: string | null;
  acceptedAt: string | null;
};

const sentTo = (ids: string[]) => (request: HospitalRequest) => ids.includes(request.hospitalId) && Boolean(request.sentAt);

function rowFor(record: CaseRecord, request: HospitalRequest, scope: Scope): HospitalCase {
  const flow = flowOf(record);
  const stage = stageOf(flow, request);
  const view = hospitalView(record as never, request);
  const ours = stage === "ours";
  return {
    reference: record._id,
    requestId: request.id,
    hospitalId: request.hospitalId,
    hospitalName: request.hospitalName,
    branchName: scope.hospitals.find((item) => item._id === request.hospitalId)?.name ?? request.hospitalName,
    stage,
    sentAt: request.sentAt,
    replyAt: request.reply?.at ?? null,
    answerAt: request.answer?.at ?? null,
    doctorId: ours ? ((record.care as { doctorId?: string | null } | undefined)?.doctorId ?? null) : null,
    journey: ours ? ((record.journey as WorkCase["journey"] | undefined) ?? []) : [],
    visa: ours ? visaSummary(visaPathOf(record as never), visaOf(record as never)) : null,
    patientName: ours ? record.patient.name : null,
    country: view.country,
    age: view.age,
    sex: view.sex,
    summary: view.fields[0]?.text.split("\n")[0].slice(0, 160) ?? null,
    arrival: ours ? arrivalDate(record as never) : null,
    acceptedAt: ours ? (flow.accepted?.at ?? null) : null,
  };
}

/** Every case sent to the login's hospitals, newest first. */
export async function casesFor(scope: Scope): Promise<HospitalCase[]> {
  if (scope.ids.length === 0) return [];
  const db = await getDb();
  const records = await db
    .collection<CaseRecord>("cases")
    .find({ "flow.requests": { $elemMatch: { hospitalId: { $in: scope.ids }, sentAt: { $ne: null } } } } as never)
    .sort({ updatedAt: -1 })
    .limit(500)
    .toArray();
  return records.flatMap((record) => flowOf(record).requests.filter(sentTo(scope.ids)).map((request) => rowFor(record, request, scope)));
}

/** Doctor visits booked at the login's hospitals, from a week ago on. */
export async function visitsFor(scope: Scope, today: string): Promise<Visit[]> {
  if (scope.ids.length === 0) return [];
  const db = await getDb();
  const from = new Date(Date.parse(`${today}T00:00:00Z`) - 7 * 86_400_000).toISOString().slice(0, 10);
  const rows = await db
    .collection<{ _id: string; caseId?: string | null; doctorId: string; hospitalId: string; date: string; start: string; status: string }>("doctor_appointments")
    .find({ hospitalId: { $in: scope.ids }, date: { $gte: from } })
    .sort({ date: 1, start: 1 })
    .limit(500)
    .toArray();
  const doctorIds = [...new Set(rows.map((row) => row.doctorId))];
  const doctors = doctorIds.length
    ? await db.collection<{ _id: string; name: string }>("doctors").find({ _id: { $in: doctorIds } }, { projection: { name: 1 } }).toArray()
    : [];
  const name = new Map(doctors.map((doctor) => [doctor._id, doctor.name]));
  return rows.map((row) => ({ id: row._id, reference: row.caseId ?? null, hospitalId: row.hospitalId, doctorName: name.get(row.doctorId) ?? null, date: row.date, start: row.start, status: row.status }));
}

export type CaseForHospital = {
  record: CaseRecord;
  request: HospitalRequest;
  stage: CaseStage;
  view: HospitalView;
  row: HospitalCase;
};

/**
 * One case, only when a coordinator sent it to one of the login's hospitals.
 * With several such requests, `requestId` picks one; otherwise the first.
 */
export async function caseForHospital(scope: Scope, reference: string, requestId?: string | null): Promise<CaseForHospital | null> {
  if (!/^[A-Za-z0-9-]{3,40}$/.test(reference) || scope.ids.length === 0) return null;
  const record = (await getCase(reference)) as CaseRecord | null;
  if (!record) return null;
  const mine = flowOf(record).requests.filter(sentTo(scope.ids));
  const request = (requestId ? mine.find((item) => item.id === requestId) : null) ?? mine[0];
  if (!request) return null;
  return { record, request, stage: stageOf(flowOf(record), request), view: hospitalView(record as never, request), row: rowFor(record, request, scope) };
}

/** The doctors linked to a hospital, for assigning the treating doctor. */
export async function doctorsAt(hospitalId: string): Promise<{ id: string; name: string; specialty: string | null }[]> {
  const db = await getDb();
  const links = await db.collection<HospitalDoctorLink>("hospital_doctor_map").find({ hospitalId, stale: { $ne: true } } as never).toArray();
  if (links.length === 0) return [];
  const doctors = await db
    .collection<{ _id: string; name: string; specialtyLabelRaw?: string | null }>("doctors")
    .find({ _id: { $in: links.map((link) => link.doctorId) } }, { projection: { name: 1, specialtyLabelRaw: 1 } })
    .sort({ name: 1 })
    .toArray();
  return doctors.map((doctor) => ({ id: doctor._id, name: doctor.name, specialty: doctor.specialtyLabelRaw ?? null }));
}

/** A hospital in the login's scope, in full, for the profile page. */
export async function hospitalInScope(scope: Scope, hospitalId: string): Promise<Hospital | null> {
  if (!scope.ids.includes(hospitalId)) return null;
  return (await getDb()).collection<Hospital>("hospitals").findOne({ _id: hospitalId });
}
