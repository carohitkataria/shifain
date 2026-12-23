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
    none: l("No stay needed", "Проживание не нужно", "Turar joy kerak emas"),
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
    "flight-details": l("Add your flight number so we can meet you", "Укажите номер рейса, чтобы мы вас встретили", "Sizni kutib olishimiz uchun reys raqamini kiriting"),
  } satisfies Record<TripProblem, L>,
  visa: l("Visa", "Виза", "Viza"),
  visaOpen: l("Open your visa page", "Открыть страницу визы", "Viza sahifasini ochish"),
};

/** The plan card at the top of the home screen. */
export const HOME_PLAN = {
  workingTitle: l("We're preparing your plan", "Мы готовим ваш план", "Rejangizni tayyorlayapmiz"),
  workingBody: l(
    "This runs in the background and takes a few minutes — this page updates by itself. Meanwhile you can choose your trip options; they are saved as a draft.",
    "Это происходит в фоне и занимает несколько минут — страница обновится сама. А пока можно выбрать параметры поездки — они сохранятся как черновик.",
    "Bu fonda bajariladi va bir necha daqiqa oladi — sahifa o'zi yangilanadi. Bu orada safar parametrlarini tanlashingiz mumkin — ular qoralama sifatida saqlanadi.",
  ),
  handTitle: l("Your coordinator is preparing your plan", "Координатор готовит ваш план", "Koordinator rejangizni tayyorlamoqda"),
  handBody: l("They will message you here as soon as it is ready. You can choose your trip options meanwhile.", "Он напишет вам здесь, как только план будет готов. А пока можно выбрать параметры поездки.", "Reja tayyor bo'lishi bilan shu yerda xabar beradi. Bu orada safar parametrlarini tanlashingiz mumkin."),
  readyTitle: l("Your plan is ready", "Ваш план готов", "Rejangiz tayyor"),
  readyBody: l("Read it, then choose your hospital, flights, car and stay.", "Прочитайте его, затем выберите клинику, перелёт, машину и проживание.", "Uni o'qing, so'ng shifoxona, parvoz, mashina va turar joyni tanlang."),
  viewPlan: l("View your plan", "Открыть план", "Rejani ochish"),
  trip: l("Plan your trip", "Спланировать поездку", "Safarni rejalashtirish"),
  tripDraft: l("Trip choices: draft", "Поездка: черновик", "Safar: qoralama"),
  tripSent: l("Trip choices: sent", "Поездка: отправлено", "Safar: yuborildi"),
};
