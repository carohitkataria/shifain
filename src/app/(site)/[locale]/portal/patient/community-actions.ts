"use server";

import { redirect } from "next/navigation";
import { loadPortal } from "@/lib/patient-portal";
import {
  decideRequest,
  myProfile,
  removeConnection,
  sendChat,
  sendRequest,
  updateProfile,
  withdrawRequest,
} from "@/lib/community";
import { isListed } from "@/lib/community-rules";
import { allowHit } from "@/lib/rate-limit";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n";

/**
 * Connections actions. Each one reads who is signed in again (loadPortal sends
 * anyone else to sign in), checks the rules on fresh data, and returns to the
 * Connections screen with a short note (ok=…) or what went wrong (err=…).
 */

const ID = /^pr_[a-f0-9]{18}$/;

function localeOf(formData: FormData): Locale {
  const value = String(formData.get("locale") ?? "");
  return isLocale(value) ? value : DEFAULT_LOCALE;
}
const field = (formData: FormData, name: string, max: number) => String(formData.get(name) ?? "").trim().slice(0, max);
const otherOf = (formData: FormData) => {
  const value = field(formData, "other", 40);
  return ID.test(value) ? value : null;
};

async function me(formData: FormData) {
  const locale = localeOf(formData);
  const portal = await loadPortal(locale);
  const profile = await myProfile(portal);
  return { locale, profile };
}

const back = (locale: Locale, tab: string, note: string, extra = "") =>
  `/${locale}/portal/patient/companions?tab=${tab}&${note}${extra ? `&${extra}` : ""}`;

export async function connectAction(formData: FormData) {
  const { locale, profile } = await me(formData);
  const other = otherOf(formData);
  // Someone who asks to connect is seen by the other person, so they must have joined too.
  if (!other || !isListed(profile) || !allowHit(`community-request:${profile._id}`, 30, 60 * 60_000)) redirect(back(locale, "people", "err=generic"));
  const result = await sendRequest(profile._id, other);
  if (!result.ok) redirect(back(locale, "people", `err=${result.reason === "blocked" ? "blocked" : result.reason === "private" ? "private" : "generic"}`));
  redirect(back(locale, "people", "ok=sent"));
}

export async function withdrawAction(formData: FormData) {
  const { locale, profile } = await me(formData);
  const other = otherOf(formData);
  if (other) await withdrawRequest(profile._id, other);
  redirect(back(locale, "requests", "ok=withdrawn"));
}

/** Accept, or reject (the screen showed the seven-day notice before this was sent). */
export async function decideAction(formData: FormData) {
  const { locale, profile } = await me(formData);
  const other = otherOf(formData);
  const accept = formData.get("decision") === "accept";
  const changed = other ? await decideRequest(profile._id, other, accept) : false;
  if (!changed) redirect(back(locale, "requests", "err=generic"));
  redirect(accept ? back(locale, "connections", "ok=accepted") : back(locale, "requests", "ok=rejected"));
}

export async function removeConnectionAction(formData: FormData) {
  const { locale, profile } = await me(formData);
  const other = otherOf(formData);
  if (other) await removeConnection(profile._id, other);
  redirect(back(locale, "connections", "ok=removed"));
}

export async function chatAction(formData: FormData) {
  const { locale, profile } = await me(formData);
  const other = otherOf(formData);
  if (!other) redirect(back(locale, "connections", "err=generic"));
  if (!allowHit(`community-chat:${profile._id}`, 30, 10 * 60_000)) redirect(back(locale, "connections", "err=slow", `chat=${other}`));
  await sendChat(profile._id, other, String(formData.get("text") ?? ""));
  redirect(back(locale, "connections", "sent=1", `chat=${other}`));
}

export async function saveProfileAction(formData: FormData) {
  const { locale, profile } = await me(formData);
  const name = field(formData, "name", 80);
  await updateProfile(profile._id, {
    name: name || profile.name,
    city: field(formData, "city", 80) || null,
    country: field(formData, "country", 80) || null,
    optedInAt: formData.get("listed") === "on" ? (profile.optedInAt ?? new Date().toISOString()) : null,
  });
  redirect(back(locale, formData.get("from") === "join" ? "people" : "profile", "ok=saved"));
}
