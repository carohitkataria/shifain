/**
 * Wording Shifain no longer uses on the homepage. Publishing in the website
 * editor stores every text, also the ones nobody touched, so a stored copy
 * would keep showing the old words after the shipped ones changed. A stored
 * text that is still exactly the old one is read as today's default; anything
 * the owner wrote themselves stays as it is.
 * Keys are the path in the content, with an item's id for its place in a list.
 */
export const RETIRED: Readonly<Record<string, string>> = {
  "hero.voiceCta.en": "Speak to Shifain",
  "hero.voiceCta.ru": "Поговорить с Shifain",
  "hero.voiceCta.uz": "Shifain bilan gaplashish",
  "usps.points.u1.body.en": "A full treatment plan and itemised cost in minutes — not in 48 hours.",
  "usps.points.u1.body.ru": "Полный план лечения и детальная смета за минуты, а не за 48 часов.",
  "usps.points.u1.body.uz": "To'liq davolash rejasi va batafsil hisob bir necha daqiqada, 48 soatda emas.",
  "usps.points.u2.title.en": "Guaranteed price",
  "usps.points.u2.title.ru": "Гарантированная цена",
  "usps.points.u2.title.uz": "Kafolatlangan narx",
  "journey.steps.j1.body.en": "Scans, test results or a doctor's letter, in any language — or describe the problem in the chat.",
  "journey.steps.j1.body.ru": "Снимки, анализы или заключение врача на любом языке — или опишите проблему в чате.",
  "journey.steps.j1.body.uz": "Tasvirlar, tahlillar yoki shifokor xulosasi istalgan tilda — yoki muammoni chatda yozing.",
  "aiPlanner.totalNote.en": "Indicative figure — confirmed and guaranteed after doctor review",
  "aiPlanner.totalNote.ru": "Ориентировочная сумма — подтверждается и фиксируется после осмотра врача",
  "aiPlanner.totalNote.uz": "Taxminiy summa — shifokor ko'rigidan so'ng tasdiqlanadi va kafolatlanadi",
  "guarantee.priceBadge.en": "Guaranteed price",
  "guarantee.priceBadge.ru": "Гарантированная цена",
  "guarantee.priceBadge.uz": "Kafolatlangan narx",
  "comparison.rows.r5.label.en": "Price guarantee",
  "comparison.rows.r5.label.ru": "Гарантия цены",
  "comparison.rows.r5.label.uz": "Narx kafolati",
  "faq.items.f2.question.en": "What does the price guarantee cover?",
  "faq.items.f2.question.ru": "Что покрывает гарантия цены?",
  "faq.items.f2.question.uz": "Narx kafolati nimani qamrab oladi?",
  "faq.items.f6.answer.en": "No. No platform or provider can guarantee medical outcomes. We guarantee the price we confirm — clinical decisions and prognoses belong to the treating doctors.",
  "faq.items.f6.answer.ru": "Нет. Ни одна платформа или клиника не может гарантировать медицинский результат. Мы гарантируем подтверждённую цену — клинические решения и прогноз остаются за лечащими врачами.",
  "faq.items.f6.answer.uz": "Yo'q. Hech bir platforma yoki klinika tibbiy natijani kafolatlay olmaydi. Biz tasdiqlangan narxni kafolatlaymiz — klinik qarorlar va prognoz davolovchi shifokorlarga tegishli.",
  "closing.body.en": "Tell us what you need in three short steps. A coordinator who speaks your language replies within 24 hours.",
  "closing.body.ru": "Расскажите, что вам нужно, в три коротких шага. Координатор, говорящий на вашем языке, ответит в течение 24 часов.",
  "closing.body.uz": "Nima kerakligini uchta qisqa qadamda ayting. Sizning tilingizda gaplashadigan koordinator 24 soat ichida javob beradi.",
  "footer.about.en": "Shifain plans and runs medical journeys to India — instant estimates, accredited hospitals, guaranteed prices and support in your language.",
  "footer.about.ru": "Shifain планирует и сопровождает медицинские поездки в Индию — мгновенные сметы, аккредитованные клиники, гарантированные цены и поддержка на вашем языке.",
  "footer.about.uz": "Shifain Hindistonga tibbiy safarlarni rejalashtiradi va yo'lga qo'yadi — tezkor hisob, akkreditatsiyalangan shifoxonalar, kafolatlangan narx va o'z tilingizda qo'llov.",
};

const idOf = (value: unknown, index: number) => String((value as { id?: unknown } | null)?.id ?? index);

/** The stored content with every retired text replaced by the shipped one. */
export function withoutRetired<T>(stored: T, shipped: unknown, path = ""): T {
  const at = (key: string) => (path ? `${path}.${key}` : key);
  if (typeof stored === "string") return (typeof shipped === "string" && RETIRED[path] === stored ? shipped : stored) as T;
  if (Array.isArray(stored)) {
    const list = Array.isArray(shipped) ? shipped : [];
    return stored.map((item, index) => withoutRetired(item, list.find((other, place) => idOf(other, place) === idOf(item, index)), at(idOf(item, index)))) as T;
  }
  if (typeof stored !== "object" || stored === null) return stored;
  const base = (typeof shipped === "object" && shipped !== null ? shipped : {}) as Record<string, unknown>;
  return Object.fromEntries(Object.entries(stored).map(([key, value]) => [key, withoutRetired(value, base[key], at(key))])) as T;
}
