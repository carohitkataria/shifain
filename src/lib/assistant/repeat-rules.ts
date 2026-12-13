/**
 * The chat never sends the same message twice in a row. When the patient's
 * answer can't be read (a name in an unexpected form, an address we can't
 * parse), asking the identical question again reads as a broken bot. The first
 * repeat says sorry; the second offers a person instead of the question; then
 * the question comes back. Pure, so it is tested directly
 * (scripts/test/assistant.test.mts).
 */
import type { SayLang } from "../voice/command-copy";

const SORRY: Record<SayLang, string> = {
  en: "Sorry, I still didn't understand.",
  ru: "Извините, я всё ещё не понял.",
  uz: "Kechirasiz, hali ham tushunmadim.",
};

// Each language names a phrase the "talk to a person" command already understands.
const STUCK: Record<SayLang, string> = {
  en: "I'm having trouble understanding. You can write it another way, or type “talk to a person” and someone from our team will help you.",
  ru: "Мне трудно понять. Напишите иначе или наберите «координатор» — вам поможет сотрудник нашей команды.",
  uz: "Tushunishda qiynalyapman. Boshqacha yozing yoki «operator» deb yozing — jamoamiz xodimi yordam beradi.",
};

const norm = (text: string) => text.replace(/\s+/g, " ").trim().toLowerCase();

/** The reply to send, given the assistant's previous message. */
export function notTheSameAgain(reply: string, previous: string | null | undefined, lang: SayLang): string {
  if (!reply || !previous) return reply;
  const said = norm(previous);
  if (said === norm(reply)) return `${SORRY[lang]} ${reply}`;
  if (said === norm(`${SORRY[lang]} ${reply}`)) return STUCK[lang];
  return reply;
}
