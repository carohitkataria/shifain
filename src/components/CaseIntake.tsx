"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CASE_CARDS, LONG_FIELDS, REQUIRED_FIELDS, type CaseField, type CaseLab, type GapField } from "@/lib/case-reader-rules";
import { countryOptions, OTHER_COUNTRY } from "@/lib/countries";
import { INTAKE as C } from "@/lib/intake-flow-copy";
import { t } from "@/lib/localize";
import type { L } from "@/lib/content-types";
import { LOCALE_META, type Locale } from "@/lib/i18n";
import type { DraftView } from "@/lib/intake-flow";
import { trackEvent } from "./SiteTracking";
import { Icon } from "./Icon";

type Stage = "start" | "words" | "reading" | "review" | "questions" | "verify" | "opening";
type Item = { key: string; name: string; state: "waiting" | "now" | "done" | "kept" | "failed"; label: string; why?: keyof typeof C.fileProblem };
type Code = { status: "sent"; via: "sms" | "whatsapp" | "telegram" | null } | { status: "dev"; code: string } | { status: "failed" | "invalid" | "none" };

const MAX_FILES = 10;
const MAX_FILE = 14 * 1024 * 1024;
const MAX_TOTAL = 25 * 1024 * 1024;
const ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,application/pdf,image/*";

const input =
  "w-full min-w-0 min-h-12 rounded-xl border bg-white px-3.5 py-2.5 text-base text-ink placeholder:text-ink-muted transition-colors focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand-tint sm:text-sm";
const plain = `${input} border-line`;
const main = "btn btn-primary min-h-12 w-full justify-center text-center";
const quiet = "min-h-11 rounded-xl px-3 text-sm font-bold text-brand hover:bg-brand-tint";

async function post(body: Record<string, unknown>) {
  const response = await fetch("/api/intake", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = (await response.json().catch(() => ({}))) as { draft?: DraftView | null; error?: string; missing?: CaseField[]; code?: Code; next?: string; sent?: boolean };
  return { ok: response.ok, ...data };
}

/** The browser's own speech recognition, where there is one. */
type Recognition = { lang: string; continuous: boolean; interimResults: boolean; start(): void; stop(): void; onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };
const recogniser = () => {
  if (typeof window === "undefined") return null;
  const scope = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
};

/**
 * Opening a case, one screen at a time: send the reports (or tell us the
 * problem), check what was read, answer up to three questions, confirm the
 * mobile number. The case and the account open together at the end.
 */
export function CaseIntake({ locale, requested }: { locale: Locale; requested?: { hospitalId?: string; doctorId?: string } }) {
  const [stage, setStage] = useState<Stage>("start");
  const [waiting, setWaiting] = useState<DraftView | null>(null);
  const [draft, setDraft] = useState<DraftView | null>(null);
  const [consent, setConsent] = useState(false);
  const [needConsent, setNeedConsent] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [words, setWords] = useState("");
  const [values, setValues] = useState<Partial<Record<CaseField, string>>>({});
  const [labs, setLabs] = useState<Record<string, string>>({});
  const [helper, setHelper] = useState<{ on: boolean; name: string; relation: string }>({ on: false, name: "", relation: "" });
  const [questions, setQuestions] = useState<GapField[]>([]);
  const [question, setQuestion] = useState(0);
  const [missing, setMissing] = useState<CaseField[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<L | null>(null);
  const [website, setWebsite] = useState("");
  const picker = useRef<HTMLInputElement>(null);
  const top = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  useEffect(() => {
    let gone = false;
    fetch("/api/intake", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { draft?: DraftView | null } | null) => {
        if (!gone && data?.draft && (data.draft.file.files.length || data.draft.words)) setWaiting(data.draft);
      })
      .catch(() => undefined);
    return () => {
      gone = true;
    };
  }, []);

  // Each new screen starts at its heading, for the eye and for a screen reader.
  useEffect(() => {
    if (!moved.current) {
      moved.current = stage !== "start";
      if (!moved.current) return;
    }
    top.current?.focus({ preventScroll: true });
    top.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [stage, question]);

  const take = useCallback((next: DraftView) => {
    setDraft(next);
    setValues(next.file.values);
    setLabs({});
    setWords(next.words ?? "");
    setHelper({ on: Boolean(next.helper), name: next.helper?.name ?? "", relation: next.helper?.relation ?? "" });
  }, []);

  const fail = (why?: string) => setError(why === "slow" ? C.slow : why === "consent" ? C.consentNeeded : C.error);

  /** The draft exists from the moment there is something to keep, never before the patient agreed. */
  const ensureDraft = async (): Promise<boolean> => {
    if (draft) return true;
    const answer = await post({ action: "start", locale, consent, website, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, ...requested });
    if (!answer.ok || !answer.draft) {
      fail(answer.error);
      return false;
    }
    take(answer.draft);
    return true;
  };

  const refresh = async () => {
    const data = (await fetch("/api/intake", { cache: "no-store" }).then((response) => response.json())) as { draft?: DraftView | null };
    if (data.draft) take(data.draft);
    return data.draft ?? null;
  };

  const askConsent = (go: () => void) => {
    if (consent || draft) return go();
    setNeedConsent(true);
    document.getElementById("intake-consent")?.focus();
  };

  const readFiles = async (list: FileList | null) => {
    const files = Array.from(list ?? []);
    if (picker.current) picker.current.value = "";
    if (!files.length) return;
    setError(null);
    const held = draft?.file.files.length ?? 0;
    let total = 0;
    const queue: { file: File; item: Item }[] = files.map((file, index) => {
      total += file.size;
      const why = index + held >= MAX_FILES ? "count" : file.size > MAX_FILE || total > MAX_TOTAL ? "size" : undefined;
      return { file, item: { key: `${file.name}-${index}-${Date.now()}`, name: file.name, state: why ? "failed" : "waiting", label: file.name, why } };
    });
    setItems(queue.map((entry) => entry.item));
    setStage("reading");
    if (!(await ensureDraft().catch(() => false))) {
      setStage("start");
      return;
    }
    const mark = (key: string, change: Partial<Item>) => setItems((current) => current.map((item) => (item.key === key ? { ...item, ...change } : item)));
    const todo = queue.filter((entry) => entry.item.state === "waiting");
    const worker = async () => {
      for (let entry = todo.shift(); entry; entry = todo.shift()) {
        const { file, item } = entry;
        mark(item.key, { state: "now" });
        const form = new FormData();
        form.set("file", file);
        form.set("locale", locale);
        try {
          const response = await fetch("/api/intake/file", { method: "POST", body: form });
          const data = (await response.json()) as { title?: string; date?: string | null; readable?: boolean; error?: string };
          if (!response.ok) {
            if (data.error === "slow") setError(C.slow);
            mark(item.key, { state: "failed", why: data.error && data.error in C.fileProblem ? (data.error as Item["why"]) : "store" });
          } else {
            mark(item.key, data.readable ? { state: "done", label: [data.title, data.date ? fmtDate(data.date, locale) : ""].filter(Boolean).join(", ") || file.name } : { state: "kept" });
          }
        } catch {
          mark(item.key, { state: "failed", why: "store" });
        }
      }
    };
    // Two at a time: quicker than one by one, and gentle on a phone's connection.
    await Promise.all([worker(), worker()]);
    const next = await refresh().catch(() => null);
    if (next?.file.files.length || next?.words) setStage("review");
  };

  const sendWords = async () => {
    if (words.trim().length < 8) {
      setError(C.words.needed);
      return;
    }
    setError(null);
    setBusy(true);
    setItems([{ key: "words", name: "", state: "now", label: t(C.reading.words, locale) }]);
    setStage("reading");
    try {
      if (!(await ensureDraft())) return setStage("words");
      const answer = await post({ action: "words", words, locale });
      if (!answer.ok || !answer.draft) {
        fail(answer.error);
        return setStage("words");
      }
      take(answer.draft);
      setStage("review");
    } catch {
      fail();
      setStage("words");
    } finally {
      setBusy(false);
    }
  };

  const save = async (more: Partial<Record<CaseField, string>> = {}) => post({ action: "save", values: { ...values, ...more }, labs, helper: helper.on ? { name: helper.name, relation: helper.relation } : null });

  const confirmReview = async () => {
    setBusy(true);
    setError(null);
    try {
      const answer = await save();
      if (!answer.ok || !answer.draft) return fail(answer.error);
      setDraft(answer.draft);
      setMissing(answer.missing ?? []);
      if (answer.missing?.length) {
        document.getElementById(`f-${answer.missing[0]}`)?.focus();
        return;
      }
      setQuestions(answer.draft.questions);
      setQuestion(0);
      setStage(answer.draft.questions.length ? "questions" : "verify");
    } catch {
      fail();
    } finally {
      setBusy(false);
    }
  };

  const answerQuestion = async (text: string) => {
    const field = questions[question];
    if (text.trim()) {
      const next = { ...values, [field]: text.trim() };
      setValues(next);
      await save({ [field]: text.trim() }).catch(() => undefined);
    }
    if (question + 1 < questions.length) setQuestion(question + 1);
    else setStage("verify");
  };

  const heading = (text: string) => (
    <h2 ref={top} tabIndex={-1} className="scroll-mt-28 text-lg font-extrabold leading-snug text-ink outline-none">
      {text}
    </h2>
  );

  return (
    <div className="flex flex-col gap-4">
      <input type="text" name="website" value={website} onChange={(event) => setWebsite(event.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[10000px] h-px w-px" />
      <input ref={picker} type="file" multiple accept={ACCEPT} className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(event) => void readFiles(event.target.files)} data-testid="report-picker" />
      {error ? (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium leading-relaxed text-red-700">
          {t(error, locale)}
        </p>
      ) : null}

      {stage === "start" ? (
        <>
          {waiting && !draft ? (
            <div className="rounded-xl border border-brand/30 bg-brand-tint p-4">
              <p className="text-sm font-bold text-ink">{t(C.later.resume, locale)}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className="btn btn-primary !py-2.5 text-sm" onClick={() => { take(waiting); setConsent(true); setStage("review"); }}>
                  {t(C.later.continue, locale)}
                </button>
                <button type="button" className={quiet} onClick={() => { setWaiting(null); void post({ action: "forget" }); }}>
                  {t(C.later.fresh, locale)}
                </button>
              </div>
            </div>
          ) : null}
          {heading(t(C.title, locale))}
          <p className="-mt-2 text-sm leading-relaxed text-ink-soft">{t(C.lead, locale)}</p>
          <div>
            <label className={`flex cursor-pointer gap-3 rounded-xl border p-3 text-[13px] leading-relaxed text-ink-soft ${needConsent && !consent ? "border-red-500 bg-red-50" : "border-line bg-white"}`}>
              <input id="intake-consent" type="checkbox" checked={consent} onChange={(event) => { setConsent(event.target.checked); setNeedConsent(false); }} aria-describedby={needConsent && !consent ? "consent-error" : undefined} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-brand)]" />
              <span>
                {t(C.consent, locale)}{" "}
                <a href={`/${locale}/privacy`} target="_blank" rel="noopener" className="font-semibold text-brand underline underline-offset-2">
                  {t(C.privacy, locale)}
                </a>
              </span>
            </label>
            {needConsent && !consent ? (
              <p id="consent-error" role="alert" className="mt-1.5 text-sm font-medium text-red-600">
                {t(C.consentNeeded, locale)}
              </p>
            ) : null}
          </div>
          <button type="button" className={`${main} !min-h-14 text-base`} onClick={() => askConsent(() => picker.current?.click())}>
            <Icon name="upload" className="h-5 w-5" />
            {t(C.upload, locale)}
          </button>
          <p className="-mt-2 text-center text-xs text-ink-muted">{t(C.uploadHint, locale)}</p>
          <button type="button" className="btn btn-secondary min-h-12 w-full justify-center border border-line text-center text-sm" onClick={() => askConsent(() => setStage("words"))}>
            {t(C.tell, locale)}
          </button>
          <p className="text-center text-xs leading-relaxed text-ink-muted">{t(C.timeline, locale)}</p>
        </>
      ) : null}

      {stage === "words" ? (
        <>
          {heading(t(C.words.title, locale))}
          <p className="-mt-2 text-sm text-ink-soft">{t(C.words.lead, locale)}</p>
          <Speech locale={locale} value={words} onChange={setWords} label={t(C.words.title, locale)} placeholder={t(C.words.placeholder, locale)} rows={5} />
          <button type="button" className={main} disabled={busy} onClick={() => void sendWords()}>
            {t(C.next, locale)}
          </button>
          <button type="button" className={quiet} onClick={() => setStage(draft ? "review" : "start")}>
            {t(C.back, locale)}
          </button>
        </>
      ) : null}

      {stage === "reading" ? (
        <>
          {heading(t(C.reading.title, locale))}
          <ul className="space-y-2" aria-live="polite">
            {items.map((item) => (
              <li key={item.key} className="flex items-center gap-3 rounded-xl border border-line bg-white px-3 py-2.5 text-sm">
                {item.state === "now" ? (
                  <span aria-hidden="true" className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-brand-tint border-t-brand motion-reduce:animate-none" />
                ) : (
                  <Icon name={item.state === "done" ? "check" : item.state === "failed" ? "close" : "clipboard"} className={`h-5 w-5 shrink-0 ${item.state === "done" ? "text-leaf" : item.state === "failed" ? "text-red-600" : "text-ink-muted"}`} />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-ink">{item.label}</span>
                  <span className="block text-xs text-ink-muted">
                    {t(item.state === "failed" ? C.fileProblem[item.why ?? "store"] : item.state === "kept" ? C.reading.kept : item.state === "done" ? C.reading.done : item.state === "now" ? C.reading.now : C.reading.waiting, locale)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-ink-muted">{t(C.reading.stay, locale)}</p>
          {items.length > 0 && items.every((item) => item.state === "failed") ? (
            <button type="button" className={main} onClick={() => setStage(draft?.file.files.length ? "review" : "start")}>
              {t(C.back, locale)}
            </button>
          ) : null}
        </>
      ) : null}

      {stage === "review" && draft ? (
        <Review
          draft={draft}
          locale={locale}
          values={values}
          setValue={(field, value) => { setValues((current) => ({ ...current, [field]: value })); setMissing((current) => current.filter((item) => item !== field)); }}
          labs={labs}
          setLab={(id, value) => setLabs((current) => ({ ...current, [id]: value }))}
          helper={helper}
          setHelper={setHelper}
          missing={missing}
          refused={items.filter((item) => item.state === "failed")}
          busy={busy}
          heading={heading(t(C.review.title, locale))}
          onConfirm={() => void confirmReview()}
          onAdd={() => picker.current?.click()}
          onRemove={async (fileId) => {
            await save().catch(() => undefined);
            const answer = await post({ action: "remove-file", fileId }).catch(() => null);
            if (answer?.draft) take(answer.draft);
          }}
        />
      ) : null}

      {stage === "questions" ? (
        <Question key={questions[question]} field={questions[question]} index={question} total={questions.length} locale={locale} heading={heading} onAnswer={(text) => void answerQuestion(text)} />
      ) : null}

      {stage === "verify" && draft ? (
        <Verify
          locale={locale}
          phone={values.phone ?? ""}
          email={draft.email}
          signedIn={draft.signedIn}
          heading={heading(t(C.verify.title, locale))}
          onChangePhone={() => setStage("review")}
          onOpen={(next) => {
            // A plan request is the site's main conversion. Sent only if the visitor accepted analytics.
            trackEvent("generate_lead", { route: draft.file.files.length ? "reports" : "description" });
            setStage("opening");
            window.location.assign(next);
          }}
        />
      ) : null}

      {stage === "opening" ? heading(t(C.opened, locale)) : null}

      {draft && (stage === "review" || stage === "questions" || stage === "verify") ? <Later locale={locale} email={draft.email} /> : null}
    </div>
  );
}

const fmtDate = (date: string, locale: Locale) => {
  try {
    return new Intl.DateTimeFormat(LOCALE_META[locale].htmlLang, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
  } catch {
    return date;
  }
};

const LISTEN: Partial<Record<Locale, string>> = { en: "en-US", ru: "ru-RU", uz: "uz-UZ", oz: "uz-UZ" };

/** A box to write in, with a microphone where the browser can listen. */
function Speech({ locale, value, onChange, label, placeholder, rows }: { locale: Locale; value: string; onChange: (value: string) => void; label: string; placeholder?: string; rows: number }) {
  const [can, setCan] = useState(false);
  const [on, setOn] = useState(false);
  const active = useRef<Recognition | null>(null);
  useEffect(() => {
    setCan(Boolean(recogniser()));
    return () => active.current?.stop();
  }, []);
  const toggle = () => {
    if (on) return active.current?.stop();
    const Kind = recogniser();
    if (!Kind) return;
    const listener = new Kind();
    const before = value ? `${value.trim()} ` : "";
    listener.lang = LISTEN[locale] ?? LOCALE_META[locale].htmlLang;
    listener.continuous = true;
    listener.interimResults = true;
    listener.onresult = (event) => onChange(before + Array.from(event.results).map((result) => result[0].transcript).join(" ").replace(/\s+/g, " ").trim());
    listener.onend = () => setOn(false);
    listener.onerror = () => setOn(false);
    active.current = listener;
    listener.start();
    setOn(true);
  };
  return (
    <div>
      <textarea aria-label={label} rows={rows} value={value} maxLength={6000} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className={plain} />
      {can ? (
        <button type="button" onClick={toggle} aria-pressed={on} className={`mt-1 inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-bold ${on ? "bg-red-50 text-red-700" : "text-brand hover:bg-brand-tint"}`}>
          <Icon name="mic" className="h-4 w-4" />
          {t(on ? C.words.stop : C.words.speak, locale)}
        </button>
      ) : null}
    </div>
  );
}

function Review(props: {
  draft: DraftView;
  locale: Locale;
  values: Partial<Record<CaseField, string>>;
  setValue: (field: CaseField, value: string) => void;
  labs: Record<string, string>;
  setLab: (id: string, value: string) => void;
  helper: { on: boolean; name: string; relation: string };
  setHelper: (helper: { on: boolean; name: string; relation: string }) => void;
  missing: CaseField[];
  /** Files of the last upload that could not be kept, so none disappears unnoticed. */
  refused: Item[];
  busy: boolean;
  heading: React.ReactNode;
  onConfirm: () => void;
  onAdd: () => void;
  onRemove: (fileId: string) => void;
}) {
  const { draft, locale, values, setValue, missing, helper, setHelper } = props;
  const { file } = draft;
  const [editing, setEditing] = useState<string | null>(null);
  const [right, setRight] = useState<CaseField[]>([]);
  const marked = CASE_CARDS.flatMap((card) => card.fields).some((field) => file.marks[field]) || file.labs.some((lab) => lab.mark);
  const pageLink = (fileId: string, page: number | null) => (/^[a-f0-9]{12}$/.test(fileId) ? `/api/intake/file?id=${fileId}${page ? `#page=${page}` : ""}` : null);

  const fieldRow = (field: CaseField, open: boolean) => {
    const value = values[field] ?? "";
    const untouched = value === file.values[field];
    const isMissing = missing.includes(field) || (REQUIRED_FIELDS.includes(field) && !value.trim());
    const mark = isMissing ? { level: "red" as const, why: "missing" as const } : untouched && !right.includes(field) ? file.marks[field] : undefined;
    const long = LONG_FIELDS.includes(field);
    const tone = mark?.level === "red" ? "border-red-500 bg-red-50" : mark ? "border-amber-500 bg-amber-50" : "border-line bg-white";
    const source = file.sources[field];
    const link = source ? pageLink(source.fileId, source.page) : null;
    const id = `f-${field}`;
    if (!open && !mark && !(REQUIRED_FIELDS.includes(field) && !untouched)) {
      return (
        <div key={field} className="grid gap-0.5 py-2 sm:grid-cols-[11rem_1fr] sm:gap-3">
          <dt className="text-xs font-semibold text-ink-muted sm:pt-0.5">{t(C.fields[field], locale)}</dt>
          <dd className={`whitespace-pre-line text-sm ${value ? "text-ink" : "text-ink-muted"}`}>
            {field === "sex" && value ? t(C.sexes[value as "female" | "male"] ?? C.sexes.female, locale) : field === "country" && value ? countryOptions(locale).find((item) => item.value === value)?.label ?? value : value || t(C.review.notStated, locale)}
          </dd>
        </div>
      );
    }
    const shared = { id, value, "aria-invalid": mark?.level === "red" || undefined, "aria-describedby": mark ? `${id}-why` : undefined, className: `${input} ${tone}` };
    return (
      <div key={field} className="py-2">
        <dt>
          <label htmlFor={id} className="mb-1 block text-sm font-semibold text-ink">
            {t(C.fields[field], locale)}
          </label>
        </dt>
        <dd>
          {field === "country" ? (
            <select {...shared} onChange={(event) => setValue(field, event.target.value)}>
              <option value="">—</option>
              {countryOptions(locale).map((option) => (
                <option key={option.code} value={option.value}>
                  {option.label}
                </option>
              ))}
              <option value="Other">{t(OTHER_COUNTRY as L, locale)}</option>
            </select>
          ) : field === "sex" ? (
            <select {...shared} onChange={(event) => setValue(field, event.target.value)}>
              <option value="">—</option>
              <option value="female">{t(C.sexes.female, locale)}</option>
              <option value="male">{t(C.sexes.male, locale)}</option>
            </select>
          ) : long ? (
            <textarea {...shared} rows={Math.min(6, Math.max(2, value.split("\n").length + (value.length > 120 ? 1 : 0)))} onChange={(event) => setValue(field, event.target.value)} />
          ) : (
            <input {...shared} type={field === "phone" ? "tel" : "text"} autoComplete={field === "phone" ? "tel" : "off"} placeholder={field === "phone" ? "+998 90 123 45 67" : undefined} onChange={(event) => setValue(field, event.target.value)} />
          )}
          {mark ? (
            <div id={`${id}-why`} className={`mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] font-medium ${mark.level === "red" ? "text-red-700" : "text-amber-800"}`}>
              <span>{t(C.why[mark.why], locale)}</span>
              {field === "name" && file.names.length > 1 ? <span>{t(C.review.otherNames, locale)} {file.names.map((item) => item.name).join(", ")}</span> : null}
              {link ? (
                <a href={link} target="_blank" rel="noopener" className="inline-flex min-h-9 items-center font-bold underline underline-offset-2">
                  {t(C.review.openPage, locale)}
                </a>
              ) : null}
              {mark.level === "amber" ? (
                <button type="button" onClick={() => setRight((current) => [...current, field])} className="min-h-9 rounded-lg bg-white px-3 font-bold text-ink ring-1 ring-line">
                  {t(C.review.ok, locale)}
                </button>
              ) : null}
            </div>
          ) : null}
        </dd>
      </div>
    );
  };

  return (
    <>
      {props.heading}
      <p className="-mt-2 text-sm leading-relaxed text-ink-soft">{t(file.files.some((item) => item.filename) ? C.review.lead : C.review.leadWords, locale)}</p>
      {props.refused.length || file.files.some((item) => item.filename && !item.readable) ? (
        <ul role="status" className="space-y-1 rounded-xl border border-amber-500 bg-amber-50 px-4 py-3 text-[13px] leading-relaxed text-ink">
          {props.refused.map((item) => (
            <li key={item.key}><strong className="break-all">{item.name}</strong>: {t(C.fileProblem[item.why ?? "store"], locale)}</li>
          ))}
          {file.files.filter((item) => item.filename && !item.readable).map((item) => (
            <li key={item.fileId}><strong className="break-all">{item.filename}</strong>: {t(C.reading.kept, locale)}</li>
          ))}
        </ul>
      ) : null}
      {marked ? (
        <ul className="space-y-1 text-[13px] text-ink-soft">
          <li className="flex items-start gap-2"><span aria-hidden="true" className="mt-1 h-3 w-3 shrink-0 rounded-full bg-red-500" />{t(C.review.legendRed, locale)}</li>
          <li className="flex items-start gap-2"><span aria-hidden="true" className="mt-1 h-3 w-3 shrink-0 rounded-full bg-amber-500" />{t(C.review.legendAmber, locale)}</li>
        </ul>
      ) : null}

      {CASE_CARDS.map((card) => (
        <section key={card.key} aria-labelledby={`card-${card.key}`} className="rounded-2xl border border-line bg-white p-4">
          <div className="flex items-center justify-between gap-3">
            <h3 id={`card-${card.key}`} className="font-extrabold text-ink">{t(C.cards[card.key], locale)}</h3>
            <button type="button" aria-expanded={editing === card.key} className={quiet} onClick={() => setEditing(editing === card.key ? null : card.key)}>
              {t(editing === card.key ? DONE : EDIT, locale)}
              <span className="sr-only"> {t(C.cards[card.key], locale)}</span>
            </button>
          </div>
          <dl className="divide-y divide-line/70">{card.fields.map((field) => fieldRow(field, editing === card.key))}</dl>
          {card.key === "patient" ? (
            <div className="mt-2 border-t border-line/70 pt-3">
              <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-ink-soft">
                <input type="checkbox" checked={helper.on} onChange={(event) => setHelper({ ...helper, on: event.target.checked })} className="h-5 w-5 accent-[var(--color-brand)]" />
                {t(C.review.helper, locale)}
              </label>
              {helper.on ? (
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  <input aria-label={t(C.review.helperName, locale)} placeholder={t(C.review.helperName, locale)} value={helper.name} maxLength={120} onChange={(event) => setHelper({ ...helper, name: event.target.value })} className={plain} />
                  <input aria-label={t(C.review.helperRelation, locale)} placeholder={t(C.review.helperRelation, locale)} value={helper.relation} maxLength={60} onChange={(event) => setHelper({ ...helper, relation: event.target.value })} className={plain} />
                </div>
              ) : null}
            </div>
          ) : null}
        </section>
      ))}

      {file.labs.length ? <Labs labs={file.labs} edits={props.labs} setLab={props.setLab} locale={locale} pageLink={pageLink} /> : null}

      <section className="rounded-2xl border border-line bg-white p-4">
        <ul className="space-y-1">
          {file.files.filter((item) => item.filename).map((item) => (
            <li key={item.fileId} className="flex items-center gap-2 text-sm">
              <a href={pageLink(item.fileId, null) ?? "#"} target="_blank" rel="noopener" className="min-w-0 flex-1 truncate py-2 font-semibold text-brand underline-offset-2 hover:underline">
                {item.title ? [item.title, item.date ? fmtDate(item.date, locale) : ""].filter(Boolean).join(", ") : item.filename}
              </a>
              <button type="button" className={quiet} onClick={() => props.onRemove(item.fileId)} aria-label={`${t(C.remove, locale)}: ${item.title || item.filename}`}>
                {t(C.remove, locale)}
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className={quiet} onClick={props.onAdd}>
          + {t(C.addMore, locale)}
        </button>
      </section>

      <button type="button" className={main} disabled={props.busy} onClick={props.onConfirm}>
        {t(C.review.confirm, locale)}
      </button>
    </>
  );
}

const EDIT: L = { en: "Edit", ru: "Изменить", uz: "O'zgartirish" };
const DONE: L = { en: "Done", ru: "Готово", uz: "Tayyor" };

function Labs({ labs, edits, setLab, locale, pageLink }: { labs: CaseLab[]; edits: Record<string, string>; setLab: (id: string, value: string) => void; locale: Locale; pageLink: (fileId: string, page: number | null) => string | null }) {
  const [all, setAll] = useState(false);
  const first = labs.filter((lab) => lab.mark || lab.status === "low" || lab.status === "high");
  const shown = all ? labs : (first.length ? first : labs).slice(0, 8);
  return (
    <section aria-labelledby="card-labs" className="rounded-2xl border border-line bg-white p-4">
      <h3 id="card-labs" className="font-extrabold text-ink">{t(C.cards.labs, locale)}</h3>
      <p className="mt-1 text-[13px] leading-relaxed text-ink-muted">{t(C.labs.note, locale)}</p>
      <ul className="mt-2 divide-y divide-line/70">
        {shown.map((lab) => {
          const value = edits[lab.id] ?? lab.value;
          const mark = edits[lab.id] === undefined ? lab.mark : null;
          const link = pageLink(lab.fileId, lab.page);
          return (
            <li key={lab.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm">
              <span className="min-w-0 flex-1 basis-40">
                <span className="block font-semibold text-ink">{lab.name}</span>
                <span className="block text-xs text-ink-muted">
                  {[lab.date ? fmtDate(lab.date, locale) : "", lab.range ? `${t(C.labs.range, locale)}: ${lab.range}` : ""].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span className="flex items-center gap-1.5">
                <input aria-label={lab.name} value={value} maxLength={60} onChange={(event) => setLab(lab.id, event.target.value)} className={`h-11 w-24 rounded-lg border px-2 text-right text-base font-semibold text-ink sm:text-sm ${mark?.level === "red" ? "border-red-500 bg-red-50" : mark ? "border-amber-500 bg-amber-50" : "border-line bg-white"}`} />
                <span className="text-xs text-ink-muted">{lab.unit}</span>
              </span>
              {mark ? (
                <span className={`basis-full text-[13px] font-medium ${mark.level === "red" ? "text-red-700" : "text-amber-800"}`}>
                  {t(C.why[mark.why], locale)}{" "}
                  {link ? <a href={link} target="_blank" rel="noopener" className="font-bold underline underline-offset-2">{t(C.review.openPage, locale)}</a> : null}
                </span>
              ) : edits[lab.id] === undefined && (lab.status === "low" || lab.status === "high") ? (
                <span className="basis-full text-[13px] font-medium text-ink-soft">{t(C.labs.out, locale)}</span>
              ) : null}
            </li>
          );
        })}
      </ul>
      {labs.length > shown.length ? (
        <button type="button" className={quiet} onClick={() => setAll(true)}>
          {t(C.labs.all, locale)} ({labs.length})
        </button>
      ) : null}
      <p className="mt-1 text-xs text-ink-muted">{t(C.labs.clear, locale)}</p>
    </section>
  );
}

function Question({ field, index, total, locale, heading, onAnswer }: { field: GapField; index: number; total: number; locale: Locale; heading: (text: string) => React.ReactNode; onAnswer: (text: string) => void }) {
  const [text, setText] = useState("");
  const yesNo = field === "diabetes" || field === "bloodPressure";
  return (
    <>
      <p className="text-xs font-bold uppercase tracking-wide text-brand">
        {t(C.questions.title, locale)} {index + 1} {t(C.questions.of, locale)} {total}
      </p>
      {heading(t(C.questions[field], locale))}
      {yesNo ? (
        <div className="grid gap-2 sm:grid-cols-3">
          {(["yes", "no", "unknown"] as const).map((answer) => (
            <button key={answer} type="button" className="btn btn-secondary min-h-12 justify-center border border-line" onClick={() => onAnswer(t(C.questions[answer], locale))}>
              {t(C.questions[answer], locale)}
            </button>
          ))}
        </div>
      ) : (
        <>
          <Speech locale={locale} value={text} onChange={setText} label={t(C.questions[field], locale)} rows={3} />
          <button type="button" className={main} onClick={() => onAnswer(text)}>
            {t(C.next, locale)}
          </button>
        </>
      )}
      <button type="button" className={quiet} onClick={() => onAnswer("")}>
        {t(C.skip, locale)}
      </button>
    </>
  );
}

function Verify({ locale, phone, email, signedIn, heading, onChangePhone, onOpen }: { locale: Locale; phone: string; email: string; signedIn: boolean; heading: React.ReactNode; onChangePhone: () => void; onOpen: (next: string) => void }) {
  const [address, setAddress] = useState(email);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState<Code | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<L | null>(null);
  const V = C.verify;

  const open = async (value = code) => {
    if (password && password.length < 8) return setError(V.badPassword);
    setBusy(true);
    setError(null);
    try {
      const answer = await post({ action: "confirm", locale, code: value, password });
      if (answer.ok && answer.next) return onOpen(answer.next);
      setError(answer.error === "code" ? V.wrong : answer.error === "password" ? V.badPassword : answer.error === "known" ? V.known : answer.error === "slow" ? C.slow : C.error);
    } catch {
      setError(C.error);
    }
    setBusy(false);
  };
  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      const answer = await post({ action: "code", locale, email: address });
      if (!answer.ok || !answer.code) setError(answer.error === "slow" ? C.slow : answer.error === "missing" ? V.invalid : C.error);
      else {
        setSent(answer.code);
        if (answer.code.status === "invalid") setError(V.invalid);
        if (answer.code.status === "none") return await open("");
      }
    } catch {
      setError(C.error);
    }
    setBusy(false);
  };

  const entering = sent?.status === "sent" || sent?.status === "dev";
  return (
    <>
      {heading}
      <p className="-mt-2 text-sm leading-relaxed text-ink-soft">{t(signedIn ? V.leadSignedIn : V.lead, locale).replace("{phone}", phone)}</p>
      {!signedIn ? (
        <button type="button" className={`${quiet} -mt-2 self-start`} onClick={onChangePhone}>
          {t(V.changePhone, locale)}
        </button>
      ) : null}
      {error ? <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{t(error, locale)}</p> : null}
      {!entering && sent?.status !== "failed" ? (
        <>
          {!signedIn ? (
            <label className="block">
              <span className="mb-1 block text-sm font-semibold text-ink">{t(V.email, locale)}</span>
              <input type="email" autoComplete="email" value={address} onChange={(event) => setAddress(event.target.value)} className={plain} />
            </label>
          ) : null}
          <button type="button" className={main} disabled={busy} onClick={() => void send()}>
            {t(signedIn ? V.open : V.send, locale)}
          </button>
        </>
      ) : null}
      {sent?.status === "failed" ? (
        <>
          <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-900">{t(V.failed, locale)}</p>
          <button type="button" className={main} disabled={busy} onClick={() => void open("")}>
            {t(V.open, locale)}
          </button>
        </>
      ) : null}
      {entering ? (
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void open();
          }}
        >
          <p role="status" className="text-sm font-semibold text-leaf">
            {t(V.sent, locale)} {sent.status === "sent" && sent.via ? t(V.via[sent.via], locale) : null}
            {sent.status === "dev" ? `${t(V.dev, locale)}: ${sent.code}` : null}
          </p>
          <label className="block">
            <span className="mb-1 block text-sm font-semibold text-ink">{t(V.code, locale)}</span>
            <input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required value={code} onChange={(event) => setCode(event.target.value)} className={`${plain} text-center text-xl font-bold tracking-[0.3em]`} />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-semibold text-ink">{t(V.password, locale)}</span>
            <input name="password" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} className={plain} />
            <span className="mt-1 block text-xs text-ink-muted">{t(V.passwordHint, locale)}</span>
          </label>
          <button type="submit" className={main} disabled={busy}>
            {t(V.open, locale)}
          </button>
          <button type="button" className={quiet} disabled={busy} onClick={() => void send()}>
            {t(V.again, locale)}
          </button>
        </form>
      ) : null}
    </>
  );
}

function Later({ locale, email }: { locale: Locale; email: string }) {
  const [open, setOpen] = useState(false);
  const [address, setAddress] = useState(email);
  const [result, setResult] = useState<boolean | null>(null);
  if (!open)
    return (
      <button type="button" className={`${quiet} self-center`} onClick={() => setOpen(true)}>
        {t(C.later.open, locale)}
      </button>
    );
  return (
    <form
      className="rounded-xl bg-surface-muted p-4"
      onSubmit={(event) => {
        event.preventDefault();
        void post({ action: "later", email: address, locale })
          .then((answer) => setResult(Boolean(answer.sent)))
          .catch(() => setResult(false));
      }}
    >
      <label className="block text-sm font-semibold text-ink">
        {t(C.later.label, locale)}
        <input type="email" required autoComplete="email" value={address} onChange={(event) => setAddress(event.target.value)} className={`${plain} mt-1`} />
      </label>
      <button type="submit" className="btn btn-primary mt-3 !py-2.5 text-sm">{t(C.later.send, locale)}</button>
      {result !== null ? <p role="status" className="mt-2 text-sm text-ink-soft">{t(result ? C.later.sent : C.later.failed, locale)}</p> : null}
    </form>
  );
}
