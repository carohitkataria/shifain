/**
 * "Which hospital is best for cardiology?", "hospitals near Delhi?", "which
 * heart doctors do you have?": a question about who we work with, answered
 * from the published catalogue in code, so it gets a real answer even when
 * no AI provider is answering. Pure, so it is tested without a database.
 *
 * Only published hospitals and listed doctors are ever named (the same rule
 * as the AI's data tools), and Shifain never ranks a hospital as "the best":
 * the right one depends on the patient's condition and reports.
 */
import { doctorsAt, matchSpecialty, type ToolDoctor, type ToolHospital, type ToolLink, type ToolSchedule, type ToolSpecialty } from "./tool-rules";

type Lang = "en" | "ru" | "uz";

export type DirectoryAsk = {
  kind: "hospitals" | "doctors";
  /** The city (or region) asked about, as the patient would read it; null when none was named. */
  place: string | null;
  /** Hospital cities that count for that place ("near Delhi" includes Gurugram and Noida). */
  cities: string[];
  /** Specialty codes the question points at; empty when it names none. */
  specialtyCodes: string[];
  /** "best", "top", "recommend": answered without ranking. */
  best: boolean;
};

const lower = (text: string) => text.toLowerCase().replace(/[‘’ʻʼ`´]/g, "'");

const HOSPITAL_WORDS = /\b(hospitals?|clinics?|centres?|centers?|institutes?)\b|больниц|клиник|госпитал|kasalxona|shifoxona|klinika/i;
const DOCTOR_WORDS = /\b(doctors?|surgeons?|specialists?|physicians?|consultants?|[a-z]+olog(?:ist|ists)|gyn(?:a)?ecologists?|oncologists?)\b|врач|доктор|хирург|кардиолог|онколог|гинеколог|shifokor|doktor|jarroh/i;
const ASKING =
  /\?|^\s*(which|what|where|who|list|show|any|tell me|can you|could you|do you|are there|is there|suggest|recommend|name)\b|\b(best|top|good|leading|recommend\w*|suggest\w*|available|near|nearby|around|options?|list)\b|какие|какой|какая|где|лучш|посовет|порекоменд|есть ли|qaysi|qayerda|eng yaxshi|bormi|tavsiya|yaqin/i;
const BEST = /\b(best|top|good|leading|famous|recommend\w*|suggest\w*)\b|лучш|хорош|посовет|порекоменд|eng yaxshi|yaxshi|tavsiya/i;

/**
 * What patients say for a specialty, beyond its name ("heart", "knee"):
 * every code listed, so whichever a hospital uses counts.
 */
const PLAIN_WORDS: [RegExp, string[]][] = [
  [/heart|cardi|bypass|cabg|valve|angio|stent|сердц|кардио|шунт|yurak/i, ["cardiology", "cardiac-surgery"]],
  [/cancer|onco|tumou?r|chemo|рак|онко|опухол|saraton/i, ["medical-oncology", "surgical-oncology", "radiation-oncology", "oncology"]],
  [/knee|hip|joint|ortho|fracture|колен|сустав|тазобедр|tizza|bo'g'im/i, ["orthopaedics"]],
  [/spine|back pain|позвон|umurtqa/i, ["spine-surgery", "orthopaedics"]],
  [/brain|neuro|stroke|epilep|parkinson|мозг|нейро|инсульт|miya/i, ["neurology", "neurosurgery"]],
  [/transplant|трансплант|ko'chirib/i, ["transplant-surgery"]],
  [/kidney|dialys|почк|buyrak/i, ["nephrology", "urology", "transplant-surgery"]],
  [/liver|печен|jigar/i, ["hepatology", "gastroenterology", "transplant-surgery"]],
  [/ivf|fertil|эко|бесплод|bepusht/i, ["reproductive-medicine"]],
  [/gyn|obstet|pregnan|women|гинек|беремен|ayollar|ginekolog|homilador/i, ["obstetrics-gynaecology"]],
  [/eye|ophthal|cataract|глаз|катаракт|ko'z/i, ["ophthalmology"]],
  [/child|paediat|pediat|дет|педиатр|bola/i, ["paediatrics"]],
];

/** Other spellings of a city, all compared in one form. */
const CITY_ALIASES: Record<string, string> = {
  gurugram: "gurgaon",
  bengaluru: "bangalore",
  bombay: "mumbai",
  madras: "chennai",
  calcutta: "kolkata",
  "new delhi": "delhi",
  дели: "delhi",
  "нью-дели": "delhi",
  dehli: "delhi",
  мумбаи: "mumbai",
  ченнаи: "chennai",
  бангалор: "bangalore",
  гургаон: "gurgaon",
};
export const sameCity = (name: string) => {
  const value = lower(name).trim();
  return CITY_ALIASES[value] ?? value;
};

/** Patients asking about Delhi mean the whole capital region. */
const REGIONS: Record<string, { label: Record<Lang, string>; cities: string[] }> = {
  delhi: {
    label: { en: "Delhi and around (NCR)", ru: "Дели и окрестностях (NCR)", uz: "Dehli va uning atrofida (NCR)" },
    cities: ["delhi", "gurgaon", "noida", "greater noida", "faridabad", "ghaziabad"],
  },
};

/** The city or region a message names, from the cities we know (and their other spellings). */
export function placeIn(text: string, knownCities: string[], lang: Lang): { place: string; cities: string[] } | null {
  const said = ` ${lower(text).replace(/[^\p{L}\p{N}' -]+/gu, " ")} `;
  const names = new Map<string, string>(); // spoken form → canonical
  for (const city of knownCities) names.set(lower(city), sameCity(city));
  for (const [alias, canonical] of Object.entries(CITY_ALIASES)) names.set(alias, canonical);
  for (const region of Object.keys(REGIONS)) names.set(region, region);
  // Longest first, so "new delhi" wins over "delhi".
  for (const [spoken, canonical] of [...names].sort((a, b) => b[0].length - a[0].length)) {
    if (!said.includes(` ${spoken} `) && !(spoken.length >= 5 && said.includes(spoken))) continue;
    const region = REGIONS[canonical];
    if (region) return { place: region.label[lang], cities: region.cities };
    const shown = knownCities.find((city) => sameCity(city) === canonical) ?? spoken.replace(/^\p{L}/u, (c) => c.toUpperCase());
    return { place: shown, cities: [canonical] };
  }
  return null;
}

/**
 * The question, or null when the message is not asking who we work with
 * (someone describing their illness is the intake's, not this).
 */
export function directoryQuestion(text: string, knownCities: string[], specialties: ToolSpecialty[], lang: Lang): DirectoryAsk | null {
  const value = text.trim();
  const words = value.split(/\s+/).filter(Boolean).length;
  if (words === 0 || words > 18 || !ASKING.test(value)) return null;
  const hospitals = HOSPITAL_WORDS.test(value);
  const doctors = DOCTOR_WORDS.test(value);
  if (!hospitals && !doctors) return null;
  const codes = new Set(matchSpecialty(value, specialties));
  for (const [pattern, list] of PLAIN_WORDS) if (pattern.test(value)) list.forEach((code) => codes.add(code));
  const where = placeIn(value, knownCities, lang);
  return {
    kind: doctors && !hospitals ? "doctors" : "hospitals",
    place: where?.place ?? null,
    cities: where?.cities ?? [],
    specialtyCodes: [...codes],
    best: BEST.test(value),
  };
}

const isPublished = (item: { publication: { state: string } }) => item.publication?.state === "published";

/** Published hospitals for the question: by specialty, then by place. Both lists, so the reply can say what was missing. */
export function hospitalsForAsk(ask: DirectoryAsk, hospitals: ToolHospital[]): { matched: ToolHospital[]; elsewhere: ToolHospital[] } {
  const bySpecialty = hospitals
    .filter(isPublished)
    .filter((hospital) => !ask.specialtyCodes.length || hospital.specialtyCodes.some((code) => ask.specialtyCodes.includes(code)));
  if (!ask.cities.length) return { matched: bySpecialty.slice(0, 5), elsewhere: [] };
  const inPlace = bySpecialty.filter((hospital) => ask.cities.includes(sameCity(hospital.city)));
  return { matched: inPlace.slice(0, 5), elsewhere: inPlace.length ? [] : bySpecialty.slice(0, 5) };
}

const COPY = {
  noRank: {
    en: "We don't rank hospitals as \"the best\" — the right one depends on your condition and reports.",
    ru: "Мы не называем одну больницу «лучшей» — подходящая зависит от вашего диагноза и обследований.",
    uz: "Biz kasalxonalarni «eng yaxshi» deb baholamaymiz — mosi tashxisingiz va tekshiruvlaringizga bog'liq.",
  },
  partners: {
    en: "Hospitals we work with{for}{in}: {list}.",
    ru: "Больницы, с которыми мы работаем{for}{in}: {list}.",
    uz: "Biz ishlaydigan kasalxonalar{for}{in}: {list}.",
  },
  doctors: {
    en: "Doctors we work with{for}{in}: {list}.",
    ru: "Врачи, с которыми мы работаем{for}{in}: {list}.",
    uz: "Biz ishlaydigan shifokorlar{for}{in}: {list}.",
  },
  noneInPlace: {
    en: "We don't have a partner hospital in {place} listed yet{for}.",
    ru: "В {place} у нас пока нет больницы-партнёра{for}.",
    uz: "{place}da hozircha hamkor kasalxonamiz yo'q{for}.",
  },
  none: {
    en: "Our team is adding partner hospitals{for} — a coordinator will suggest suitable options for you personally.",
    ru: "Мы добавляем больницы-партнёры{for} — координатор лично предложит подходящие варианты.",
    uz: "Hamkor kasalxonalarni qo'shmoqdamiz{for} — koordinator sizga mos variantlarni shaxsan taklif qiladi.",
  },
  forWord: { en: " for {spec}", ru: " по направлению «{spec}»", uz: " — {spec} bo'yicha" },
  inWord: { en: " in {place}", ru: " в {place}", uz: " ({place})" },
  next: {
    en: "Tell me about the condition or attach your reports, and our medical team will suggest the hospital and doctor that suit your case — free of charge.",
    ru: "Опишите диагноз или прикрепите обследования, и наша медицинская команда бесплатно подберёт больницу и врача под ваш случай.",
    uz: "Kasallik haqida yozing yoki tekshiruvlarni biriktiring — tibbiy jamoamiz holatingizga mos kasalxona va shifokorni bepul tavsiya qiladi.",
  },
};

const fill = (template: string, values: Record<string, string>) => template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? "");

/** "Artemis Hospital (Gurgaon)" — at most five. */
const hospitalNames = (rows: ToolHospital[]) => rows.slice(0, 5).map((row) => `${row.name} (${row.city})`).join(", ");

/** The reply, in the patient's language. `specialtyName` is how the specialty reads ("Cardiology"), or empty. */
export function directoryReply(input: {
  ask: DirectoryAsk;
  hospitals: ToolHospital[];
  doctorRows?: { name: string; specialty: string; hospital: string }[];
  specialtyName: string;
  lang: Lang;
}): string {
  const { ask, lang, specialtyName } = input;
  const forText = specialtyName ? fill(COPY.forWord[lang], { spec: specialtyName }) : "";
  const parts: string[] = [];
  if (ask.best) parts.push(COPY.noRank[lang]);
  const doctorRows = input.doctorRows ?? [];
  const { matched, elsewhere } = hospitalsForAsk(ask, input.hospitals);
  if (ask.kind === "doctors" && doctorRows.length) {
    const list = doctorRows.slice(0, 6).map((row) => `${row.name}${row.specialty ? ` — ${row.specialty}` : ""}, ${row.hospital}`).join("; ");
    parts.push(fill(COPY.doctors[lang], { for: forText, in: ask.place ? fill(COPY.inWord[lang], { place: ask.place }) : "", list }));
  } else if (matched.length) {
    parts.push(fill(COPY.partners[lang], { for: forText, in: ask.place ? fill(COPY.inWord[lang], { place: ask.place }) : "", list: hospitalNames(matched) }));
  } else if (ask.place && elsewhere.length) {
    parts.push(fill(COPY.noneInPlace[lang], { place: ask.place, for: forText }));
    parts.push(fill(COPY.partners[lang], { for: forText, in: "", list: hospitalNames(elsewhere) }));
  } else if (ask.place) {
    parts.push(fill(COPY.noneInPlace[lang], { place: ask.place, for: forText }));
  } else {
    parts.push(fill(COPY.none[lang], { for: forText }));
  }
  parts.push(COPY.next[lang]);
  return parts.join(" ");
}

/** Listed doctors at the matched hospitals, for a "which doctors" question. */
export function doctorsForAsk(input: {
  ask: DirectoryAsk;
  hospitals: ToolHospital[];
  doctors: ToolDoctor[];
  links: ToolLink[];
  schedules: ToolSchedule[];
  specialties: ToolSpecialty[];
}): { name: string; specialty: string; hospital: string }[] {
  const { matched } = hospitalsForAsk(input.ask, input.hospitals);
  const wanted = input.specialties.filter((item) => input.ask.specialtyCodes.includes(item._id)).map((item) => item.name?.en ?? item._id).join(" ");
  return matched.slice(0, 3).flatMap((hospital) =>
    doctorsAt({ hospital, doctors: input.doctors, links: input.links, schedules: input.schedules, specialties: input.specialties, specialty: wanted }).map((row) => ({
      name: row.name,
      specialty: row.specialty,
      hospital: hospital.name,
    })),
  );
}

/** How the asked specialty reads in a reply ("Cardiology"); empty when none was asked. */
export function specialtyLabel(ask: DirectoryAsk, specialties: ToolSpecialty[]): string {
  for (const code of ask.specialtyCodes) {
    const found = specialties.find((item) => item._id === code);
    if (found) return found.name?.en ?? code;
  }
  return "";
}
