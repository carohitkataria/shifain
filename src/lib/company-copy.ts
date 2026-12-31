/** The about and contact pages. English, Russian and Uzbek here; the other languages are translated on the page. */
import type { L } from "./content-types";
import { COMPANY } from "./company";

const l = (en: string, ru: string, uz: string): L => ({ en, ru, uz });

export const ABOUT = {
  title: l("About Shifain", "О Shifain", "Shifain haqida"),
  lead: l(
    `Shifain is a brand owned and operated by ${COMPANY.legalName}, a company registered in India.`,
    `Shifain — бренд, которым владеет и управляет ${COMPANY.legalName}, компания, зарегистрированная в Индии.`,
    `Shifain — Hindistonda ro'yxatdan o'tgan ${COMPANY.legalName} kompaniyasiga tegishli va u boshqaradigan brend.`,
  ),
  whatTitle: l("What we do", "Чем мы занимаемся", "Nima qilamiz"),
  what: [
    l(
      "Shifain is a medical travel facilitator. We help patients from abroad choose a hospital in India, prepare an estimate and arrange the visa, travel, stay and interpreter.",
      "Shifain — посредник в медицинском туризме. Мы помогаем пациентам из-за рубежа выбрать клинику в Индии, готовим смету и организуем визу, поездку, проживание и переводчика.",
      "Shifain — tibbiy sayohat vositachisi. Chet ellik bemorlarga Hindistonda shifoxona tanlash, narx hisobini tayyorlash, viza, safar, turar joy va tarjimonni tashkil qilishda yordam beramiz.",
    ),
    l(
      "We are not a hospital and do not diagnose or treat anyone. Diagnosis, treatment decisions and medical care are the responsibility of the treating hospital and doctors.",
      "Мы не клиника, не ставим диагнозов и не лечим. За диагноз, решения о лечении и медицинскую помощь отвечают клиника и лечащие врачи.",
      "Biz shifoxona emasmiz, tashxis qo'ymaymiz va davolamaymiz. Tashxis, davolash qarorlari va tibbiy yordam uchun davolovchi shifoxona va shifokorlar javobgar.",
    ),
  ],
  companyTitle: l("The company", "Компания", "Kompaniya"),
  contactLink: l("Contact us", "Связаться с нами", "Biz bilan bog'lanish"),
};

export const CONTACT = {
  title: l("Contact", "Контакты", "Aloqa"),
  lead: l(
    `Shifain is a brand owned and operated by ${COMPANY.legalName}. Write or call us using the details below.`,
    `Shifain — бренд, которым владеет и управляет ${COMPANY.legalName}. Пишите или звоните нам по указанным ниже реквизитам.`,
    `Shifain — ${COMPANY.legalName} kompaniyasiga tegishli va u boshqaradigan brend. Quyidagi ma'lumotlar orqali bizga yozing yoki qo'ng'iroq qiling.`,
  ),
  reachTitle: l("Ways to reach us", "Как с нами связаться", "Biz bilan qanday bog'lanish mumkin"),
  emailUs: l("Email", "Почта", "Email"),
  callUs: l("Phone", "Телефон", "Telefon"),
  chat: l("Or ask in the chat on this site, in your language.", "Или спросите в чате на сайте на своём языке.", "Yoki saytdagi chatda o'z tilingizda so'rang."),
  privacyTitle: l("Your data", "Ваши данные", "Ma'lumotlaringiz"),
  privacy: l(
    `Privacy questions and complaints: ${COMPANY.privacyContact.name}, ${COMPANY.privacyContact.email}. To have your data deleted, see the data deletion page.`,
    `Вопросы и жалобы о конфиденциальности: ${COMPANY.privacyContact.name}, ${COMPANY.privacyContact.email}. Чтобы удалить ваши данные, см. страницу об удалении данных.`,
    `Maxfiylik bo'yicha savol va shikoyatlar: ${COMPANY.privacyContact.name}, ${COMPANY.privacyContact.email}. Ma'lumotlaringizni o'chirish uchun ma'lumotlarni o'chirish sahifasiga qarang.`,
  ),
  deletionLink: l("Data deletion", "Удаление данных", "Ma'lumotlarni o'chirish"),
  privacyLink: l("Privacy policy", "Политика конфиденциальности", "Maxfiylik siyosati"),
  termsLink: l("Terms of use", "Условия использования", "Foydalanish shartlari"),
};
