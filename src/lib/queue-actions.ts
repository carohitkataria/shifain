"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "./db";
import { createCase, type PatientCase } from "./cases";
import { replanCase } from "./case-flow";
import { deskActor, deskCase, type DeskActor } from "./desk";
import { assignEnquiry, closeEnquiry, findEnquiry, logEnquiryContact, type Enquiry } from "./enquiries";
import { openForPatient, sendReminder } from "./intake-flow";
import { addCaseFiles, sendPortalMessage, setCare, type JourneyCase } from "./journey";
import { writePlanByHand } from "./manual-plan";
import type { Lead } from "./partners";
import type { PartnerUser } from "./partner-auth";
import { logCaseContact, releaseCase, takeCase, takeLine } from "./queue";
import { CONTACT_WAYS, missedTries, nextTry, reachedAt, type Contact } from "./queue-rules";
import { attributeCase } from "./referrals";
import { tellAssigned } from "./team-alerts";
import { sendCoordinatorReply } from "./telegram-notify";
import { coordinatorReply, findWebIntake, readWebIntakeFile } from "./web-intake";

const text = (form: FormData, name: string, max = 300) => String(form.get(name) ?? "").trim().slice(0, max) || null;

/** The desk page the form was on, and nothing else. */
const backOf = (form: FormData, actor: DeskActor) => {
  const back = String(form.get("back") ?? "");
  const home = actor.kind === "admin" ? "/admin/queue" : "/coordinator";
  return new RegExp(`^/${actor.kind === "admin" ? "admin" : "coordinator"}(/[\\w-]+)*(\\?[\\w=&%.:+-]*)?$`).test(back) ? back : home;
};

const go = (back: string, note: string, anchor = ""): never => {
  const [path, query = ""] = back.split("?");
  const params = new URLSearchParams(query);
  params.set("done", note);
  revalidatePath(path);
  redirect(`${path}?${params}${anchor ? `#${anchor}` : ""}`);
};

async function actorOr(): Promise<DeskActor> {
  return (await deskActor()) ?? redirect("/admin/login");
}

const casePage = (actor: DeskActor, reference: string) => `/${actor.kind === "admin" ? "admin/cases" : "coordinator"}/${encodeURIComponent(reference)}`;
const enquiryPage = (actor: DeskActor, key: string) => `/${actor.kind === "admin" ? "admin/queue" : "coordinator"}/enquiry?key=${encodeURIComponent(key)}`;
const isEnquiry = (id: string) => /^(web|telegram|lead):[\w-]+$/.test(id);

/** The enquiry, when this person may work it: the owner any, a coordinator the ones they hold. */
async function mine(form: FormData): Promise<{ actor: DeskActor; item: Enquiry }> {
  const actor = await actorOr();
  const item = await findEnquiry(String(form.get("id") ?? ""));
  if (!item) return go(backOf(form, actor), "This enquiry is no longer open");
  if (actor.kind === "coordinator" && item.hold?.coordinatorId !== actor.user._id) {
    const record = item.caseReference && !item.hold?.coordinatorId ? await deskCase(item.caseReference) : null;
    if (!record) return go("/coordinator", "Someone else holds this now");
  }
  return { actor, item };
}

// ---------------------------------------------------------------- who has it

/** "Take it": the first coordinator to press has the case, and lands on it. */
export async function takeAction(form: FormData) {
  const actor = await actorOr();
  if (actor.kind !== "coordinator") return go(backOf(form, actor), "Only a coordinator takes a case: assign it to one");
  const id = String(form.get("id") ?? "");
  const me = { id: actor.user._id, name: actor.name };
  if (isEnquiry(id)) {
    const item = await findEnquiry(id);
    const taken = item && (await takeLine(item, me));
    // The page they pressed on may be this same address, showing what it showed before.
    revalidatePath("/coordinator", "layout");
    return taken ? redirect(enquiryPage(actor, id)) : go("/coordinator", "Someone else took it first");
  }
  const reference = id.toUpperCase();
  const taken = await takeCase(reference, me);
  revalidatePath("/coordinator", "layout");
  if (taken) redirect(`${casePage(actor, reference)}#contact`);
  // Pressed twice, or already theirs: open it all the same.
  if (await deskCase(reference)) redirect(casePage(actor, reference));
  go("/coordinator", "Someone else took it first");
}

/** The owner gives a case or an enquiry to a coordinator, or back to everyone. */
export async function assignAction(form: FormData) {
  const actor = await actorOr();
  const back = backOf(form, actor);
  if (actor.kind !== "admin") return go(back, "Only the owner assigns cases");
  let id = String(form.get("id") ?? "");
  const wanted = text(form, "coordinatorId", 120);
  const member = wanted ? await (await getDb()).collection<PartnerUser>("partner_users").findOne({ _id: wanted, role: "coordinator", status: "active" }) : null;
  if (wanted && !member) return go(back, "That coordinator is not active");
  if (isEnquiry(id)) {
    // A message that belongs to an open case goes with the case.
    const item = await findEnquiry(id);
    const open = item?.caseReference && !item.hold?.coordinatorId ? await deskCase(item.caseReference) : null;
    if (open && open.record.status !== "closed") id = open.record._id;
  }
  if (isEnquiry(id)) await assignEnquiry(id, wanted);
  else if ((await setCare(id, { coordinatorId: wanted }, "coordinator")) && wanted) await tellAssigned(wanted, [id]).catch(() => undefined);
  go(back, member ? `Given to ${member.name}` : "Back in the queue for everyone");
}

/** A coordinator gives one back. The reason goes on the case for whoever takes it next. */
export async function releaseAction(form: FormData) {
  const actor = await actorOr();
  const id = String(form.get("id") ?? "");
  const why = text(form, "why", 300);
  if (actor.kind !== "coordinator") return go(backOf(form, actor), "Assign it to someone instead");
  if (!why) return go(backOf(form, actor), "Say why, for whoever takes it next", "contact");
  if (isEnquiry(id)) {
    const { item } = await mine(form);
    await assignEnquiry(item.key, null, { by: actor.name, note: why });
    return go("/coordinator", "Back in the queue");
  }
  go("/coordinator", (await releaseCase(id, { id: actor.user._id, name: actor.name }, why)) ? "Back in the queue" : "You do not hold this case");
}

// ---------------------------------------------------------------- calls

const MISSED = {
  en: "We tried to reach you just now and could not. When is a good time to call? Please answer here.",
  ru: "Мы только что пытались с вами связаться, но не получилось. Когда вам удобно поговорить? Напишите, пожалуйста, здесь.",
  uz: "Hozirgina siz bilan bog'lanmoqchi bo'ldik, lekin iloji bo'lmadi. Qachon qo'ng'iroq qilsak qulay? Shu yerga yozing.",
};

/** The next call as typed: the desk writes times in India. */
const indiaTime = (value: string | null) => (value && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) ? new Date(`${value}:00+05:30`).toISOString() : null);

/** One call or message to the patient, answered or not, and when to try next. */
export async function contactAction(form: FormData) {
  const actor = await actorOr();
  const back = backOf(form, actor);
  const id = String(form.get("id") ?? "");
  const reached = form.get("reached") === "yes";
  const contact: Contact = {
    at: new Date().toISOString(),
    by: actor.name,
    way: CONTACT_WAYS.find((item) => item === form.get("way")) ?? "phone",
    reached,
    language: text(form, "language", 40),
    bestTime: text(form, "bestTime", 80),
    note: text(form, "note", 1000),
  };
  const next = indiaTime(text(form, "next", 20)) ?? (reached ? null : nextTry(Date.now()));
  const said = reached ? "Call noted" : "Noted. It comes back when it is time to try again";
  if (isEnquiry(id)) {
    const { item } = await mine(form);
    await logEnquiryContact(item.key, contact, next);
    if (item.kind === "lead") await (await getDb()).collection<Lead>("leads").updateOne({ _id: item.source, status: "new" }, { $set: { status: "contacted", updatedAt: contact.at } });
    return go(back, said, "contact");
  }
  const found = await deskCase(id);
  if (!found) return go(back, "Someone else holds this now");
  const { record } = found;
  await logCaseContact(record._id, contact, next);
  // After the first missed call only, and only where the patient has an app to read it in.
  if (!reached && record.status !== "draft" && missedTries(record.desk) === 0) {
    await sendPortalMessage(record._id, { name: actor.name, direction: "outbound" }, MISSED[record.locale as keyof typeof MISSED] ?? MISSED.en).catch(() => undefined);
  }
  go(back, said, "contact");
}

/** Emails the patient a link back to their unfinished form; two at most, the automatic ones included. */
export async function remindAction(form: FormData) {
  const found = await deskCase(String(form.get("id") ?? ""));
  const actor = found?.actor ?? (await actorOr());
  const result = found ? await sendReminder(found.record as PatientCase) : null;
  go(backOf(form, actor), result === null ? "Case not found" : { sent: "Reminder sent", enough: "Two reminders were sent already: please call", "no-email": "No email address, or email is not set up", failed: "The email could not be sent" }[result], "contact");
}

/** Opens an unfinished case once somebody has spoken to the patient. */
export async function openDraftAction(form: FormData) {
  const found = await deskCase(String(form.get("id") ?? ""));
  const actor = found?.actor ?? (await actorOr());
  const back = backOf(form, actor);
  if (!found || found.record.status !== "draft") return go(back, "This case is open already");
  if (found.record.intake && !found.record.consentAt) return go(back, "The patient has not agreed to share their reports yet", "contact");
  if (!reachedAt(found.record.desk)) return go(back, "Speak to the patient first and note the call", "contact");
  const result = await openForPatient(found.record as PatientCase, actor.name);
  go(back, result === "opened" ? "Case opened: the plan is being written" : result === "gone" ? "This case is open already" : `Still missing: ${result.join(", ")}`, "contact");
}

// ---------------------------------------------------------------- the plan, from the desk

export async function deskPlanAction(form: FormData) {
  const found = await deskCase(String(form.get("id") ?? ""));
  const actor = found?.actor ?? (await actorOr());
  const back = backOf(form, actor);
  if (!found) return go(back, "Case not found");
  if (form.get("again")) {
    const result = await replanCase(found.record._id, { force: true });
    return go(back, { started: "Planning again: look back in a minute", busy: "Already planning", limit: "Limit reached", missing: "Case not found", off: "The planner is switched off in Settings" }[result], "plan");
  }
  const understanding = text(form, "understanding", 3000);
  if (!understanding) return go(back, "Write what you understood first", "plan");
  const lines = (name: string) => String(form.get(name) ?? "").split("\n").map((line) => line.trim()).filter(Boolean).slice(0, 12);
  const count = (name: string) => {
    const raw = text(form, name, 4);
    const value = raw === null ? Number.NaN : Number(raw);
    return Number.isFinite(value) && value >= 0 && value < 400 ? value : null;
  };
  await writePlanByHand(
    found.record._id,
    { understanding, diseaseCode: text(form, "diseaseCode", 40), treatmentCode: text(form, "treatmentCode", 40), city: text(form, "city", 80), inpatientNights: count("inpatientNights"), daysInCountry: count("daysInCountry"), packages: form.getAll("packages").map(String), questions: lines("questions"), missing: lines("missing"), redFlag: text(form, "redFlag", 600) },
    actor.name,
  );
  go(back, "Plan saved, the patient has been told", "plan");
}

// ---------------------------------------------------------------- enquiries

export async function enquiryReplyAction(form: FormData) {
  const { actor, item } = await mine(form);
  const message = text(form, "text", 2000);
  const back = backOf(form, actor);
  if (!message) return go(back, "Write a message first");
  const sent = item.kind === "web" ? await coordinatorReply(item.source, message).catch(() => false) : item.kind === "telegram" ? await sendCoordinatorReply(Number(item.source), "patient", message, item.caseReference).catch(() => false) : false;
  go(back, sent ? "Sent" : "Could not send on this channel");
}

export async function enquiryCloseAction(form: FormData) {
  const { actor, item } = await mine(form);
  const why = text(form, "why", 300);
  if (!why) return go(backOf(form, actor), "Say why it can be closed");
  await closeEnquiry(item.key, why);
  if (item.kind === "lead") await (await getDb()).collection<Lead>("leads").updateOne({ _id: item.source }, { $set: { status: "lost", note: why, updatedAt: new Date().toISOString() } });
  go(actor.kind === "admin" ? "/admin/queue" : "/coordinator", "Closed. It comes back if they write again");
}

/** Turns an enquiry into a case, with what is known, the files sent in the chat and the calls so far. */
export async function enquiryCaseAction(form: FormData) {
  const { actor, item } = await mine(form);
  const back = backOf(form, actor);
  const [name, phone, country, need] = [text(form, "name", 120), text(form, "phone", 40), text(form, "country", 80), text(form, "need", 2000)];
  if (!name || !phone || !country) return go(back, "Name, mobile and country are needed");
  const known = item.hold?.caseReference ?? item.caseReference;
  if (known) return go(back, `This is already case ${known}`);
  const record = await createCase({
    locale: ["en", "ru", "uz"].includes(String(form.get("locale"))) ? String(form.get("locale")) : "en",
    patient: { name, phone, country, email: text(form, "email", 160) },
    statedNeed: need?.slice(0, 120) ?? null,
    intakeRoute: "description",
    description: need,
    answers: null,
    reports: [],
    source: "coordinator",
    referredBy: null,
  });
  await closeEnquiry(item.key, "Opened as a case", record._id);
  if (!record.duplicate) {
    const owner = item.hold?.coordinatorId ?? null;
    if (owner) await setCare(record._id, { coordinatorId: owner }, "coordinator");
    if (item.hold?.desk?.contacts?.length) await (await getDb()).collection<JourneyCase>("cases").updateOne({ _id: record._id } as never, { $set: { "desk.contacts": item.hold.desk.contacts } } as never);
    if (item.kind === "web") await copyChatFiles(item.source, record._id).catch((error) => console.error("[shifain] could not copy a chat's files to", record._id, error));
    if (item.kind === "lead") await convertLead(item.source, record);
  }
  go(casePage(actor, record._id), record.duplicate ? "This case was opened a moment ago" : "Case opened");
}

async function copyChatFiles(session: string, reference: string): Promise<void> {
  const chat = await findWebIntake(session);
  const files: File[] = [];
  for (const upload of (chat?.uploads ?? []).slice(0, 5)) {
    const file = await readWebIntakeFile(upload.id);
    if (file) files.push(new File([new Uint8Array(file.data)], file.fileName, { type: file.mimeType }));
  }
  if (files.length) await addCaseFiles(reference, files, { source: "patient", kind: "report" }, "coordinator");
}

/** The lead is done, and the partner who sent it is credited with the case. */
async function convertLead(id: string, record: PatientCase): Promise<void> {
  const db = await getDb();
  const lead = await db.collection<Lead>("leads").findOneAndUpdate({ _id: id }, { $set: { status: "converted", caseReference: record._id, updatedAt: new Date().toISOString() } }, { returnDocument: "after" });
  const partner = lead?.partnerUserId ? await db.collection<PartnerUser>("partner_users").findOne({ _id: lead.partnerUserId }) : null;
  if (partner) await attributeCase({ record, partner, channel: "manual", by: "desk" }).catch(() => undefined);
}
