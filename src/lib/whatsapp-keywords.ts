/**
 * The replies that stop or restart WhatsApp messages. Pure, tested in
 * scripts/test/whatsapp-consent.test.mts. A reply counts only when the whole
 * message is the word (with spaces, full stops or "!" around it), so "please
 * don't stop helping me" does not opt anyone out.
 */
const STOP = ["stop", "stopall", "unsubscribe", "cancel", "end", "quit", "optout", "opt out", "стоп", "отписаться", "отписка", "to'xtat", "toxtat", "тўхтат"];
const START = ["start", "unstop", "subscribe", "старт", "boshlash"];

const clean = (text: string) =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[’‘`ʼ]/g, "'")
    .replace(/[\s.!¡?¿,;:"«»()\-_]+/g, " ")
    .trim();

export const isStopReply = (text: string) => STOP.includes(clean(text));
export const isStartReply = (text: string) => START.includes(clean(text));
