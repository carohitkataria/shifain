import type { L } from "./content-types";
import type { VisaDetails, VisaOwner, VisaStep } from "./visa-rules";

const l = (en: string, ru: string, uz: string): L => ({ en, ru, uz });

/** Words of the patient's Visa page and the hospital's letter upload. */
export const VISA = {
  title: l("Medical visa", "Медицинская виза", "Tibbiy viza"),
  lead: l(
    "We file your e-Medical visa for you. Fill in your details and upload the documents; each line on the checklist turns green as it is done.",
    "Мы оформим вашу электронную медицинскую визу. Заполните данные и загрузите документы — каждый пункт списка становится зелёным, когда готов.",
    "E-tibbiy vizangizni biz rasmiylashtiramiz. Ma'lumotlarni to'ldiring va hujjatlarni yuklang — ro'yxatdagi har bir band tayyor bo'lganda yashil bo'ladi.",
  ),
  notNeeded: l(
    "Visa support is not part of your plan. If you would like us to file your visa, turn on \"Medical visa support\" in your plan or ask your coordinator.",
    "Визовая поддержка не входит в ваш план. Если хотите, чтобы мы оформили визу, включите «Помощь с медицинской визой» в плане или напишите координатору.",
    "Viza yordami rejangizga kirmagan. Vizani biz rasmiylashtirishimizni istasangiz, rejada «Tibbiy viza yordami»ni yoqing yoki koordinatorga yozing.",
  ),
  checklist: l("Checklist", "Чек-лист", "Ro'yxat"),
  progress: (done: number, total: number) => l(`${done} of ${total} done`, `Готово ${done} из ${total}`, `${total} tadan ${done} tasi tayyor`),
  turn: {
    patient: l("Your turn: complete the lines marked for you.", "Ваша очередь: заполните отмеченные для вас пункты.", "Navbat sizda: siz uchun belgilangan bandlarni to'ldiring."),
    hospital: l("All your documents are in. The hospital is preparing the doctor's letter.", "Все документы получены. Клиника готовит письмо врача.", "Barcha hujjatlaringiz qabul qilindi. Shifoxona shifokor xatini tayyorlamoqda."),
    coordinator: l("Your coordinator is checking the documents and filing your visa.", "Координатор проверяет документы и подаёт заявку на визу.", "Koordinator hujjatlarni tekshirib, vizangizni rasmiylashtirmoqda."),
    done: l("Your e-visa is ready. Download it below and carry a printed copy.", "Ваша электронная виза готова. Скачайте её ниже и возьмите распечатку с собой.", "E-vizangiz tayyor. Uni quyida yuklab oling va bosma nusxasini olib yuring."),
  } satisfies Record<VisaOwner | "done", L>,
  owner: {
    patient: l("You", "Вы", "Siz"),
    hospital: l("Hospital", "Клиника", "Shifoxona"),
    coordinator: l("Coordinator", "Координатор", "Koordinator"),
  } satisfies Record<VisaOwner, L>,
  steps: {
    details: l("Your details, as in the passport", "Ваши данные, как в паспорте", "Ma'lumotlaringiz, pasportdagidek"),
    passport: l("Passport bio page", "Страница паспорта с фото", "Pasportning rasmli sahifasi"),
    photo: l("Photo, white background", "Фото на белом фоне", "Oq fondagi rasm"),
    reports: l("Medical reports", "Медицинские документы", "Tibbiy hujjatlar"),
    attendants: l("Attendants' passports", "Паспорта сопровождающих", "Hamrohlar pasportlari"),
    letter: l("Hospital's invitation letter", "Приглашение от клиники", "Shifoxona taklifnomasi"),
    review: l("Documents checked", "Документы проверены", "Hujjatlar tekshirildi"),
    filed: l("Visa application filed", "Заявка на визу подана", "Viza arizasi topshirildi"),
    granted: l("E-visa issued", "Электронная виза выдана", "E-viza berildi"),
  } satisfies Record<VisaStep, L>,
  hints: {
    passport: l("A clear scan or photo of the page with your photo. Valid at least 6 months after you arrive.", "Чёткий скан или фото страницы с фотографией. Срок действия — не менее 6 месяцев после приезда.", "Rasmli sahifaning aniq skani yoki surati. Kelganingizdan keyin kamida 6 oy amal qilishi kerak."),
    photo: l("Recent, front-facing, white background, no glasses. JPG or PNG.", "Недавнее фото анфас, на белом фоне, без очков. JPG или PNG.", "Yaqinda olingan, to'g'ridan, oq fonda, ko'zoynaksiz. JPG yoki PNG."),
    reports: l("Your latest reports and your doctor's referral, if you have one.", "Последние результаты обследований и направление врача, если есть.", "So'nggi tahlillar va shifokor yo'llanmasi, agar bo'lsa."),
    attendants: l("The bio page of each person travelling with you (up to 2).", "Страница с фото каждого сопровождающего (до 2 человек).", "Siz bilan boradigan har bir kishining rasmli sahifasi (2 tagacha)."),
  },
  status: {
    done: l("Done", "Готово", "Tayyor"),
    pending: l("Pending", "Ожидает", "Kutilmoqda"),
    rejected: l("Please upload again", "Загрузите ещё раз", "Qayta yuklang"),
  },
  upload: l("Upload", "Загрузить", "Yuklash"),
  replace: l("Replace", "Заменить", "Almashtirish"),
  saveDetails: l("Save details", "Сохранить данные", "Saqlash"),
  download: l("Download your e-visa", "Скачать электронную визу", "E-vizani yuklab olish"),
  saved: l("Saved", "Сохранено", "Saqlandi"),
  uploaded: l("Uploaded — the checklist is updated", "Загружено — список обновлён", "Yuklandi — ro'yxat yangilandi"),
  badFile: l("That file could not be used. Upload a PDF or a photo up to 14 MB.", "Этот файл не подходит. Загрузите PDF или фото до 14 МБ.", "Bu fayl mos emas. 14 MB gacha PDF yoki rasm yuklang."),
  fixDetails: l("Some details need attention: see the marked fields.", "Некоторые данные требуют внимания — см. отмеченные поля.", "Ba'zi ma'lumotlarni to'g'rilash kerak — belgilangan maydonlarga qarang."),
  problem: {
    missing: l("Required", "Обязательно", "Majburiy"),
    date: l("Use the date picker", "Укажите дату", "Sanani tanlang"),
    expiry: l("Must be valid 6 months after you arrive", "Должен действовать 6 месяцев после приезда", "Kelganingizdan keyin 6 oy amal qilishi kerak"),
  },
  fields: {
    fullName: l("Full name, exactly as in the passport", "Полное имя, как в паспорте", "To'liq ism, pasportdagidek"),
    dateOfBirth: l("Date of birth", "Дата рождения", "Tug'ilgan sana"),
    placeOfBirth: l("Place of birth", "Место рождения", "Tug'ilgan joy"),
    nationality: l("Nationality", "Гражданство", "Fuqarolik"),
    passportNumber: l("Passport number", "Номер паспорта", "Pasport raqami"),
    passportIssued: l("Passport issued on", "Дата выдачи паспорта", "Pasport berilgan sana"),
    passportExpires: l("Passport valid until", "Паспорт действителен до", "Pasport amal qilish muddati"),
    passportPlace: l("Place of issue", "Место выдачи", "Berilgan joy"),
    homeAddress: l("Home address", "Домашний адрес", "Uy manzili"),
    fatherName: l("Father's name", "Имя отца", "Otasining ismi"),
    motherName: l("Mother's name", "Имя матери", "Onasining ismi"),
    maritalStatus: l("Marital status", "Семейное положение", "Oilaviy holat"),
    profession: l("Profession", "Профессия", "Kasb"),
    arrivalDate: l("Expected arrival in India", "Ожидаемая дата приезда в Индию", "Hindistonga kutilayotgan kelish sanasi"),
    arrivalPort: l("Arrival airport", "Аэропорт прибытия", "Kelish aeroporti"),
  } satisfies Record<keyof VisaDetails, L>,
  letter: {
    title: l("Upload the doctor's letter", "Загрузите письмо врача", "Shifokor xatini yuklang"),
    lead: l(
      "For the patient's e-Medical visa: the invitation letter on your letterhead, naming the patient, their nationality and passport number, the treatment and expected dates, and any attendant.",
      "Для электронной медицинской визы пациента: приглашение на бланке клиники с именем пациента, гражданством и номером паспорта, лечением и ожидаемыми датами, а также сопровождающими.",
      "Bemorning e-tibbiy vizasi uchun: bemor ismi, fuqaroligi va pasport raqami, davolash va kutilayotgan sanalar hamda hamrohlar ko'rsatilgan shifoxona blankasidagi taklifnoma.",
    ),
    patient: l("Patient", "Пациент", "Bemor"),
    done: l("Thank you. The letter is uploaded and the coordinator has been told.", "Спасибо. Письмо загружено, координатор уведомлён.", "Rahmat. Xat yuklandi va koordinatorga xabar berildi."),
    expired: l("This link has expired or is not valid. Ask the Shifain coordinator for a new one.", "Ссылка устарела или недействительна. Попросите координатора Shifain прислать новую.", "Havola eskirgan yoki noto'g'ri. Shifain koordinatoridan yangisini so'rang."),
    already: l("A letter has already been uploaded. Uploading again replaces it.", "Письмо уже загружено. Повторная загрузка заменит его.", "Xat allaqachon yuklangan. Qayta yuklash uni almashtiradi."),
  },
};
