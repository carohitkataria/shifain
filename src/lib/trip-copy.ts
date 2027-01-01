import type { L } from "./content-types";
import type { CabChoice, FlightBooking, HotelChoice, TripProblem } from "./trip-rules";

const l = (en: string, ru: string, uz: string): L => ({ en, ru, uz });

/** Words of the patient's "Plan your trip" screen and the plan card on the home screen. */
export const TRIP = {
  lead: l(
    "Choose what you would like for your trip. It is saved as a draft you can change any time; send it to your coordinator when you are ready and they confirm each part with you.",
    "Выберите, что нужно для поездки. Всё сохраняется как черновик, который можно менять; когда будете готовы — отправьте координатору, и он подтвердит каждый пункт.",
    "Safaringiz uchun kerakli narsalarni tanlang. Hammasi qoralama sifatida saqlanadi va istalgan vaqtda o'zgartirish mumkin; tayyor bo'lganda koordinatorga yuboring — u har bir bandni siz bilan tasdiqlaydi.",
  ),
  hospital: l("Hospital", "Клиника", "Shifoxona"),
  hospitalAny: l("Let my coordinator recommend", "Пусть координатор порекомендует", "Koordinator tavsiya qilsin"),
  hospitalNone: l("Partner hospitals appear here once your plan names the specialty.", "Клиники-партнёры появятся здесь, когда в плане будет указана специальность.", "Rejada mutaxassislik ko'rsatilgach, hamkor shifoxonalar shu yerda chiqadi."),
  dates: l("Dates", "Даты", "Sanalar"),
  arrival: l("Arriving in India", "Прилёт в Индию", "Hindistonga kelish"),
  return: l("Flying home", "Вылет домой", "Uyga qaytish"),
  flights: l("Flights", "Авиабилеты", "Aviachiptalar"),
  flightBooking: {
    shifain: l("Shifain books my flights", "Shifain покупает билеты", "Chiptalarni Shifain oladi"),
    self: l("I have booked my flight", "Я уже купил(а) билет", "Chiptani o'zim oldim"),
    later: l("Decide later", "Решу позже", "Keyinroq hal qilaman"),
  } satisfies Record<FlightBooking, L>,
  flightFrom: l("Flying from (city)", "Откуда (город)", "Qayerdan (shahar)"),
  airline: l("Airline", "Авиакомпания", "Aviakompaniya"),
  flightNumber: l("Flight number", "Номер рейса", "Reys raqami"),
  landingDate: l("Landing date in India", "Дата прилёта в Индию", "Hindistonga qo'nish sanasi"),
  ticketIn: l("Ticket or boarding pass: flight to India", "Билет или посадочный: рейс в Индию", "Chipta yoki bort talon: Hindistonga reys"),
  ticketOut: l("Ticket or boarding pass: flight home", "Билет или посадочный: обратный рейс", "Chipta yoki bort talon: qaytish reysi"),
  ticketKept: l("Uploaded. Choose a file to replace it.", "Загружено. Выберите файл, чтобы заменить.", "Yuklandi. Almashtirish uchun fayl tanlang."),
  ticketHint: l("PDF or photo. No flight number needed: the ticket shows it.", "PDF или фото. Номер рейса не нужен — он есть в билете.", "PDF yoki rasm. Reys raqami shart emas — chiptada bor."),
  returnAuto: (days: number) => l(`Filled from your plan: ${days} days in India. You can change it.`, `Заполнено по плану: ${days} дн. в Индии. Можно изменить.`, `Reja bo'yicha to'ldirildi: Hindistonda ${days} kun. O'zgartirish mumkin.`),
  arrivalTime: l("Lands at (India time)", "Прилёт (время Индии)", "Qo'nish vaqti (Hindiston vaqti)"),
  cab: l("Car", "Машина", "Mashina"),
  cabChoice: {
    pickup: l("Airport pickup", "Встреча в аэропорту", "Aeroportda kutib olish"),
    "pickup-drop": l("Airport pickup and drop", "Встреча и проводы в аэропорт", "Aeroportda kutib olish va kuzatish"),
    daily: l("Pickup, drop and a car for hospital visits", "Встреча, проводы и машина для поездок в клинику", "Kutib olish, kuzatish va shifoxonaga qatnash uchun mashina"),
    none: l("No car needed", "Машина не нужна", "Mashina kerak emas"),
  } satisfies Record<CabChoice, L>,
  hotel: l("Stay", "Проживание", "Turar joy"),
  hotelChoice: {
    shifain: l("Shifain arranges a hotel near the hospital", "Shifain бронирует отель рядом с клиникой", "Shifain shifoxona yaqinidan mehmonxona topadi"),
    self: l("I'll arrange my own stay", "Найду жильё сам(а)", "Turar joyni o'zim topaman"),
  } satisfies Record<HotelChoice, L>,
  hotelNote: l("Anything about the stay (budget, kitchen, floor)", "Пожелания к жилью (бюджет, кухня, этаж)", "Turar joy bo'yicha istaklar (byudjet, oshxona, qavat)"),
  interpreter: l("Interpreter at the hospital", "Переводчик в клинике", "Shifoxonada tarjimon"),
  yes: l("Yes", "Да", "Ha"),
  no: l("No", "Нет", "Yo'q"),
  companions: l("People travelling with me", "Сопровождающие", "Men bilan boradiganlar"),
  note: l("Anything else for your coordinator", "Что ещё передать координатору", "Koordinatorga yana nima demoqchisiz"),
  save: l("Save draft", "Сохранить черновик", "Qoralamani saqlash"),
  send: l("Send to my coordinator", "Отправить координатору", "Koordinatorga yuborish"),
  draft: (when: string) => l(`Draft saved ${when}`, `Черновик сохранён ${when}`, `Qoralama saqlandi ${when}`),
  sent: (when: string) => l(`Sent to your coordinator ${when}. Changes are saved as a new draft.`, `Отправлено координатору ${when}. Изменения сохранятся как новый черновик.`, `Koordinatorga ${when} yuborildi. O'zgarishlar yangi qoralama bo'lib saqlanadi.`),
  savedOk: l("Saved as a draft", "Сохранено как черновик", "Qoralama saqlandi"),
  sentOk: l("Sent — your coordinator will confirm each part with you", "Отправлено — координатор подтвердит каждый пункт", "Yuborildi — koordinator har bir bandni tasdiqlaydi"),
  notSent: l("Saved as a draft, not sent yet: fix the marked lines first.", "Сохранено как черновик, но не отправлено: сначала исправьте отмеченное.", "Qoralama saqlandi, lekin yuborilmadi: avval belgilanganlarni tuzating."),
  slow: l("Too many saves in a short time. Try again in a few minutes.", "Слишком много сохранений подряд. Попробуйте через несколько минут.", "Juda ko'p saqlash. Bir necha daqiqadan keyin urinib ko'ring."),
  problem: {
    "arrival-past": l("The arrival date has passed", "Дата прилёта уже прошла", "Kelish sanasi o'tib ketgan"),
    "return-before": l("The return must be after the arrival", "Вылет должен быть после прилёта", "Qaytish kelishdan keyin bo'lishi kerak"),
    "flight-details": l("Add the landing date and time so we can meet you", "Укажите дату и время прилёта, чтобы мы вас встретили", "Sizni kutib olishimiz uchun qo'nish sanasi va vaqtini kiriting"),
  } satisfies Record<TripProblem, L>,
  visa: l("Visa", "Виза", "Viza"),
  visaOpen: l("Open your visa page", "Открыть страницу визы", "Viza sahifasini ochish"),
};

/** The plan card at the top of the home screen. */
export const HOME_PLAN = {
  trip: l("Plan your trip", "Спланировать поездку", "Safarni rejalashtirish"),
};

/** The planner layout: tabs, the day-by-day view and the summary panel. */
export const PLANNER = {
  title: l("Your treatment trip", "Ваша поездка на лечение", "Davolanish safaringiz"),
  toIndia: l("India", "Индия", "Hindiston"),
  yourCity: l("Your city", "Ваш город", "Shahringiz"),
  nights: (n: number) => l(`${n} night${n === 1 ? "" : "s"}`, `Ночей: ${n}`, `${n} kecha`),
  travellers: (n: number) => l(`${n} traveller${n === 1 ? "" : "s"}`, `Путешественников: ${n}`, `${n} yo'lovchi`),
  datesOpen: l("Dates not chosen", "Даты не выбраны", "Sanalar tanlanmagan"),
  statusDraft: l("Draft", "Черновик", "Qoralama"),
  statusSent: l("Sent", "Отправлено", "Yuborildi"),
  tabs: {
    plan: l("Day plan", "План по дням", "Kunlik reja"),
    flights: l("Flights & dates", "Перелёт и даты", "Parvoz va sanalar"),
    hospital: l("Hospital", "Клиника", "Shifoxona"),
    stay: l("Stay", "Проживание", "Turar joy"),
    car: l("Car", "Машина", "Mashina"),
    extras: l("Extras", "Дополнительно", "Qo'shimcha"),
  },
  day: (n: number) => l(`Day ${n}`, `День ${n}`, `${n}-kun`),
  role: {
    arrival: l("Arrival", "Прилёт", "Kelish"),
    treatment: l("Treatment", "Лечение", "Davolanish"),
    departure: l("Going home", "Возвращение домой", "Uyga qaytish"),
  },
  restDay: l("A free day. Your coordinator adds visits as the hospital confirms them.", "Свободный день. Координатор добавит визиты, когда клиника их подтвердит.", "Bo'sh kun. Shifoxona tasdiqlagach, koordinator tashriflarni qo'shadi."),
  datesHint: l("Choose your dates under Flights & dates to see each day with its date.", "Выберите даты во вкладке «Перелёт и даты», чтобы увидеть каждый день с датой.", "Har bir kunni sanasi bilan ko'rish uchun «Parvoz va sanalar»da sanalarni tanlang."),
  kind: {
    flight: l("Flight", "Перелёт", "Parvoz"),
    car: l("Car", "Машина", "Mashina"),
    stay: l("Stay", "Жильё", "Turar joy"),
    hospital: l("Hospital", "Клиника", "Shifoxona"),
  },
  step: {
    "flight-in": {
      arranged: l("Flight to India, booked by Shifain", "Перелёт в Индию — билеты покупает Shifain", "Hindistonga parvoz — chiptani Shifain oladi"),
      own: l("Your flight to India", "Ваш рейс в Индию", "Hindistonga reysingiz"),
      open: l("Flight to India not chosen yet", "Перелёт в Индию ещё не выбран", "Hindistonga parvoz hali tanlanmagan"),
      off: l("No flight", "Без перелёта", "Parvozsiz"),
    },
    pickup: {
      arranged: l("Airport pickup to your stay", "Встреча в аэропорту и трансфер", "Aeroportda kutib olish va manzilga olib borish"),
      own: l("Airport pickup", "Встреча в аэропорту", "Aeroportda kutib olish"),
      open: l("Airport pickup", "Встреча в аэропорту", "Aeroportda kutib olish"),
      off: l("No airport pickup", "Без встречи в аэропорту", "Aeroportda kutib olishsiz"),
    },
    "hotel-in": {
      arranged: l("Check in near the hospital", "Заселение рядом с клиникой", "Shifoxona yaqinida joylashish"),
      own: l("Your own stay", "Ваше жильё", "O'z turar joyingiz"),
      open: l("Stay not chosen yet", "Жильё ещё не выбрано", "Turar joy hali tanlanmagan"),
      off: l("No stay needed", "Жильё не нужно", "Turar joy kerak emas"),
    },
    car: {
      arranged: l("Car to the hospital and back", "Машина в клинику и обратно", "Shifoxonaga borish-qaytish uchun mashina"),
      own: l("Car", "Машина", "Mashina"),
      open: l("Car", "Машина", "Mashina"),
      off: l("No car", "Без машины", "Mashinasiz"),
    },
    "hotel-out": {
      arranged: l("Check out", "Выезд из отеля", "Mehmonxonadan chiqish"),
      own: l("Leave your stay", "Выезд", "Turar joydan chiqish"),
      open: l("Check out", "Выезд", "Chiqish"),
      off: l("No stay", "Без жилья", "Turar joysiz"),
    },
    drop: {
      arranged: l("Drop to the airport", "Трансфер в аэропорт", "Aeroportga olib borish"),
      own: l("Drop to the airport", "Трансфер в аэропорт", "Aeroportga olib borish"),
      open: l("Drop to the airport", "Трансфер в аэропорт", "Aeroportga olib borish"),
      off: l("No airport drop", "Без трансфера в аэропорт", "Aeroportga olib borishsiz"),
    },
    "flight-out": {
      arranged: l("Flight home, booked by Shifain", "Обратный рейс — билеты покупает Shifain", "Uyga parvoz — chiptani Shifain oladi"),
      own: l("Your flight home", "Ваш обратный рейс", "Uyga reysingiz"),
      open: l("Flight home not chosen yet", "Обратный рейс ещё не выбран", "Uyga parvoz hali tanlanmagan"),
      off: l("No flight", "Без перелёта", "Parvozsiz"),
    },
  },
  state: {
    arranged: l("Shifain arranges", "Организует Shifain", "Shifain tashkil qiladi"),
    own: l("Your own", "Сами", "O'zingiz"),
    open: l("Not decided", "Не выбрано", "Tanlanmagan"),
    off: l("Not needed", "Не нужно", "Kerak emas"),
  },
  change: l("Change", "Изменить", "O'zgartirish"),
  choose: l("Choose", "Выбрать", "Tanlash"),
  selected: l("Selected", "Выбрано", "Tanlangan"),
  recommended: l("Recommended", "Рекомендуем", "Tavsiya etiladi"),
  coordinatorPick: l("Your coordinator suggests the best fit for your treatment and budget.", "Координатор предложит лучший вариант под ваше лечение и бюджет.", "Koordinator davolanishingiz va byudjetingizga mosini taklif qiladi."),
  summary: l("Trip summary", "Итог поездки", "Safar xulosasi"),
  summaryNote: l(
    "Nothing is booked or paid yet. Your coordinator confirms each part with you, with prices, before anything is booked.",
    "Пока ничего не бронируется и не оплачивается. Координатор подтвердит с вами каждый пункт и цены до бронирования.",
    "Hozircha hech narsa band qilinmaydi va to'lanmaydi. Band qilishdan oldin koordinator har bir bandni narxlari bilan siz bilan tasdiqlaydi.",
  ),
  travellingWith: l("Travelling", "Едут", "Boradiganlar"),
  you: l("You", "Вы", "Siz"),
  companion: (n: number) => l(`+ ${n} companion${n === 1 ? "" : "s"}`, `+ сопровождающих: ${n}`, `+ ${n} hamroh`),
  fromCity: l("Flying from (city)", "Вылет из (город)", "Qayerdan uchasiz (shahar)"),
};
