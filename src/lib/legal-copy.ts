/**
 * The privacy notice and terms of use, written from what the site actually
 * does (see lib/reports, lib/case-flow, lib/mailer, lib/ai). English, Russian
 * and Uzbek are written here; the other languages are translated on the page.
 *
 * Before launch these should be read by counsel for India's Digital Personal
 * Data Protection Act and the patients' home countries. The company's details
 * come from company.ts (LEGAL_UPDATED marks the version).
 */
import type { L } from "./content-types";
import { COMPANY } from "./company";

const l = (en: string, ru: string, uz: string): L => ({ en, ru, uz });

export type LegalSection = {
  /** Anchor other pages link to. */
  id?: string;
  title: L;
  paragraphs: L[];
  /** A page this section points to, shown under it. */
  link?: { label: L; href: string };
};
/** `company`: the page shows the company's registered details under its lead. */
export type LegalDoc = { title: L; lead: L; sections: LegalSection[]; company?: boolean };

const NAME = COMPANY.legalName;
const DAYS = COMPANY.deletionDays;
const DELETION_LINK = { label: l("How to ask us to delete your data", "Как попросить удалить ваши данные", "Ma'lumotlaringizni o'chirishni qanday so'rash mumkin"), href: "/data-deletion" };

/** The version date, shown in the reader's language. */
export const LEGAL_UPDATED = "2026-12-31";

export const LEGAL_COMMON = {
  updated: l("Last updated", "Последнее обновление", "Oxirgi yangilanish"),
  questions: l(
    "Questions about this page, or a request about your data: write to",
    "Вопросы по этой странице или запрос о ваших данных — пишите на",
    "Ushbu sahifa bo'yicha savollar yoki ma'lumotlaringiz haqida so'rov uchun yozing:",
  ),
  orChat: l("or in the chat on this site.", "или в чат на сайте.", "yoki saytdagi chatga."),
  company: l("Company details", "Сведения о компании", "Kompaniya ma'lumotlari"),
  legalName: l("Legal name", "Юридическое название", "Yuridik nomi"),
  cin: l("Corporate Identity Number (CIN)", "Регистрационный номер (CIN)", "Ro'yxatdan o'tish raqami (CIN)"),
  office: l("Registered office", "Юридический адрес", "Yuridik manzil"),
  phone: l("Phone", "Телефон", "Telefon"),
  email: l("Email", "Эл. почта", "Elektron pochta"),
  founder: l("Founder", "Основатель", "Asoschi"),
  privacyLink: l("Privacy policy", "Политика конфиденциальности", "Maxfiylik siyosati"),
  termsLink: l("Terms of use", "Условия использования", "Foydalanish shartlari"),
};

export const PRIVACY: LegalDoc = {
  title: l("Privacy policy", "Политика конфиденциальности", "Maxfiylik siyosati"),
  company: true,
  lead: l(
    `Shifain is operated by ${NAME}, which is responsible for your personal data. Its details are below. Shifain helps patients from abroad plan medical treatment in India. To do that we need some personal and health information. This page says what we collect, why, who sees it, how long we keep it, and what you can ask us to do with it.`,
    `Shifain управляет компания ${NAME}, которая отвечает за ваши персональные данные. Её реквизиты указаны ниже. Shifain помогает пациентам из-за рубежа спланировать лечение в Индии. Для этого нам нужны некоторые личные и медицинские данные. Здесь сказано, что мы собираем, зачем, кто это видит, сколько мы это храним и что вы можете попросить нас сделать.`,
    `Shifain'ni ${NAME} kompaniyasi boshqaradi va u shaxsiy ma'lumotlaringiz uchun javobgar. Uning rekvizitlari quyida. Shifain chet ellik bemorlarga Hindistonda davolanishni rejalashtirishda yordam beradi. Buning uchun bizga ba'zi shaxsiy va tibbiy ma'lumotlar kerak. Bu sahifada nimani, nima uchun yig'ishimiz, kim ko'rishi, qancha saqlashimiz va siz nimani so'rashingiz mumkinligi yozilgan.`,
  ),
  sections: [
    {
      title: l("What we collect", "Что мы собираем", "Nimalarni yig'amiz"),
      paragraphs: [
        l(
          "Contact details you give us: your name, phone or WhatsApp number, country and, if you give them, your city and email address.",
          "Контактные данные, которые вы указываете: имя, телефон или WhatsApp, страну и, если вы их даёте, город и электронную почту.",
          "Siz bergan aloqa ma'lumotlari: ismingiz, telefon yoki WhatsApp raqamingiz, mamlakatingiz va, agar bersangiz, shahringiz va elektron pochtangiz.",
        ),
        l(
          "Health information you choose to share: medical reports and scans you upload, what you write or say about your condition, and answers to our questions.",
          "Медицинские сведения, которыми вы решаете поделиться: загруженные выписки и снимки, то, что вы пишете или говорите о своём состоянии, и ответы на наши вопросы.",
          "Siz ulashishni tanlagan tibbiy ma'lumotlar: yuklagan hujjat va tasvirlaringiz, ahvolingiz haqida yozgan yoki aytganlaringiz va savollarimizga javoblaringiz.",
        ),
        l(
          "Details of your trip once you go ahead: travel dates, people travelling with you and the documents needed for a medical visa.",
          "Детали поездки, если вы решите ехать: даты, сопровождающие и документы для медицинской визы.",
          "Safarga qaror qilsangiz, uning tafsilotlari: sanalar, siz bilan boradiganlar va tibbiy viza uchun hujjatlar.",
        ),
        l(
          "What our AI service reads from the files you send, so you do not have to type it: your name, age, contact number, condition, test results and medicines from reports, and the details page of your passport if you upload it. You check and correct all of it.",
          "То, что наш сервис ИИ считывает из ваших файлов, чтобы вам не печатать: имя, возраст, телефон, состояние, результаты анализов и лекарства из документов, а также данные паспорта, если вы его загрузите. Вы всё проверяете и исправляете.",
          "Fayllaringizdan sun'iy intellekt xizmatimiz o'qiydigan ma'lumotlar, siz yozmasligingiz uchun: hujjatlardan ism, yosh, telefon, ahvol, tahlil natijalari va dorilar, yuklasangiz, pasport ma'lumotlari ham. Hammasini siz tekshirib, tuzatasiz.",
        ),
        l(
          "The names and work numbers of doctors, laboratories and clinics printed on reports. We keep these separately, without your name, your case or anything about your health, to find medical partners. We never tell them that you sent us a report.",
          "Имена и рабочие телефоны врачей, лабораторий и клиник, напечатанные на документах. Мы храним их отдельно, без вашего имени, обращения и сведений о здоровье, чтобы находить медицинских партнёров. Мы никогда не сообщаем им, что вы прислали нам документ.",
          "Hujjatlarda bosilgan shifokorlar, laboratoriyalar va klinikalarning nomlari va ish telefonlari. Ularni tibbiy hamkorlar topish uchun alohida, ismingiz, murojaatingiz va sog'lig'ingiz haqidagi ma'lumotlarsiz saqlaymiz. Siz bizga hujjat yuborganingizni ularga hech qachon aytmaymiz.",
        ),
      ],
    },
    {
      title: l("Why we use it", "Зачем мы это используем", "Nima uchun foydalanamiz"),
      paragraphs: [
        l(
          "To prepare your free treatment plan and cost estimate, to have a coordinator contact you, to share your case with the hospital you choose, and to arrange your visa, travel and stay. We do not sell your information and do not use it for advertising.",
          "Чтобы подготовить бесплатный план лечения и смету, чтобы с вами связался координатор, чтобы передать ваш случай выбранной клинике и организовать визу, поездку и проживание. Мы не продаём ваши данные и не используем их для рекламы.",
          "Bepul davolash rejasi va narx hisobini tayyorlash, koordinator siz bilan bog'lanishi, ishingizni siz tanlagan shifoxonaga yuborish hamda viza, safar va turar joyni tashkil qilish uchun. Ma'lumotlaringizni sotmaymiz va reklama uchun ishlatmaymiz.",
        ),
      ],
    },
    {
      title: l("Who sees it", "Кто это видит", "Kim ko'radi"),
      paragraphs: [
        l(
          "Our coordinators. The hospitals you choose, or that you ask your coordinator to choose, see your case file without your name, phone or email, so they can give an opinion and a price. Your name and contact details go only to the hospital whose price you accept. Family members only if you invite them, and only the parts you choose.",
          "Наши координаторы. Клиники, которые вы выбрали сами или поручили выбрать координатору, видят вашу карту без имени, телефона и почты, чтобы дать мнение и цену. Имя и контакты получает только клиника, чью цену вы приняли. Члены семьи — только если вы их пригласите и только то, что вы выберете.",
          "Koordinatorlarimiz. Siz tanlagan yoki koordinatorga tanlashni topshirgan shifoxonalar fikr va narx berish uchun ishingizni ismingiz, telefoningiz va emailingizsiz ko'radi. Ism va aloqa ma'lumotlaringiz faqat narxini qabul qilgan shifoxonangizga beriladi. Oila a'zolari — faqat siz taklif qilsangiz va faqat siz tanlagan qismlarni.",
        ),
        l(
          "Service providers that process it for us: an AI service (Google Gemini, or Anthropic Claude as a backup) reads reports to draft your plan; ElevenLabs turns speech into text and back in voice chat; Resend sends our emails; Twilio sends sign-in codes by SMS and WhatsApp; Telegram and WhatsApp (Meta) carry messages you choose to receive there; MongoDB Atlas stores our database. They may process data outside your country and outside India.",
          "Сервисы, которые обрабатывают данные по нашему поручению: сервис ИИ (Google Gemini или, как запасной, Anthropic Claude) читает документы, чтобы составить черновик плана; ElevenLabs преобразует речь в текст и обратно в голосовом чате; Resend отправляет наши письма; Twilio отправляет коды входа по SMS и в WhatsApp; Telegram и WhatsApp (Meta) доставляют сообщения, если вы выбрали эти каналы; MongoDB Atlas хранит нашу базу данных. Они могут обрабатывать данные за пределами вашей страны и Индии.",
          "Biz uchun ma'lumotlarni qayta ishlaydigan xizmatlar: sun'iy intellekt xizmati (Google Gemini yoki zaxira sifatida Anthropic Claude) rejangiz loyihasini tuzish uchun hujjatlarni o'qiydi; ElevenLabs ovozli chatda nutqni matnga va aksincha aylantiradi; Resend xatlarimizni yuboradi; Twilio kirish kodlarini SMS va WhatsApp orqali yuboradi; Telegram va WhatsApp (Meta) siz tanlagan xabarlarni yetkazadi; MongoDB Atlas ma'lumotlar bazamizni saqlaydi. Ular ma'lumotlarni mamlakatingiz va Hindistondan tashqarida qayta ishlashi mumkin.",
        ),
        l(
          "Other patients, only if you join Connections: they then see your name, city and country, so people from the same place can find each other. Nobody is listed without joining, and you can leave at any time. Your phone number, photo, health and case are never shown there, and messages are seen only by the two of you.",
          "Другие пациенты — только если вы присоединитесь к разделу «Земляки»: тогда они увидят ваше имя, город и страну, чтобы люди из одних мест могли найти друг друга. Без вашего согласия вас там нет, и выйти можно в любой момент. Телефон, фото, здоровье и ваш случай там не показываются, а сообщения видите только вы двое.",
          "Boshqa bemorlar — faqat «Hamyurtlar»ga qo'shilsangiz: shunda ular ismingiz, shahringiz va mamlakatingizni ko'radi, bir joydan kelganlar bir-birini topishi uchun. Qo'shilmasangiz, ro'yxatda bo'lmaysiz va istalgan vaqtda chiqishingiz mumkin. Telefoningiz, rasmingiz, sog'lig'ingiz va ishingiz u yerda ko'rsatilmaydi, xabarlarni esa faqat ikkalangiz ko'rasiz.",
        ),
      ],
    },
    {
      title: l("How long we keep it", "Сколько мы храним", "Qancha saqlaymiz"),
      link: DELETION_LINK,
      paragraphs: [
        l(
          `Your case record, including your contact details, the plan and the reports and scans you upload, is kept on file. It is not deleted automatically. To have it removed, ask us as the data deletion page explains: our team deletes it by hand within ${DAYS} days.`,
          `Запись о вашем случае — контакты, план и загруженные выписки и снимки — хранится у нас. Она не удаляется автоматически. Чтобы её удалить, обратитесь к нам, как сказано на странице об удалении данных: наша команда удалит её вручную в течение ${DAYS} дней.`,
          `Ishingiz yozuvi — aloqa ma'lumotlari, reja va siz yuklagan hujjat va tasvirlar — bizda saqlanadi. U avtomatik o'chirilmaydi. Uni o'chirish uchun ma'lumotlarni o'chirish sahifasida aytilganidek bizga murojaat qiling: jamoamiz uni ${DAYS} kun ichida qo'lda o'chiradi.`,
        ),
        l(
          "If you start an upload and do not finish, we keep it as a draft so you can continue, and a coordinator may contact you about it if you agreed to that. If you did not agree to us using your health data, the report files are deleted after 30 days.",
          "Если вы начали загрузку и не закончили, мы сохраняем черновик, чтобы вы могли продолжить, и координатор может связаться с вами, если вы на это согласились. Если вы не дали согласия на использование медицинских данных, файлы документов удаляются через 30 дней.",
          "Yuklashni boshlab tugatmasangiz, davom ettirishingiz uchun uni qoralama sifatida saqlaymiz va rozi bo'lgan bo'lsangiz, koordinator siz bilan bog'lanishi mumkin. Tibbiy ma'lumotlardan foydalanishga rozilik bermagan bo'lsangiz, hujjat fayllari 30 kundan keyin o'chiriladi.",
        ),
        l(
          "Our record of sign-ins and staff actions is kept for one year, and our record of site errors for 90 days. Copies of the database that we take as backups are deleted as a whole when a newer backup replaces them.",
          "Журнал входов и действий сотрудников хранится один год, журнал ошибок сайта — 90 дней. Резервные копии базы данных удаляются целиком, когда их заменяет более новая копия.",
          "Kirishlar va xodimlar harakatlari jurnali bir yil, sayt xatolari jurnali 90 kun saqlanadi. Ma'lumotlar bazasining zaxira nusxalari yangi nusxa ularni almashtirganda butunlay o'chiriladi.",
        ),
      ],
    },
    {
      title: l("Your choices and rights", "Ваш выбор и права", "Tanlovingiz va huquqlaringiz"),
      link: DELETION_LINK,
      paragraphs: [
        l(
          "You can ask to see the information we hold about you, to correct it, to have it deleted, or to withdraw your consent at any time. In your account you can choose what each family member sees. Withdrawing consent does not affect what was done before, but we may then be unable to keep helping with your treatment.",
          "Вы можете в любой момент попросить показать, исправить или удалить ваши данные либо отозвать согласие. В личном кабинете вы можете выбрать, что видит каждый член семьи. Отзыв согласия не меняет уже сделанного, но после этого мы, возможно, не сможем продолжать помогать с лечением.",
          "Istalgan vaqtda biz saqlayotgan ma'lumotlarni ko'rsatish, tuzatish, o'chirish yoki rozilikni qaytarib olishni so'rashingiz mumkin. Shaxsiy kabinetda har bir oila a'zosi nimani ko'rishini tanlaysiz. Rozilikni qaytarib olish avval qilinganlarga ta'sir qilmaydi, lekin keyin davolanishingizda yordam berishni davom ettira olmasligimiz mumkin.",
        ),
      ],
    },
    {
      id: "whatsapp",
      title: l("WhatsApp", "WhatsApp", "WhatsApp"),
      paragraphs: [
        l(
          "We use the WhatsApp Business Platform provided by Meta, through our messaging provider Twilio, to send the sign-in codes you ask for on this site. Our coordinators also use WhatsApp to talk with you about your enquiry.",
          "Мы используем платформу WhatsApp Business компании Meta через нашего поставщика сообщений Twilio, чтобы отправлять коды входа, которые вы запрашиваете на сайте. Наши координаторы также общаются с вами в WhatsApp по вашему обращению.",
          "Saytda so'ragan kirish kodlaringizni yuborish uchun Meta kompaniyasining WhatsApp Business platformasidan xabar yetkazuvchimiz Twilio orqali foydalanamiz. Koordinatorlarimiz ham murojaatingiz bo'yicha siz bilan WhatsApp'da gaplashadi.",
        ),
        l(
          "On WhatsApp we and these providers process your phone number, your WhatsApp profile name, the messages and files you send us and we send you, and their delivery status (sent, delivered, read).",
          "В WhatsApp мы и эти поставщики обрабатываем ваш номер телефона, имя профиля WhatsApp, сообщения и файлы, которые вы отправляете нам и мы вам, а также статус их доставки (отправлено, доставлено, прочитано).",
          "WhatsApp'da biz va bu xizmatlar telefon raqamingiz, WhatsApp profil nomingiz, siz bizga va biz sizga yuboradigan xabar va fayllar hamda ularning yetkazilish holatini (yuborildi, yetkazildi, o'qildi) qayta ishlaymiz.",
        ),
        l(
          "We use them to send the codes you request, to answer your enquiry and to arrange your plan, visa, travel and stay. We do not send advertising on WhatsApp.",
          "Мы используем их, чтобы отправлять запрошенные вами коды, отвечать на обращение и организовывать план, визу, поездку и проживание. Рекламу в WhatsApp мы не отправляем.",
          "Ulardan siz so'ragan kodlarni yuborish, murojaatingizga javob berish hamda reja, viza, safar va turar joyni tashkil qilish uchun foydalanamiz. WhatsApp'da reklama yubormaymiz.",
        ),
        l(
          "We message only people who contacted us first or who agreed to it by ticking the separate WhatsApp box on our forms; a sign-in code goes only when you ask for one. When you tick the box we keep the date and time, and the wording you agreed to with its version.",
          "Мы пишем только тем, кто обратился к нам первым или согласился, отметив отдельное поле WhatsApp в наших формах; код входа отправляется, только когда вы его запрашиваете. Когда вы ставите отметку, мы сохраняем дату и время, а также текст согласия и его версию.",
          "Biz faqat bizga birinchi bo'lib murojaat qilganlarga yoki formalarimizdagi alohida WhatsApp belgisini qo'yib rozilik berganlarga yozamiz; kirish kodi faqat siz so'raganingizda yuboriladi. Belgini qo'yganingizda sana va vaqtni hamda rozilik matni va uning versiyasini saqlaymiz.",
        ),
        l(
          `To stop WhatsApp messages, reply STOP or email ${COMPANY.email}. We then send no more WhatsApp messages to that number, and sign-in codes come by SMS or Telegram instead. Reply START if you want them again. Meta's own privacy policy also applies to your use of WhatsApp.`,
          `Чтобы отказаться от сообщений в WhatsApp, ответьте STOP или напишите на ${COMPANY.email}. После этого мы больше не отправляем сообщения в WhatsApp на этот номер, а коды входа приходят по SMS или в Telegram. Ответьте START, если захотите получать их снова. К использованию WhatsApp также применяется политика конфиденциальности Meta.`,
          `WhatsApp xabarlarini to'xtatish uchun STOP deb javob bering yoki ${COMPANY.email} manziliga yozing. Shundan keyin bu raqamga WhatsApp xabarlarini yubormaymiz, kirish kodlari esa SMS yoki Telegram orqali keladi. Ularni yana olishni istasangiz, START deb javob bering. WhatsApp'dan foydalanishingizga Meta'ning maxfiylik siyosati ham amal qiladi.`,
        ),
      ],
    },
    {
      id: "consent",
      title: l("Legal basis and consent", "Правовое основание и согласие", "Huquqiy asos va rozilik"),
      paragraphs: [
        l(
          "We process your personal data because you agree to it: you tick a box on our forms before you send us anything, and a separate box for WhatsApp messages. Where a law requires us to keep a record, such as of payments, we keep it for that reason. You can withdraw your consent at any time, as described in this policy.",
          "Мы обрабатываем ваши персональные данные потому, что вы на это соглашаетесь: вы ставите отметку в наших формах, прежде чем что-либо отправить, и отдельную отметку для сообщений в WhatsApp. Если закон требует хранить запись, например об оплате, мы храним её по этой причине. Вы можете в любой момент отозвать согласие, как описано в этой политике.",
          "Shaxsiy ma'lumotlaringizni siz rozi bo'lganingiz uchun qayta ishlaymiz: biror narsa yuborishdan oldin formalarimizda belgi qo'yasiz, WhatsApp xabarlari uchun esa alohida belgi. Qonun yozuvni saqlashni talab qilgan joyda, masalan to'lovlar bo'yicha, uni shu sababli saqlaymiz. Ushbu siyosatda aytilganidek, istalgan vaqtda roziligingizni qaytarib olishingiz mumkin.",
        ),
      ],
    },
    {
      id: "transfers",
      title: l("Transfers outside India", "Передача за пределы Индии", "Hindistondan tashqariga uzatish"),
      paragraphs: [
        l(
          "Our company is in India and your case is handled with hospitals in India. Some of the service providers listed above store or process data in other countries, outside India and outside your own country. We share with each only what it needs for its task.",
          "Наша компания находится в Индии, и ваш случай ведётся с клиниками в Индии. Некоторые из перечисленных выше поставщиков хранят или обрабатывают данные в других странах — за пределами Индии и вашей страны. Каждому мы передаём только то, что нужно для его задачи.",
          "Kompaniyamiz Hindistonda joylashgan va ishingiz Hindistondagi shifoxonalar bilan olib boriladi. Yuqorida sanab o'tilgan xizmatlarning ba'zilari ma'lumotlarni boshqa mamlakatlarda — Hindistondan va sizning mamlakatingizdan tashqarida saqlaydi yoki qayta ishlaydi. Har biriga faqat vazifasi uchun keraklisini beramiz.",
        ),
      ],
    },
    {
      id: "children",
      title: l("Children", "Дети", "Bolalar"),
      paragraphs: [
        l(
          "A patient under 18 is registered by a parent or legal guardian, who gives the details and the consent for the child. If you are under 18, please ask a parent or guardian to contact us for you.",
          "Пациента младше 18 лет регистрирует родитель или законный опекун, который сообщает сведения и даёт согласие за ребёнка. Если вам меньше 18 лет, попросите родителя или опекуна связаться с нами.",
          "18 yoshga to'lmagan bemorni ota-onasi yoki qonuniy vasiysi ro'yxatdan o'tkazadi va bola uchun ma'lumot hamda rozilikni beradi. Agar 18 yoshga to'lmagan bo'lsangiz, ota-onangiz yoki vasiyingizdan biz bilan bog'lanishni so'rang.",
        ),
      ],
    },
    {
      id: "complaints",
      title: l("Privacy complaints", "Жалобы о конфиденциальности", "Maxfiylik bo'yicha shikoyatlar"),
      paragraphs: [
        l(
          `For a complaint or question about your personal data, contact ${COMPANY.privacyContact.name} at ${COMPANY.privacyContact.email}, or write to ${NAME} at the registered office above.`,
          `С жалобой или вопросом о ваших персональных данных обращайтесь к ${COMPANY.privacyContact.name}: ${COMPANY.privacyContact.email}, или пишите в ${NAME} по юридическому адресу выше.`,
          `Shaxsiy ma'lumotlaringiz bo'yicha shikoyat yoki savol bilan ${COMPANY.privacyContact.name}ga murojaat qiling: ${COMPANY.privacyContact.email}, yoki yuqoridagi yuridik manzil bo'yicha ${NAME}ga yozing.`,
        ),
      ],
    },
    {
      title: l("Cookies", "Файлы cookie", "Cookie fayllari"),
      paragraphs: [
        l(
          "We use only the cookies the site needs: to keep you signed in, to remember your language, to keep a chat conversation going, and to note which partner referred you. We do not use advertising cookies.",
          "Мы используем только необходимые сайту cookie: чтобы вы оставались в аккаунте, чтобы помнить ваш язык, чтобы продолжался разговор в чате и чтобы отметить, какой партнёр вас направил. Рекламных cookie нет.",
          "Biz faqat sayt uchun zarur cookie'lardan foydalanamiz: tizimda qolishingiz, tilingizni eslab qolish, chat suhbatini davom ettirish va sizni qaysi hamkor yo'llaganini belgilash uchun. Reklama cookie'lari yo'q.",
        ),
        l(
          "To know how many people the site helps, we count visits without cookies: which page was opened (a plan counts only as “a plan”, never by its number), the language, the kind of device, the country (from your time zone) and the site you came from. Your address is never stored; a visitor is recognised only within one day, through a code that cannot be traced back to you. If your browser asks not to be tracked, we do not count your visit. Cloudflare Web Analytics, which also sets no cookies, counts visits to our public pages; your own plan and account pages are never sent to it.",
          "Чтобы понимать, скольким людям помогает сайт, мы считаем посещения без cookie: какая страница открыта (план — только как «план», никогда по номеру), язык, тип устройства, страна (по часовому поясу) и сайт, с которого вы пришли. Ваш адрес не сохраняется; посетитель узнаётся только в течение одного дня, по коду, который невозможно связать с вами. Если ваш браузер просит не отслеживать, мы не считаем ваше посещение. Cloudflare Web Analytics, тоже без cookie, считает посещения публичных страниц; страницы вашего плана и кабинета ему не передаются.",
          "Sayt nechta odamga yordam berayotganini bilish uchun tashriflarni cookie'siz sanaymiz: qaysi sahifa ochilgani (reja faqat «reja» sifatida, hech qachon raqami bilan emas), til, qurilma turi, mamlakat (vaqt mintaqangiz bo'yicha) va qaysi saytdan kelganingiz. Manzilingiz saqlanmaydi; tashrifchi faqat bir kun ichida, sizga bog'lab bo'lmaydigan kod orqali taniladi. Brauzeringiz kuzatmaslikni so'rasa, tashrifingiz sanalmaydi. Cloudflare Web Analytics ham cookie'siz ochiq sahifalarimizga tashriflarni sanaydi; rejangiz va kabinetingiz sahifalari unga yuborilmaydi.",
        ),
        l(
          "Only if you agree, through the notice at the bottom of the page, we also use Google Analytics, which counts visits and where they came from, and Microsoft Clarity, which records how pages are used so we can find what is confusing. Both set cookies. Google Analytics receives only the page address, without your case number. Clarity is never loaded on your plan, account or coordinator pages, so your health information is never recorded. If you decline, neither is loaded. To change your choice, clear this site's data in your browser.",
          "Только с вашего согласия, данного через уведомление внизу страницы, мы также используем Google Analytics (считает посещения и откуда они пришли) и Microsoft Clarity (записывает, как используются страницы, чтобы мы видели, что непонятно). Оба сервиса ставят cookie. Google Analytics получает только адрес страницы, без номера вашего обращения. Clarity никогда не загружается на страницах вашего плана, личного кабинета и координатора, поэтому ваши медицинские сведения не записываются. Если вы откажетесь, ни один из них не загружается. Чтобы изменить выбор, очистите данные этого сайта в браузере.",
          "Faqat roziligingiz bilan, sahifa pastidagi xabarnoma orqali, Google Analytics (tashriflar sonini va ular qayerdan kelganini hisoblaydi) va Microsoft Clarity'dan (nima tushunarsiz ekanini ko'rish uchun sahifalardan qanday foydalanilishini yozib oladi) ham foydalanamiz. Ikkalasi ham cookie o'rnatadi. Google Analytics faqat sahifa manzilini oladi, murojaatingiz raqamisiz. Clarity rejangiz, shaxsiy kabinetingiz va koordinator sahifalarida hech qachon yuklanmaydi, shuning uchun tibbiy ma'lumotlaringiz yozib olinmaydi. Rad etsangiz, ikkalasi ham yuklanmaydi. Tanlovingizni o'zgartirish uchun brauzerda ushbu sayt ma'lumotlarini tozalang.",
        ),
      ],
    },
    {
      title: l("Security", "Безопасность", "Xavfsizlik"),
      paragraphs: [
        l(
          "Your account is protected by one-time codes or a password stored only as a secure hash. Opening a report needs a recent sign-in. A case number alone never opens your case. Emails we send never contain medical details.",
          "Аккаунт защищён одноразовыми кодами или паролем, который хранится только в виде защищённого хеша. Чтобы открыть документ, нужен недавний вход. Номер случая сам по себе никогда не открывает ваш случай. В наших письмах нет медицинских подробностей.",
          "Akkauntingiz bir martalik kodlar yoki faqat xavfsiz xesh ko'rinishida saqlanadigan parol bilan himoyalangan. Hujjatni ochish uchun yaqinda kirgan bo'lishingiz kerak. Ish raqamining o'zi hech qachon ishingizni ochmaydi. Biz yuboradigan xatlarda tibbiy tafsilotlar bo'lmaydi.",
        ),
      ],
    },
  ],
};

export const TERMS: LegalDoc = {
  title: l("Terms of use", "Условия использования", "Foydalanish shartlari"),
  company: true,
  lead: l(
    `These terms are an agreement between you and ${NAME} (CIN ${COMPANY.cin}), which owns and operates Shifain ("we", "us"). They apply when you use the Shifain website, chat and patient account. Please read them with the privacy policy.`,
    `Эти условия — соглашение между вами и ${NAME} (CIN ${COMPANY.cin}), которой принадлежит и которая управляет Shifain («мы»). Они действуют, когда вы пользуетесь сайтом Shifain, чатом и личным кабинетом. Читайте их вместе с политикой конфиденциальности.`,
    `Ushbu shartlar siz bilan Shifain egasi va operatori ${NAME} (CIN ${COMPANY.cin}) («biz») o'rtasidagi kelishuvdir. Ular Shifain sayti, chati va shaxsiy kabinetidan foydalanganingizda amal qiladi. Ularni maxfiylik siyosati bilan birga o'qing.`,
  ),
  sections: [
    {
      title: l("What Shifain does", "Чем занимается Shifain", "Shifain nima qiladi"),
      paragraphs: [
        l(
          "Shifain is a medical travel facilitator. We help you choose a hospital in India, prepare an estimate and arrange the visa, travel, stay and interpreter. We are not a hospital and do not diagnose or treat anyone. Diagnosis, treatment decisions and medical care are the responsibility of the treating hospital and doctors.",
          "Shifain — посредник в медицинском туризме. Мы помогаем выбрать клинику в Индии, готовим смету и организуем визу, поездку, проживание и переводчика. Мы не клиника, не ставим диагнозов и не лечим. За диагноз, решения о лечении и медицинскую помощь отвечают клиника и лечащие врачи.",
          "Shifain — tibbiy sayohat vositachisi. Hindistonda shifoxona tanlash, narx hisobini tayyorlash, viza, safar, turar joy va tarjimonni tashkil qilishda yordam beramiz. Biz shifoxona emasmiz, tashxis qo'ymaymiz va davolamaymiz. Tashxis, davolash qarorlari va tibbiy yordam uchun davolovchi shifoxona va shifokorlar javobgar.",
        ),
      ],
    },
    {
      id: "reports",
      title: l("Your health details and reports", "Ваши данные о здоровье и документы", "Sog'liq ma'lumotlaringiz va hujjatlaringiz"),
      paragraphs: [
        l(
          "When you tick the box and send a report or describe your problem, you agree that Shifain keeps these details, that our AI service reads them to fill in your case and prepare your plan, and that our care team works with them.",
          "Когда вы ставите отметку и отправляете документ или описываете проблему, вы соглашаетесь, что Shifain хранит эти сведения, наш сервис ИИ читает их, чтобы заполнить вашу заявку и подготовить план, а наша команда с ними работает.",
          "Belgini qo'yib, hujjat yuborganingizda yoki muammoni yozganingizda, Shifain bu ma'lumotlarni saqlashiga, sun'iy intellekt xizmatimiz arizangizni to'ldirish va reja tayyorlash uchun ularni o'qishiga hamda jamoamiz ular bilan ishlashiga rozi bo'lasiz.",
        ),
        l(
          "We show your case, without your name or number, to the hospitals you choose, or that your coordinator chooses for you if you ask. A hospital receives your name and contact only after you accept its offer.",
          "Мы показываем ваш случай без имени и телефона клиникам, которые выберете вы или, по вашей просьбе, координатор. Имя и контакты клиника получает только после того, как вы примете её предложение.",
          "Holatingizni ismingiz va raqamingizsiz siz tanlagan yoki iltimosingizga ko'ra koordinator tanlagan shifoxonalarga ko'rsatamiz. Shifoxona ismingiz va aloqangizni faqat uning taklifini qabul qilganingizdan keyin oladi.",
        ),
        l(
          "We may contact you about your case, also when you stop halfway. You can withdraw your agreement and ask us to delete your details at any time. The privacy policy says who sees them and how long we keep them.",
          "Мы можем связаться с вами по поводу заявки, даже если вы не закончили её. Вы можете в любой момент отозвать согласие и попросить удалить ваши данные. Кто их видит и сколько мы их храним, сказано в политике конфиденциальности.",
          "Arizangiz bo'yicha, yarmida to'xtasangiz ham, siz bilan bog'lanishimiz mumkin. Istalgan vaqtda roziligingizni qaytarib olib, ma'lumotlaringizni o'chirishni so'rashingiz mumkin. Ularni kim ko'rishi va qancha saqlashimiz maxfiylik siyosatida yozilgan.",
        ),
      ],
    },
    {
      title: l("Plans and estimates", "Планы и сметы", "Rejalar va narx hisoblari"),
      paragraphs: [
        l(
          "The first plan is drafted automatically from what you send, with the help of AI, and can be wrong. It is a starting point, not medical advice. Prices are estimates until the treating hospital has reviewed your reports and confirmed them in writing.",
          "Первый план составляется автоматически по присланным материалам с помощью ИИ и может содержать ошибки. Это отправная точка, а не медицинская консультация. Цены — оценка, пока клиника не изучит ваши документы и не подтвердит их письменно.",
          "Birinchi reja siz yuborgan ma'lumotlar asosida sun'iy intellekt yordamida avtomatik tuziladi va xato bo'lishi mumkin. Bu tibbiy maslahat emas, boshlang'ich nuqta. Narxlar davolovchi shifoxona hujjatlaringizni ko'rib chiqib, yozma tasdiqlamaguncha taxminiydir.",
        ),
        l(
          "We have agreements with the hospitals we suggest, and they may pay us a fee. This can affect which hospital is suggested first. You can see every hospital, choose any of them, or ask your coordinator to choose. The hospital sets the price, and you are asked to accept it before anything is booked.",
          "С рекомендуемыми клиниками у нас есть договоры, и они могут платить нам вознаграждение. Это может влиять на то, какая клиника предлагается первой. Вы можете посмотреть все клиники, выбрать любую или поручить выбор координатору. Цену назначает клиника, и вы подтверждаете её до любого бронирования.",
          "Tavsiya qiladigan shifoxonalarimiz bilan shartnomamiz bor va ular bizga haq to'lashi mumkin. Bu qaysi shifoxona birinchi taklif qilinishiga ta'sir qilishi mumkin. Barcha shifoxonalarni ko'rishingiz, istalganini tanlashingiz yoki tanlashni koordinatorga topshirishingiz mumkin. Narxni shifoxona belgilaydi va biror narsa band qilinishidan oldin uni siz tasdiqlaysiz.",
        ),
      ],
    },
    {
      title: l("Emergencies", "Неотложные случаи", "Shoshilinch holatlar"),
      paragraphs: [
        l(
          "Shifain arranges planned treatment and cannot help in an emergency. If you or someone with you is in danger now, call your local emergency number or go to the nearest emergency department.",
          "Shifain организует плановое лечение и не может помочь в экстренной ситуации. Если вам или тому, кто рядом, сейчас угрожает опасность, звоните в местную скорую помощь или поезжайте в ближайшее приёмное отделение.",
          "Shifain rejali davolashni tashkil qiladi va shoshilinch holatda yordam bera olmaydi. Agar siz yoki yoningizdagi kishi hozir xavf ostida bo'lsa, mahalliy tez yordamga qo'ng'iroq qiling yoki eng yaqin shoshilinch bo'limga boring.",
        ),
      ],
    },
    {
      title: l("Your part", "Ваша часть", "Sizning qismingiz"),
      paragraphs: [
        l(
          "Please give true and complete information, and only share someone else's details or reports with their permission. Keep your sign-in codes and password to yourself. Do not use the site to send anything unlawful or to disrupt the service.",
          "Пожалуйста, сообщайте правдивые и полные сведения и передавайте данные или документы другого человека только с его разрешения. Никому не сообщайте коды входа и пароль. Не используйте сайт для отправки незаконных материалов или нарушения работы сервиса.",
          "Iltimos, to'g'ri va to'liq ma'lumot bering, boshqa kishining ma'lumotlari yoki hujjatlarini faqat uning ruxsati bilan ulashing. Kirish kodlari va parolingizni hech kimga bermang. Saytdan noqonuniy narsalar yuborish yoki xizmatni buzish uchun foydalanmang.",
        ),
      ],
    },
    {
      id: "whatsapp",
      title: l("Messages on WhatsApp", "Сообщения в WhatsApp", "WhatsApp'dagi xabarlar"),
      paragraphs: [
        l(
          "If you tick the WhatsApp box on our forms, you agree that Shifain may message you on WhatsApp about your enquiry. The box is separate and not ticked in advance; you can use the site without it. You can stop at any time by replying STOP or by writing to us; we then send no more WhatsApp messages to that number. The privacy policy explains what is processed.",
          "Отметив поле WhatsApp в наших формах, вы соглашаетесь, что Shifain может писать вам в WhatsApp по вашему обращению. Это отдельное поле, оно не отмечено заранее; сайтом можно пользоваться и без него. Отказаться можно в любой момент, ответив STOP или написав нам; после этого мы больше не пишем в WhatsApp на этот номер. Что при этом обрабатывается, сказано в политике конфиденциальности.",
          "Formalarimizdagi WhatsApp belgisini qo'ysangiz, Shifain murojaatingiz bo'yicha sizga WhatsApp'da yozishiga rozi bo'lasiz. Bu alohida belgi, oldindan qo'yilmagan; saytdan usiz ham foydalanish mumkin. Istalgan vaqtda STOP deb javob berib yoki bizga yozib to'xtatishingiz mumkin; shundan keyin bu raqamga WhatsApp'da yozmaymiz. Nima qayta ishlanishi maxfiylik siyosatida yozilgan.",
        ),
      ],
    },
    {
      id: "liability",
      title: l("Limitation of liability", "Ограничение ответственности", "Javobgarlikni cheklash"),
      paragraphs: [
        l(
          "We arrange and coordinate; the treating hospital and doctors are responsible for medical care and its results. As far as the law allows, we are not liable for the decisions or services of hospitals, doctors, embassies, airlines, hotels or other third parties, or for indirect or consequential loss. Where we are liable, our total liability is limited to the fees you paid to Shifain for its own services in that matter. Nothing in these terms limits a liability that the law does not allow to be limited.",
          "Мы организуем и координируем; за медицинскую помощь и её результат отвечают клиника и лечащие врачи. В пределах, допускаемых законом, мы не отвечаем за решения и услуги клиник, врачей, посольств, авиакомпаний, гостиниц и других третьих лиц, а также за косвенные убытки. Если мы несём ответственность, она ограничена суммой, которую вы заплатили Shifain за его собственные услуги по этому делу. Ничто в этих условиях не ограничивает ответственность, ограничение которой запрещено законом.",
          "Biz tashkil qilamiz va muvofiqlashtiramiz; tibbiy yordam va uning natijasi uchun davolovchi shifoxona va shifokorlar javobgar. Qonun ruxsat bergan darajada shifoxonalar, shifokorlar, elchixonalar, aviakompaniyalar, mehmonxonalar va boshqa uchinchi shaxslarning qarorlari yoki xizmatlari hamda bilvosita zararlar uchun javobgar emasmiz. Javobgar bo'lgan holatda umumiy javobgarligimiz shu ish bo'yicha Shifain'ning o'z xizmatlari uchun to'lagan summangiz bilan cheklanadi. Bu shartlardagi hech narsa qonun cheklashga yo'l qo'ymaydigan javobgarlikni cheklamaydi.",
        ),
      ],
    },
    {
      id: "law",
      title: l("Governing law", "Применимое право", "Amaldagi huquq"),
      paragraphs: [
        l(
          "These terms are governed by the laws of India. The courts at Gurugram, Haryana have jurisdiction over any dispute about them.",
          "Эти условия регулируются законодательством Индии. Споры по ним рассматривают суды города Гуруграм, штат Харьяна.",
          "Ushbu shartlar Hindiston qonunlari bilan tartibga solinadi. Ular bo'yicha nizolarni Haryana shtatining Gurugram shahridagi sudlar ko'radi.",
        ),
      ],
    },
    {
      title: l("Payments and changes", "Оплата и изменения", "To'lov va o'zgarishlar"),
      paragraphs: [
        l(
          "Treatment is paid to the hospital under its own terms. Any fee for Shifain's own services is agreed with you in writing before you pay. We may update these terms; the date at the top shows the current version.",
          "Лечение оплачивается клинике на её условиях. Любая плата за услуги самого Shifain согласуется с вами письменно до оплаты. Мы можем обновлять эти условия; дата вверху показывает текущую версию.",
          "Davolanish shifoxonaning o'z shartlari asosida unga to'lanadi. Shifain xizmatlari uchun har qanday to'lov siz bilan to'lovdan oldin yozma kelishiladi. Bu shartlarni yangilashimiz mumkin; yuqoridagi sana joriy versiyani ko'rsatadi.",
        ),
      ],
    },
  ],
};

export const DATA_DELETION: LegalDoc = {
  title: l("Data deletion", "Удаление данных", "Ma'lumotlarni o'chirish"),
  company: true,
  lead: l(
    `How to ask ${NAME}, which operates Shifain, to delete your personal data, what is deleted and what has to stay.`,
    `Как попросить ${NAME}, которая управляет Shifain, удалить ваши персональные данные, что удаляется и что должно остаться.`,
    `Shifain operatori ${NAME}'dan shaxsiy ma'lumotlaringizni o'chirishni qanday so'rash, nima o'chiriladi va nima qolishi kerak.`,
  ),
  sections: [
    {
      id: "ask",
      title: l("How to ask", "Как попросить", "Qanday so'rash mumkin"),
      paragraphs: [
        l(
          `Email ${COMPANY.deletionEmail} with the subject "${COMPANY.deletionSubject}". You can also write "${COMPANY.deletionSubject}" in the chat on this site with your mobile number or email; a coordinator sees it and passes it on. You do not need an account.`,
          `Напишите на ${COMPANY.deletionEmail} с темой «${COMPANY.deletionSubject}». Можно также написать «${COMPANY.deletionSubject}» в чат на сайте, указав номер телефона или почту; координатор увидит сообщение и передаст его. Аккаунт для этого не нужен.`,
          `${COMPANY.deletionEmail} manziliga «${COMPANY.deletionSubject}» mavzusi bilan yozing. Saytdagi chatga ham telefon raqamingiz yoki emailingiz bilan «${COMPANY.deletionSubject}» deb yozishingiz mumkin; koordinator uni ko'rib, yetkazadi. Buning uchun akkaunt kerak emas.`,
        ),
      ],
    },
    {
      id: "identify",
      title: l("What we need from you", "Что нам нужно от вас", "Sizdan nima kerak"),
      paragraphs: [
        l(
          "The mobile number (with its country code) and/or the email address you gave us, and your name. If there is a case number, add it. To be sure we delete only your own data, we may ask you to confirm the request from that number or email, for example with a one-time code. For a child, the request comes from a parent or guardian.",
          "Номер телефона (с кодом страны) и/или адрес почты, которые вы нам давали, и ваше имя. Если есть номер обращения, укажите его. Чтобы удалить только ваши данные, мы можем попросить подтвердить запрос с этого номера или почты, например одноразовым кодом. За ребёнка запрос подаёт родитель или опекун.",
          "Bizga bergan telefon raqamingiz (mamlakat kodi bilan) va/yoki email manzilingiz hamda ismingiz. Murojaat raqami bo'lsa, uni ham yozing. Faqat o'z ma'lumotlaringizni o'chirishimiz uchun so'rovni shu raqam yoki emaildan, masalan bir martalik kod bilan, tasdiqlashni so'rashimiz mumkin. Bola uchun so'rovni ota-ona yoki vasiy yuboradi.",
        ),
      ],
    },
    {
      id: "deleted",
      title: l("What is deleted", "Что удаляется", "Nima o'chiriladi"),
      paragraphs: [
        l(
          "All the personal information that identifies you: your cases with the reports and scans you uploaded, your plan, messages and appointments; your patient account and sign-in codes; your conversations with our chat and our Telegram bot, with their files; enquiries and our notes on them; and, for a doctor, the application to partner with us.",
          "Все персональные сведения, по которым вас можно узнать: ваши обращения с загруженными выписками и снимками, план, сообщения и записи на приём; личный кабинет и коды входа; переписка с нашим чатом и Telegram-ботом вместе с файлами; заявки и наши заметки по ним; для врача — заявка на партнёрство.",
          "Sizni aniqlash mumkin bo'lgan barcha shaxsiy ma'lumotlar: yuklagan hujjat va tasvirlaringiz bilan murojaatlaringiz, rejangiz, xabarlar va qabullar; shaxsiy kabinetingiz va kirish kodlari; chatimiz va Telegram botimiz bilan yozishmalar, fayllari bilan; arizalar va ular bo'yicha qaydlarimiz; shifokor uchun esa hamkorlik arizasi.",
        ),
        l(
          "We also stop WhatsApp messages to your number. To keep that promise we keep a note that the number asked us to stop, stored in a coded form that does not show the number.",
          "Мы также прекращаем сообщения в WhatsApp на ваш номер. Чтобы соблюдать это, мы храним отметку о том, что номер просил не писать, в закодированном виде, по которому номер не виден.",
          "Shuningdek, raqamingizga WhatsApp xabarlarini to'xtatamiz. Buni bajarish uchun raqam yozmaslikni so'raganini, raqamni ko'rsatmaydigan kodlangan ko'rinishda saqlaymiz.",
        ),
      ],
    },
    {
      id: "kept",
      title: l("What we keep, and why", "Что мы храним и почему", "Nimani saqlaymiz va nima uchun"),
      paragraphs: [
        l(
          "Records of fees and payments, which Indian tax and company law require us to keep. They stay without your name or your case. Our record of staff actions keeps one line saying that a deletion was done, for one year, without your name, number or email. Other information that does not identify you, such as visit counts, is kept.",
          "Записи о вознаграждениях и платежах, которые мы обязаны хранить по налоговому и корпоративному законодательству Индии. Они остаются без вашего имени и обращения. В журнале действий сотрудников один год хранится строка о том, что удаление выполнено, — без имени, номера и почты. Другие сведения, по которым вас нельзя узнать, например счётчики посещений, сохраняются.",
          "Hindiston soliq va korporativ qonunchiligiga ko'ra saqlashimiz shart bo'lgan haq va to'lov yozuvlari. Ular ismingiz va murojaatingizsiz qoladi. Xodimlar harakatlari jurnalida o'chirish bajarilgani haqida bitta qator bir yil saqlanadi — ism, raqam va emailsiz. Sizni aniqlab bo'lmaydigan boshqa ma'lumotlar, masalan tashriflar soni, saqlanadi.",
        ),
        l(
          "Copies of the database that we take as backups are deleted as a whole when a newer backup replaces them; until then they may still hold your data, and we do not use them for anything else.",
          "Резервные копии базы данных удаляются целиком, когда их заменяет более новая копия; до этого в них ещё могут быть ваши данные, и для других целей мы их не используем.",
          "Ma'lumotlar bazasining zaxira nusxalari yangi nusxa ularni almashtirganda butunlay o'chiriladi; ungacha ularda ma'lumotlaringiz qolishi mumkin va ulardan boshqa maqsadda foydalanmaymiz.",
        ),
        l(
          "The hospitals you accepted, and the messaging and other providers named in the privacy policy, hold their own copies under their own rules.",
          "Клиники, предложение которых вы приняли, а также поставщики сообщений и другие сервисы из политики конфиденциальности хранят свои копии по своим правилам.",
          "Taklifini qabul qilgan shifoxonalar hamda maxfiylik siyosatida sanab o'tilgan xabar va boshqa xizmatlar o'z nusxalarini o'z qoidalari bo'yicha saqlaydi.",
        ),
      ],
    },
    {
      id: "time",
      title: l("How long it takes", "Сколько это занимает", "Qancha vaqt oladi"),
      paragraphs: [
        l(
          `Our team deletes your data by hand within ${DAYS} days of your request and confirms by email or on the number you wrote from. Once it is deleted we can no longer help with that case or show you its plan.`,
          `Наша команда удаляет ваши данные вручную в течение ${DAYS} дней после запроса и подтверждает это по почте или на номер, с которого вы писали. После удаления мы больше не сможем помочь по этому обращению или показать его план.`,
          `Jamoamiz ma'lumotlaringizni so'rovingizdan keyin ${DAYS} kun ichida qo'lda o'chiradi va buni email yoki siz yozgan raqam orqali tasdiqlaydi. O'chirilgandan keyin bu murojaat bo'yicha yordam bera olmaymiz va uning rejasini ko'rsata olmaymiz.`,
        ),
      ],
    },
  ],
};
