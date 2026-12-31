import type { L } from "./content-types";

const l = (en: string, ru: string, uz: string): L => ({ en, ru, uz });

export const HOSPITAL_COPY = {
  eyebrow: l("Hospital partner portal", "Портал клиники-партнёра", "Hamkor shifoxona portali"),
  signInTitle: l("Hospital partner sign-in", "Вход для клиники-партнёра", "Hamkor shifoxona kirishi"),
  signInBody: l(
    "See how your hospitals appear on Shifain, and the patients we bring you.",
    "Посмотрите, как ваши клиники представлены на Shifain, и каких пациентов мы вам направляем.",
    "Shifoxonalaringiz Shifain'da qanday ko'rinishini va biz yuborayotgan bemorlarni ko'ring.",
  ),
  email: l("Email address", "Электронная почта", "Elektron pochta"),
  password: l("Password", "Пароль", "Parol"),
  signIn: l("Sign in", "Войти", "Kirish"),
  signOut: l("Sign out", "Выйти", "Chiqish"),
  signInFailed: l(
    "That email and password did not match an active hospital account.",
    "Эта почта и пароль не соответствуют активному аккаунту клиники.",
    "Bu pochta va parol faol shifoxona hisobiga mos kelmadi.",
  ),
  noAccount: l(
    "No account yet? Our partnerships team sets one up for each hospital group.",
    "Нет аккаунта? Наша команда партнёрств создаёт его для каждой группы клиник.",
    "Hisob yo'qmi? Hamkorlik jamoamiz har bir shifoxona guruhi uchun ochib beradi.",
  ),
  contact: l("Contact partnerships", "Связаться с командой партнёрств", "Hamkorlik jamoasi bilan bog'lanish"),

  statBranches: l("Hospitals on record", "Клиник в базе", "Bazadagi shifoxonalar"),
  statListed: l("Listed on Shifain", "На сайте Shifain", "Shifain saytida"),
  statCities: l("Cities", "Городов", "Shaharlar"),
  statDoctors: l("Doctors linked", "Врачей привязано", "Bog'langan shifokorlar"),

  branchesTitle: l("Your hospitals", "Ваши клиники", "Shifoxonalaringiz"),
  branchesBody: l(
    "Every branch Shifain holds for you. Listed branches are what patients see today; the rest are on record and go live once onboarding is complete.",
    "Все ваши клиники в базе Shifain. Клиники на сайте пациенты видят уже сегодня; остальные появятся после завершения подключения.",
    "Shifain bazasidagi barcha filiallaringiz. Saytdagilarni bemorlar bugun ko'radi; qolganlari ulanish tugagach chiqadi.",
  ),
  partialList: l(
    "This is the list we hold so far. If a branch is missing or out of date, tell us and we will add it.",
    "Это список, который у нас есть сейчас. Если какой-то клиники нет или данные устарели, сообщите нам — мы добавим.",
    "Hozircha bizdagi ro'yxat shu. Biror filial yo'q yoki eskirgan bo'lsa, ayting — qo'shamiz.",
  ),
  listed: l("Listed on Shifain", "На сайте Shifain", "Shifain saytida"),
  notListed: l("Not yet listed", "Ещё не на сайте", "Hali saytda emas"),
  viewPage: l("View public page", "Открыть страницу", "Sahifani ochish"),
  website: l("Official website", "Официальный сайт", "Rasmiy sayt"),
  specialties: l("Specialties", "Направления", "Yo'nalishlar"),
  centreOfExcellence: l("Centre of excellence", "Центр компетенций", "Mukammallik markazi"),
  accreditations: l("Accreditations", "Аккредитации", "Akkreditatsiyalar"),
  doctors: l("Doctors", "Врачи", "Shifokorlar"),
  doctorsListed: l("shown by name", "видны по имени", "ismi bilan ko'rinadi"),
  beds: l("beds", "коек", "o'rin"),
  established: l("Established", "Основана", "Tashkil etilgan"),
  photos: l("photos", "фото", "surat"),
  nothingYet: l(
    "Only the name and city are on record so far. Onboarding adds specialties, doctors, accreditations and photos.",
    "Пока в базе только название и город. При подключении добавятся направления, врачи, аккредитации и фото.",
    "Hozircha faqat nomi va shahri bor. Ulanishda yo'nalishlar, shifokorlar, akkreditatsiyalar va suratlar qo'shiladi.",
  ),

  enquiriesTitle: l("Patient enquiries", "Обращения пациентов", "Bemor murojaatlari"),
  enquiriesEmpty: l(
    "When a patient chooses one of your hospitals, their case arrives here for your team to review and quote, with only what the patient has agreed to share.",
    "Когда пациент выбирает одну из ваших клиник, его случай появится здесь — для оценки и расчёта стоимости, только с теми данными, которыми пациент согласился поделиться.",
    "Bemor shifoxonalaringizdan birini tanlaganda, uning holati shu yerga keladi — jamoangiz ko'rib, narx beradi, faqat bemor ruxsat bergan ma'lumotlar bilan.",
  ),
  noHospitals: l(
    "This account is not linked to a hospital yet. Our partnerships team will set it up.",
    "Этот аккаунт ещё не привязан к клинике. Наша команда партнёрств всё настроит.",
    "Bu hisob hali shifoxonaga bog'lanmagan. Hamkorlik jamoamiz sozlab beradi.",
  ),
};
