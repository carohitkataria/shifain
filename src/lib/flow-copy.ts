import type { L } from "./content-types";
import type { CheckinKey, Feeling, HoldReason, StepKey, Turn } from "./flow-rules";

const l = (en: string, ru: string, uz: string): L => ({ en, ru, uz });

/** The seven steps, as the patient would ask them. */
export const STEPS: L[] = [
  l("Can you help me?", "Вы можете мне помочь?", "Menga yordam bera olasizmi?"),
  l("Do you understand my case?", "Вы поняли мой случай?", "Holatimni tushundingizmi?"),
  l("What are my options?", "Какие у меня варианты?", "Qanday variantlarim bor?"),
  l("Do I trust it?", "Доверяю ли я этому выбору?", "Bunga ishonamanmi?"),
  l("Getting there", "Подготовка к поездке", "Yo'lga tayyorgarlik"),
  l("In India", "В Индии", "Hindistonda"),
  l("Recovery at home", "Восстановление дома", "Uyda tiklanish"),
];

export const TURN: Record<Turn, L> = {
  you: l("Your turn", "Ваш ход", "Navbat sizda"),
  shifain: l("Waiting for Shifain", "Ждём Shifain", "Shifain javobini kutyapmiz"),
  hospital: l("Waiting for the hospital", "Ждём клинику", "Shifoxona javobini kutyapmiz"),
  none: l("Nothing to do now", "Сейчас ничего делать не нужно", "Hozir hech narsa qilish shart emas"),
};

type Now = { title: L; body: L; /** The one main button; none when there is nothing for the patient to do. */ button?: L };
export const NOW: Record<StepKey, Now> = {
  start: {
    title: l("Upload your reports to begin", "Загрузите документы, чтобы начать", "Boshlash uchun hujjatlaringizni yuklang"),
    body: l("We read them and fill in your case. You only check it. No reports? Tell us the problem.", "Мы прочитаем их и заполним ваш случай. Вы только проверите. Нет документов? Расскажите о проблеме.", "Biz ularni o'qib, holatingizni to'ldiramiz. Siz faqat tekshirasiz. Hujjat yo'qmi? Muammoni aytib bering."),
    button: l("Start my case", "Открыть случай", "Holatni ochish"),
  },
  reading: {
    title: l("We are reading your case", "Мы изучаем ваш случай", "Holatingizni o'qiyapmiz"),
    body: l("This takes a few minutes. The page updates by itself; you can close it.", "Это займёт несколько минут. Страница обновится сама; её можно закрыть.", "Bu bir necha daqiqa oladi. Sahifa o'zi yangilanadi; uni yopsangiz ham bo'ladi."),
  },
  "by-hand": {
    title: l("Your coordinator is preparing your plan", "Координатор готовит ваш план", "Koordinator rejangizni tayyorlamoqda"),
    body: l("They will message you here as soon as it is ready.", "Он напишет вам здесь, как только план будет готов.", "Reja tayyor bo'lishi bilan shu yerda xabar beradi."),
  },
  "choose-hospital": {
    title: l("Your plan is ready. Choose a hospital", "План готов. Выберите клинику", "Rejangiz tayyor. Shifoxonani tanlang"),
    body: l("See 3 or 4 hospitals with an estimate, or let your coordinator choose.", "Посмотрите 3–4 клиники с примерной ценой или доверьте выбор координатору.", "Taxminiy narxi bilan 3–4 ta shifoxonani ko'ring yoki tanlashni koordinatorga topshiring."),
    button: l("See my options", "Посмотреть варианты", "Variantlarni ko'rish"),
  },
  checking: {
    title: l("We are checking your case file", "Мы проверяем ваш случай", "Holatingiz faylini tekshiryapmiz"),
    body: l("A coordinator compares it with your reports, then sends it to the hospital without your name.", "Координатор сверит его с документами и отправит в клинику без вашего имени.", "Koordinator uni hujjatlaringiz bilan solishtiradi, so'ng shifoxonaga ismingizsiz yuboradi."),
  },
  "hospital-reply": {
    title: l("The hospital is reading your case", "Клиника изучает ваш случай", "Shifoxona holatingizni o'qiyapti"),
    body: l("They answer whether they can treat you, and at what price.", "Клиника ответит, может ли вас принять и сколько это стоит.", "Ular sizni davolay olishini va narxini aytadi."),
  },
  "need-info": {
    title: l("The hospital has a question", "У клиники есть вопрос", "Shifoxonaning savoli bor"),
    body: l("Answer it and they can give you a price.", "Ответьте, и клиника сможет назвать цену.", "Javob bersangiz, ular narxni ayta oladi."),
    button: l("Answer the question", "Ответить", "Javob berish"),
  },
  "no-hospital": {
    title: l("Let's try another hospital", "Попробуем другую клинику", "Boshqa shifoxonani ko'ramiz"),
    body: l("The hospital you chose cannot take this case. Choose another, or let your coordinator choose.", "Выбранная клиника не может принять этот случай. Выберите другую или доверьте выбор координатору.", "Tanlagan shifoxonangiz bu holatni qabul qila olmaydi. Boshqasini tanlang yoki koordinatorga topshiring."),
    button: l("Choose another hospital", "Выбрать другую клинику", "Boshqa shifoxonani tanlash"),
  },
  decide: {
    title: l("You have a confirmed price", "У вас есть подтверждённая цена", "Tasdiqlangan narx bor"),
    body: l("Read what it includes and talk to the doctor first if you like. Nothing is booked until you accept.", "Посмотрите, что входит, и при желании сначала поговорите с врачом. Без вашего согласия ничего не бронируется.", "Nimalar kirishini o'qing, xohlasangiz avval shifokor bilan gaplashing. Siz rozi bo'lmaguningizcha hech narsa band qilinmaydi."),
    button: l("See the price and decide", "Посмотреть цену и решить", "Narxni ko'rib, qaror qilish"),
  },
  passport: {
    title: l("Add your passport", "Добавьте паспорт", "Pasportingizni qo'shing"),
    body: l("One photo of the page with your picture. We fill in the visa form from it.", "Одно фото страницы с вашей фотографией. По нему мы заполним анкету на визу.", "Rasmingiz bor sahifaning bitta surati. Undan viza anketasini to'ldiramiz."),
    button: l("Add my passport", "Добавить паспорт", "Pasportni qo'shish"),
  },
  visa: {
    title: l("Next: your visa", "Дальше: виза", "Keyingisi: viza"),
    body: l("The checklist shows what is left and whose turn it is.", "В списке видно, что осталось и чей сейчас ход.", "Ro'yxatda nima qolgani va navbat kimda ekani ko'rinadi."),
    button: l("Continue my visa", "Продолжить с визой", "Vizani davom ettirish"),
  },
  "visa-waiting": {
    title: l("We are checking your visa papers", "Мы проверяем документы на визу", "Viza hujjatlarini tekshiryapmiz"),
    body: l("We write to you here when it is done.", "Мы напишем вам здесь, когда всё будет готово.", "Tayyor bo'lganda shu yerda yozamiz."),
  },
  dates: {
    title: l("Choose your travel dates", "Выберите даты поездки", "Safar sanalarini tanlang"),
    body: l("Flights, hotel and car on one page. Your coordinator confirms each part.", "Перелёт, отель и машина на одной странице. Координатор подтвердит каждую часть.", "Parvoz, mehmonxona va mashina bitta sahifada. Koordinator har birini tasdiqlaydi."),
    button: l("Plan my trip", "Спланировать поездку", "Safarni rejalashtirish"),
  },
  booking: {
    title: l("We are arranging your trip", "Мы организуем вашу поездку", "Safaringizni tashkil qilyapmiz"),
    body: l("Your coordinator confirms the flight, car and hotel here.", "Координатор подтвердит здесь перелёт, машину и отель.", "Koordinator parvoz, mashina va mehmonxonani shu yerda tasdiqlaydi."),
  },
  ready: {
    title: l("You are ready to fly", "Вы готовы к вылету", "Uchishga tayyorsiz"),
    body: l("Everything is in your calendar: flight, driver, hotel and hospital.", "Всё в календаре: рейс, водитель, отель и клиника.", "Hammasi taqvimda: parvoz, haydovchi, mehmonxona va shifoxona."),
    button: l("Open my calendar", "Открыть календарь", "Taqvimni ochish"),
  },
  "in-india": {
    title: l("Today", "Сегодня", "Bugun"),
    body: l("Your day is below. Your coordinator is one message away.", "Ваш день показан ниже. Координатор всегда на связи.", "Kuningiz quyida. Koordinator doim aloqada."),
    button: l("Message my coordinator", "Написать координатору", "Koordinatorga yozish"),
  },
  checkin: {
    title: l("How are you feeling?", "Как вы себя чувствуете?", "O'zingizni qanday his qilyapsiz?"),
    body: l("One tap. Your coordinator sees the answer and tells the doctor if needed.", "Одно нажатие. Координатор увидит ответ и при необходимости сообщит врачу.", "Bitta bosish. Koordinator javobni ko'radi va kerak bo'lsa shifokorga aytadi."),
  },
  home: {
    title: l("You are home", "Вы дома", "Uydasiz"),
    body: l("Your reports stay here. Write or book a call with the doctor at any time.", "Ваши документы остаются здесь. Пишите или запишитесь на звонок врача в любое время.", "Hujjatlaringiz shu yerda qoladi. Istalgan vaqtda yozing yoki shifokor bilan qo'ng'iroq belgilang."),
    button: l("Ask the doctor", "Спросить врача", "Shifokordan so'rash"),
  },
  hold: {
    title: l("Your case is paused", "Ваш случай на паузе", "Holatingiz to'xtatib turilgan"),
    body: l("Nothing is lost. Your coordinator will write to you about it.", "Ничего не потеряно. Координатор напишет вам об этом.", "Hech narsa yo'qolmaydi. Koordinator bu haqda sizga yozadi."),
    button: l("Continue my case", "Продолжить", "Davom ettirish"),
  },
};

export const FLOW = {
  step: (n: number, of: number) => l(`Step ${n} of ${of}`, `Шаг ${n} из ${of}`, `${n}-qadam, jami ${of}`),
  due: (when: string) => l(`Reply due by ${when}`, `Ответ до ${when}`, `Javob muddati: ${when}`),
  sameDay: l("Generally the same day.", "Обычно в тот же день.", "Odatda shu kuniyoq."),
  allSteps: l("See all seven steps", "Все семь шагов", "Yettita qadamni ko'rish"),
  viewPlan: l("Read my plan", "Прочитать план", "Rejani o'qish"),
  canIVisa: l("Can I get a visa?", "Дадут ли мне визу?", "Viza ola olamanmi?"),
  estimate: l("Estimate", "Примерная цена", "Taxminiy narx"),
  confirmed: l("Confirmed price", "Подтверждённая цена", "Tasdiqlangan narx"),
  trouble: l("Something changed?", "Что-то изменилось?", "Biror narsa o'zgardimi?"),
  troubleLead: l("Tell us and we pause the case and help. You can continue any time.", "Скажите нам: мы поставим случай на паузу и поможем. Продолжить можно в любое время.", "Bizga ayting: holatni to'xtatib turamiz va yordam beramiz. Istalgan vaqtda davom ettirasiz."),
  hold: {
    price: l("The price is too high", "Цена слишком высокая", "Narx juda baland"),
    unfit: l("I am not well enough to travel", "Состояние не позволяет лететь", "Sog'lig'im safarga yo'l qo'ymaydi"),
    visa: l("My visa was refused", "Мне отказали в визе", "Viza berilmadi"),
    later: l("Not now", "Не сейчас", "Hozir emas"),
    other: l("Something else", "Другое", "Boshqa sabab"),
  } satisfies Record<HoldReason, L>,
  holdNote: l("Anything we should know? (optional)", "Что нам важно знать? (необязательно)", "Bilishimiz kerak bo'lgan narsa? (ixtiyoriy)"),
  holdSend: l("Pause and get help", "Поставить на паузу", "To'xtatib, yordam olish"),
  urgent: l("If this is an emergency, call your local ambulance now.", "Если это экстренный случай, немедленно вызовите скорую в вашем городе.", "Agar holat shoshilinch bo'lsa, hoziroq tez yordamni chaqiring."),
  feeling: { good: l("Better", "Лучше", "Yaxshiroq"), same: l("The same", "Так же", "O'zgarishsiz"), worse: l("Worse", "Хуже", "Yomonroq") } satisfies Record<Feeling, L>,
  checkin: { week1: l("Week 1 check-in", "Через неделю", "1-hafta"), week4: l("Week 4 check-in", "Через 4 недели", "4-hafta"), month3: l("Month 3 check-in", "Через 3 месяца", "3-oy") } satisfies Record<CheckinKey, L>,
  feelingNote: l("Pain, fever, the wound, medicines… (optional)", "Боль, температура, рана, лекарства… (необязательно)", "Og'riq, isitma, jarohat, dorilar… (ixtiyoriy)"),
  send: l("Send", "Отправить", "Yuborish"),
};

export const OPTIONS = {
  title: l("My options", "Мои варианты", "Variantlarim"),
  notYet: l("Your options open when your plan is ready.", "Варианты появятся, когда план будет готов.", "Variantlar reja tayyor bo'lganda ochiladi."),
  lead: l("Choose where you would like to be treated. The hospital then reads your case, without your name, and confirms the price.", "Выберите, где хотите лечиться. Клиника изучит ваш случай без имени и подтвердит цену.", "Qayerda davolanishni tanlang. Shifoxona holatingizni ismingizsiz o'qiydi va narxni tasdiqlaydi."),
  chooseHospital: l("1. Hospital", "1. Клиника", "1. Shifoxona"),
  chooseDoctor: l("2. Doctor", "2. Врач", "2. Shifokor"),
  suggested: l("Suggested", "Рекомендуем", "Tavsiya etamiz"),
  excels: l("Centre of excellence", "Экспертный центр", "Ixtisoslashgan markaz"),
  disclosure: l(
    "How we suggest: hospitals specialised in your condition come first, then the nearer ones. We have agreements with these hospitals and they may pay us a fee, which can affect the order. The price you pay is the hospital's own. Choose any hospital you like.",
    "Как мы рекомендуем: сначала клиники, которые специализируются на вашем заболевании, затем те, что ближе. С этими клиниками у нас есть договоры, и они могут платить нам вознаграждение, что может влиять на порядок. Вы платите цену самой клиники. Выбирайте любую.",
    "Qanday tavsiya qilamiz: avval kasalligingizga ixtisoslashgan shifoxonalar, keyin yaqinroqlari. Bu shifoxonalar bilan shartnomamiz bor va ular bizga haq to'lashi mumkin, bu tartibga ta'sir qilishi mumkin. Siz shifoxonaning o'z narxini to'laysiz. Istaganingizni tanlang.",
  ),
  anyHospital: l("Let my coordinator choose the hospital", "Пусть клинику выберет координатор", "Shifoxonani koordinator tanlasin"),
  anyDoctor: l("Let my coordinator choose the doctor", "Пусть врача выберет координатор", "Shifokorni koordinator tanlasin"),
  seeAll: (n: number) => l(`See all hospitals (${n} more)`, `Все клиники (ещё ${n})`, `Barcha shifoxonalar (yana ${n} ta)`),
  alsoAsk: l("Also ask this hospital for a price", "Также запросить цену здесь", "Bu shifoxonadan ham narx so'rash"),
  noPrice: l("Price on request", "Цена по запросу", "Narx so'rov bo'yicha"),
  days: (n: number) => l(`about ${n} days in hospital`, `около ${n} дн. в клинике`, `shifoxonada taxminan ${n} kun`),
  years: (n: number) => l(`${n} years' experience`, `стаж ${n} лет`, `${n} yil tajriba`),
  consent: l("Shifain may send my case file, without my name or phone number, to the hospitals I choose.", "Shifain может отправить мой случай, без имени и телефона, в выбранные мной клиники.", "Shifain holatim faylini ismim va telefon raqamimsiz men tanlagan shifoxonalarga yuborishi mumkin."),
  consentCoordinator: l("If you let your coordinator choose, this covers the hospitals they choose for you.", "Если выбирает координатор, это относится и к выбранным им клиникам.", "Tanlashni koordinatorga topshirsangiz, bu u tanlagan shifoxonalarga ham tegishli."),
  save: l("Ask for a confirmed price", "Запросить точную цену", "Tasdiqlangan narxni so'rash"),
  change: l("Change my choice", "Изменить выбор", "Tanlovni o'zgartirish"),
  none: l("No hospital is listed for this yet. Your coordinator will find the right one.", "Пока нет подходящих клиник в списке. Координатор подберёт нужную.", "Hozircha ro'yxatda mos shifoxona yo'q. Koordinator to'g'risini topadi."),
  asked: l("Hospitals asked", "Запросы в клиники", "So'ralgan shifoxonalar"),
  state: {
    checking: l("We check your case file, then send it", "Проверяем случай, затем отправим", "Faylni tekshirib, keyin yuboramiz"),
    sent: l("Sent, waiting for the reply", "Отправлено, ждём ответа", "Yuborildi, javob kutilmoqda"),
    "can-treat": l("Can treat you, price to follow", "Могут принять, цена будет позже", "Davolay oladi, narx keyinroq"),
    "need-info": l("Needs more information", "Нужны уточнения", "Qo'shimcha ma'lumot kerak"),
    quote: l("Confirmed price", "Подтверждённая цена", "Tasdiqlangan narx"),
    cannot: l("Cannot take this case", "Не может принять", "Qabul qila olmaydi"),
    accepted: l("You accepted", "Вы приняли", "Siz qabul qildingiz"),
  },
  includes: l("Includes", "Входит", "Ichiga kiradi"),
  note: l("From the hospital", "От клиники", "Shifoxonadan"),
  doctor: l("Doctor", "Врач", "Shifokor"),
  answer: l("Your answer", "Ваш ответ", "Javobingiz"),
  answered: l("Your answer was sent to your coordinator.", "Ваш ответ отправлен координатору.", "Javobingiz koordinatorga yuborildi."),
  sendAnswer: l("Send the answer", "Отправить ответ", "Javobni yuborish"),
  addReport: l("Add a report", "Добавить документ", "Hujjat qo'shish"),
  talk: l("Talk to the doctor first", "Сначала поговорить с врачом", "Avval shifokor bilan gaplashish"),
  accept: l("Accept this hospital and price", "Принять клинику и цену", "Shifoxona va narxni qabul qilish"),
  acceptNote: l("The hospital then receives your name and contact details. You pay the hospital, not Shifain; its deposit comes only after this.", "После этого клиника получит ваше имя и контакты. Вы платите клинике, а не Shifain; депозит возможен только после этого.", "Shundan so'ng shifoxona ismingiz va aloqa ma'lumotlaringizni oladi. Siz Shifainga emas, shifoxonaga to'laysiz; depozit faqat shundan keyin."),
  notAccept: l("The price is too high", "Цена слишком высокая", "Narx juda baland"),
  done: l("You accepted this hospital. The next step is on your home page.", "Вы приняли эту клинику. Следующий шаг на главной странице.", "Bu shifoxonani qabul qildingiz. Keyingi qadam bosh sahifada."),
};
