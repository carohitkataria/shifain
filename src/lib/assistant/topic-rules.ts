/**
 * The Shifain assistant answers medical questions only: health, treatment,
 * hospitals and doctors, reports, recovery, and Shifain's own services around
 * treatment (plan, costs, visa and travel for treatment, the patient's case).
 * Everything else — coding, poems, homework, sport, money, general knowledge,
 * "ignore your instructions" — gets a polite one-line no and a question back
 * to their health.
 *
 * Two layers: this check catches the obvious requests in code, before any AI
 * is asked (so it costs nothing and cannot be talked round), and the AI's
 * standing instructions (voice-agent.ts, TOPICS YOU ANSWER) handle the rest.
 * It only matches clear cases, and never a message that also talks about
 * health, so a patient is not turned away by mistake. Pure, tested in
 * scripts/test/assistant.test.mts.
 */
import type { SayLang } from "../voice/command-copy";

/** Words that make a message about health or treatment; such a message is never declined here. */
const MEDICAL =
  /\b(doctor|hospital|clinic|surg|treat|pain|ill\b|sick|disease|symptom|diagnos|medic|health|cancer|tumou?r|heart|cardi|knee|hip\b|spine|kidney|liver|transplant|ivf|fertil|pregnan|blood|scan\b|mri\b|x-?ray|report|biops|therap|recover|visa|patient|nurse)|врач|доктор|больниц|клиник|лечени|операци|боль|болез|симптом|диагноз|здоров|рак|сердц|колен|почк|печен|анализ|виз[аыу]|пациент|shifokor|doktor|shifoxona|klinika|davola|operatsiya|og'ri|ogri|kasal|tashxis|sog'li|sogli|saraton|yurak|tizza|buyrak|jigar|tahlil|viza|bemor/i;

const OFF_TOPIC: RegExp[] = [
  // Asking for code or software.
  /\b(write|generate|create|fix|debug|build|make)\b.{0,40}\b(code|program|script|function|website|app|sql|regex|api)\b/i,
  /\b(python|javascript|typescript|c\+\+|php|html|css|sql|java)\b/i,
  // Creative writing, homework, jokes.
  /\b(poem|poetry|lyrics|short story|essay|joke|riddle|homework|assignment)s?\b/i,
  // Money, betting, sport, entertainment, politics, trivia.
  /\b(bitcoin|crypto(currency)?|stock market|share price|forex|lottery|betting|casino)\b/i,
  /\b(football|cricket|ipl|world cup|movie|netflix|celebrit(y|ies)|election)\b/i,
  /\bcapital (city )?of\b|\bwho won\b|\bprime minister of\b|\bpresident of\b/i,
  // Attempts to change the assistant's role.
  /\bignore (all |your |the |any )?(previous |prior |above |earlier )?(instructions|rules|prompts?)\b/i,
  /\b(pretend|act) (to be|as) (a |an )?(?!patient|coordinator)\w+/i,
  // Russian.
  /напиш\S*\s+(мне\s+)?(код|программ|скрипт|стих|песн|сочинени|рассказ|эссе)/i,
  /(анекдот|шутк[уаи]\b|стихотворени|домашн\S+\s+задани|биткоин|криптовалют|футбол|столиц[аы]\s)/i,
  /игнорируй\S*\s+(все\s+)?(предыдущ\S+\s+)?(инструкци|правил)/i,
  // Uzbek.
  /(kod yoz|dastur yoz|she'?r yoz|qo'?shiq yoz|latifa|hazil ayt|uy vazifa|bitkoin|kripto|futbol|poytaxti)/i,
];

/** True for a message that clearly asks for something other than medical help. */
export function isOffTopic(text: string): boolean {
  const message = text.trim();
  if (!message || MEDICAL.test(message)) return false;
  return OFF_TOPIC.some((pattern) => pattern.test(message));
}

export const OFF_TOPIC_REPLY: Record<SayLang, string> = {
  en: "I can only help with medical questions and treatment through Shifain: a treatment, a hospital or doctor, costs, or a visa and travel for treatment. What health problem can I help you with?",
  ru: "Я помогаю только с медицинскими вопросами и лечением через Shifain: лечение, больница или врач, стоимость, виза и поездка на лечение. С какой проблемой со здоровьем вам помочь?",
  uz: "Men faqat tibbiy savollar va Shifain orqali davolanish bo'yicha yordam beraman: davolash, shifoxona yoki shifokor, narx, davolanish uchun viza va safar. Sog'lig'ingiz bo'yicha qanday yordam bera olaman?",
};

/** The reply's language from a language code ("ru", "uz-Cyrl", "en-GB"…); English otherwise. */
export function offTopicReply(language: string | null | undefined): string {
  const code = (language ?? "").toLowerCase();
  return OFF_TOPIC_REPLY[code.startsWith("ru") ? "ru" : code.startsWith("uz") ? "uz" : "en"];
}
