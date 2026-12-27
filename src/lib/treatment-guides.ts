import type { L } from "./content-types";

/**
 * The long read on a priority condition: who the treatment is for, what
 * happens, recovery, risks, flying home and what to send us. Drafted from the
 * public patient information listed under each guide.
 *
 * Medical text is not published until a doctor has read it. A guide appears on
 * the site only when GUIDE_REVIEWS names its reviewer; until then it is seen in
 * the console alone (Diseases → Treatment guides). Changing the text of a
 * reviewed guide means having it read again.
 */
export type GuideReview = { name: string; credentials: L; date: string };
export type Guide = {
  code: string;
  lead: L;
  who: L[];
  steps: L[];
  recovery: L[];
  risks: L[];
  flying: L;
  send: L;
  faqs: { q: L; a: L }[];
  sources: { title: string; url: string }[];
};

const l = (en: string, ru: string, uz: string): L => ({ en, ru, uz });

/** Condition code → the doctor who read and approved the guide. Never add a name without their written approval. */
export const GUIDE_REVIEWS: Record<string, GuideReview> = {};

export const GUIDE_COPY = {
  who: l("Who this treatment is for", "Кому подходит это лечение", "Bu davolash kimlarga mos"),
  steps: l("How it goes", "Как проходит лечение", "Davolash qanday o'tadi"),
  recovery: l("Recovery", "Восстановление", "Tiklanish"),
  risks: l("Risks to discuss with the surgeon or doctor", "Риски, которые нужно обсудить с врачом", "Shifokor bilan muhokama qilinadigan xavflar"),
  flying: l("Flying home", "Возвращение домой самолётом", "Uyga samolyotda qaytish"),
  send: l("What to send for a plan", "Что прислать для плана лечения", "Reja uchun nima yuborish kerak"),
  price: l("What the estimate covers", "Что входит в ориентировочную цену", "Taxminiy narxga nimalar kiradi"),
  priceBody: l(
    "The ranges on this page are planning figures. They usually cover the doctors' and theatre fees, the room for the planned nights, routine tests and medicines during the stay, and one check before you fly. They do not cover extra nights, anything found during treatment that was not in the plan, implants above the quoted grade, flights, visa or accommodation. The hospital confirms the price in writing after reading your reports.",
    "Диапазоны на этой странице — ориентиры для планирования. Обычно в них входят работа врачей и операционной, палата на запланированные ночи, стандартные анализы и лекарства во время пребывания и один осмотр перед вылетом. Не входят дополнительные ночи, то, что выявят в ходе лечения сверх плана, импланты классом выше указанного, перелёт, виза и проживание. Клиника подтверждает цену письменно после изучения ваших документов.",
    "Bu sahifadagi narx oralig'i rejalashtirish uchun. Odatda unga shifokorlar va operatsiya xonasi haqi, rejalashtirilgan kechalar uchun palata, yotgan paytdagi oddiy tahlillar va dorilar hamda uchishdan oldingi bitta ko'rik kiradi. Qo'shimcha kechalar, davolash paytida aniqlangan rejadan tashqari holatlar, ko'rsatilganidan yuqori toifadagi implantlar, parvoz, viza va turar joy kirmaydi. Shifoxona hujjatlaringizni o'qib chiqqach narxni yozma tasdiqlaydi.",
  ),
  faqs: l("Common questions", "Частые вопросы", "Ko'p so'raladigan savollar"),
  sources: l("Sources", "Источники", "Manbalar"),
  reviewed: l("Medically reviewed by", "Медицинская проверка:", "Tibbiy ko'rikdan o'tkazgan:"),
  notAdvice: l(
    "This page is general information, not advice for your case. In an emergency, call your local ambulance.",
    "Это общая информация, а не рекомендация для вашего случая. В экстренной ситуации вызывайте местную скорую помощь.",
    "Bu umumiy ma'lumot, sizning holatingiz bo'yicha tavsiya emas. Shoshilinch holatda mahalliy tez yordamni chaqiring.",
  ),
};

const CAA = { title: "UK Civil Aviation Authority: flying after surgery (for health professionals)", url: "https://www.caa.co.uk/passengers-and-public/passenger-guidance/health-guidance/guidance-for-health-professionals/surgical-conditions/" };

export const GUIDES: Guide[] = [
  {
    code: "coronary-artery-disease",
    lead: l(
      "When the arteries that feed the heart become narrow, medicines are the first step. If they are not enough, doctors either open the artery from inside with a stent (angioplasty) or build a new route around the blockage (bypass surgery, CABG). An angiogram shows which one fits you.",
      "Когда артерии, питающие сердце, сужаются, лечение начинают с лекарств. Если их недостаточно, врачи либо расширяют артерию изнутри и ставят стент (ангиопластика), либо создают обходной путь для крови (шунтирование, АКШ). Что подходит вам, показывает коронарография.",
      "Yurakni qon bilan ta'minlaydigan arteriyalar torayganda davolash dorilardan boshlanadi. Ular yetarli bo'lmasa, shifokorlar arteriyani ichidan kengaytirib stent qo'yadi (angioplastika) yoki qon uchun aylanma yo'l yaratadi (shuntlash, CABG). Sizga qaysi biri mosligini koronarografiya ko'rsatadi.",
    ),
    who: [
      l("People whose chest pain or breathlessness continues although they take their medicines.", "Людям, у которых боль в груди или одышка сохраняются, несмотря на лекарства.", "Dori ichishiga qaramay ko'krak og'rig'i yoki nafas qisishi davom etayotgan odamlar."),
      l("Bypass is chosen more often when several arteries are blocked, or when the patient also has diabetes.", "Шунтирование чаще выбирают, когда поражено несколько артерий или у пациента есть диабет.", "Bir nechta arteriya toraygan yoki bemorda diabet bo'lsa, ko'proq shuntlash tanlanadi."),
      l("A stent is chosen more often when one or two arteries are narrow and can be reached from inside.", "Стент чаще выбирают, когда сужены одна-две артерии и к ним можно подойти изнутри.", "Bir yoki ikki arteriya toraygan va ularga ichidan yetib borish mumkin bo'lsa, ko'proq stent tanlanadi."),
    ],
    steps: [
      l("Tests on arrival: blood tests, ECG, heart ultrasound and, if you have no recent one, an angiogram.", "Обследование по приезде: анализы крови, ЭКГ, УЗИ сердца и коронарография, если недавней нет.", "Kelgach tekshiruv: qon tahlili, EKG, yurak UZIsi va yaqinda qilinmagan bo'lsa, koronarografiya."),
      l("Angioplasty: a thin tube is passed through the wrist or groin, the artery is widened with a balloon and a stent is left in place.", "Ангиопластика: через запястье или пах вводят тонкий катетер, расширяют артерию баллоном и оставляют стент.", "Angioplastika: bilak yoki chov orqali ingichka naycha kiritiladi, arteriya balon bilan kengaytirilib, stent qoldiriladi."),
      l("Bypass: under general anaesthetic, a vessel from the chest, leg or arm is used to carry blood past the blockage. The first day or so is spent in intensive care.", "Шунтирование: под общим наркозом сосуд из грудной клетки, ноги или руки используют, чтобы провести кровь в обход сужения. Первые сутки или немного дольше пациент находится в реанимации.", "Shuntlash: umumiy narkoz ostida ko'krak, oyoq yoki qo'ldan olingan tomir orqali qon toraygan joyni aylanib o'tadi. Dastlabki bir kun atrofida bemor reanimatsiyada bo'ladi."),
    ],
    recovery: [
      l("After bypass, UK patients usually stay 6 to 8 days in hospital, do most everyday things after about 6 weeks and recover fully within about 12 weeks.", "После шунтирования пациенты в Великобритании обычно проводят в больнице 6–8 дней, к большинству обычных дел возвращаются примерно через 6 недель и полностью восстанавливаются примерно за 12 недель.", "Buyuk Britaniyada shuntlashdan keyin bemorlar odatda shifoxonada 6–8 kun yotadi, kundalik ishlarning ko'piga taxminan 6 haftada qaytadi va taxminan 12 haftada to'liq tiklanadi."),
      l("After a planned stent, many people return to work after about a week.", "После планового стентирования многие возвращаются к работе примерно через неделю.", "Rejali stentlashdan keyin ko'pchilik taxminan bir haftada ishga qaytadi."),
      l("Medicines, not smoking and regular check-ups at home matter as much as the procedure.", "Лекарства, отказ от курения и регулярные осмотры дома важны не меньше самой процедуры.", "Dorilar, chekmaslik va uyda muntazam ko'rikdan o'tish muolajaning o'zi kabi muhim."),
    ],
    risks: [
      l("Bypass: irregular heartbeat, wound infection and temporary memory problems are the common ones; stroke and heart attack are rarer and serious.", "Шунтирование: чаще встречаются нарушение ритма, инфекция раны и временные проблемы с памятью; реже — инсульт и инфаркт, это серьёзные осложнения.", "Shuntlash: ko'proq yurak ritmi buzilishi, yara infeksiyasi va vaqtinchalik xotira muammolari uchraydi; insult va infarkt kamroq, ammo jiddiy asoratlardir."),
      l("Stent: the artery can narrow again and need more treatment.", "Стент: артерия может сузиться снова и потребовать повторного лечения.", "Stent: arteriya yana torayib, qayta davolash kerak bo'lishi mumkin."),
    ],
    flying: l(
      "UK guidance is to wait at least 10 days after bypass surgery, and until you manage normal daily activity. Your surgeon decides, and we plan the ticket around that decision.",
      "По британским рекомендациям после шунтирования нужно подождать не менее 10 дней и дождаться, когда вы справляетесь с обычными делами. Решает хирург, и билет мы планируем по его решению.",
      "Britaniya tavsiyasiga ko'ra shuntlashdan keyin kamida 10 kun va kundalik ishlarni bajara oladigan bo'lguningizcha kutish kerak. Qarorni jarroh qabul qiladi, chiptani biz shunga qarab rejalashtiramiz.",
    ),
    send: l("Angiogram (report and video if you have it), ECG, heart ultrasound, recent blood tests and the list of medicines you take.", "Коронарографию (заключение и видео, если есть), ЭКГ, УЗИ сердца, свежие анализы крови и список лекарств, которые вы принимаете.", "Koronarografiya (xulosa va bo'lsa video), EKG, yurak UZIsi, yangi qon tahlillari va ichayotgan dorilaringiz ro'yxati."),
    faqs: [
      {
        q: l("Is a stent better than a bypass?", "Что лучше: стент или шунтирование?", "Stent yaxshimi yoki shuntlashmi?"),
        a: l("Neither is better for everyone. A stent means a shorter recovery, with a higher chance of needing treatment again. A bypass is a bigger operation that often suits several blocked arteries better. The angiogram decides.", "Нет варианта, который лучше для всех. Стент — это быстрое восстановление, но выше вероятность повторного лечения. Шунтирование — более серьёзная операция, но при поражении нескольких артерий она часто подходит лучше. Решают по коронарографии.", "Hamma uchun yaxshirog'i yo'q. Stentdan keyin tiklanish tezroq, lekin qayta davolanish ehtimoli yuqoriroq. Shuntlash kattaroq operatsiya, ammo bir nechta arteriya toraygan bo'lsa, ko'pincha u mosroq. Qaror koronarografiyaga qarab qabul qilinadi."),
      },
      {
        q: l("Can I get an opinion before I travel?", "Можно ли получить мнение врача до поездки?", "Safardan oldin shifokor fikrini olsam bo'ladimi?"),
        a: l("Yes. Send the angiogram and reports, and a coordinator returns with the hospital's opinion and a written estimate.", "Да. Пришлите коронарографию и документы, и координатор вернётся с мнением клиники и письменной сметой.", "Ha. Koronarografiya va hujjatlarni yuboring, koordinator shifoxona fikri va yozma narx hisobi bilan qaytadi."),
      },
    ],
    sources: [
      { title: "NHS: Coronary artery bypass graft", url: "https://www.nhs.uk/conditions/coronary-artery-bypass-graft-cabg/" },
      { title: "NHS: Coronary angioplasty, alternatives", url: "https://www.nhs.uk/tests-and-treatments/coronary-angioplasty/alternatives/" },
      CAA,
    ],
  },
  {
    code: "heart-valve-disease",
    lead: l(
      "A heart valve that is too narrow or leaks makes the heart work harder. When it becomes severe, the valve is repaired, replaced in an open operation, or replaced through a blood vessel without opening the chest (TAVI).",
      "Если клапан сердца сужен или пропускает кровь обратно, сердцу приходится работать с нагрузкой. При тяжёлом поражении клапан восстанавливают, заменяют на открытой операции или заменяют через сосуд, не вскрывая грудную клетку (TAVI).",
      "Yurak klapani toraygan yoki qonni orqaga o'tkazayotgan bo'lsa, yurak zo'riqib ishlaydi. Og'ir holatda klapan tiklanadi, ochiq operatsiyada almashtiriladi yoki ko'krakni ochmasdan qon tomiri orqali almashtiriladi (TAVI).",
    ),
    who: [
      l("People with a severely narrow or leaking valve, usually with breathlessness, chest pain, fainting or swelling.", "Людям с выраженным сужением или недостаточностью клапана, обычно с одышкой, болью в груди, обмороками или отёками.", "Klapani kuchli toraygan yoki yetishmovchiligi og'ir, odatda nafas qisishi, ko'krak og'rig'i, hushdan ketish yoki shish bor odamlar."),
      l("Some people without symptoms, when the ultrasound shows the heart is being harmed.", "Некоторым людям без симптомов, если УЗИ показывает, что сердце страдает.", "UZI yurak zararlanayotganini ko'rsatsa, belgilari yo'q ayrim odamlar."),
      l("TAVI is mostly for the aortic valve, often in older patients or when open surgery is too risky.", "TAVI применяют в основном для аортального клапана, часто у пожилых или при высоком риске открытой операции.", "TAVI asosan aortal klapan uchun, ko'pincha keksalarda yoki ochiq operatsiya xavfli bo'lganda qo'llanadi."),
    ],
    steps: [
      l("Heart ultrasound, blood tests, dental check and often an angiogram before surgery.", "До операции: УЗИ сердца, анализы крови, осмотр стоматолога и часто коронарография.", "Operatsiyadan oldin: yurak UZIsi, qon tahlili, stomatolog ko'rigi va ko'pincha koronarografiya."),
      l("Choice of valve: a mechanical valve lasts longer but needs blood thinners for life; a tissue valve usually needs them only for a short time but wears out.", "Выбор клапана: механический служит дольше, но требует пожизненного приёма препаратов, разжижающих кровь; биологический обычно требует их недолго, но со временем изнашивается.", "Klapan tanlash: mexanik klapan uzoqroq xizmat qiladi, lekin umrbod qon suyultiruvchi dori talab qiladi; biologik klapan odatda uni qisqa vaqt talab qiladi, ammo vaqt o'tib yeyiladi."),
      l("Open surgery under general anaesthetic, or TAVI through a vessel, usually in the groin.", "Открытая операция под общим наркозом или TAVI через сосуд, обычно в паху.", "Umumiy narkoz ostida ochiq operatsiya yoki qon tomiri orqali, odatda chovdan, TAVI."),
    ],
    recovery: [
      l("Open surgery: usually 2 to 3 months to recover fully.", "Открытая операция: полное восстановление обычно занимает 2–3 месяца.", "Ochiq operatsiya: to'liq tiklanish odatda 2–3 oy."),
      l("TAVI: a shorter stay and a quicker return to normal life.", "TAVI: меньше дней в клинике и быстрее возвращение к обычной жизни.", "TAVI: shifoxonada kamroq yotiladi va odatiy hayotga tezroq qaytiladi."),
      l("With a mechanical valve you need regular INR blood tests at home for life, so check that they are available near you.", "С механическим клапаном дома всю жизнь нужен регулярный анализ крови на МНО, поэтому узнайте, делают ли его рядом с вами.", "Mexanik klapan bilan uyda umrbod muntazam XNN (INR) qon tahlili kerak, shuning uchun u yaqiningizda bor-yo'qligini bilib oling."),
    ],
    risks: [
      l("Bleeding, infection, stroke, irregular heartbeat and kidney problems.", "Кровотечение, инфекция, инсульт, нарушение ритма и проблемы с почками.", "Qon ketishi, infeksiya, insult, yurak ritmi buzilishi va buyrak muammolari."),
      l("After TAVI, some people need a pacemaker.", "После TAVI некоторым нужен кардиостимулятор.", "TAVIdan keyin ayrimlarga kardiostimulyator kerak bo'ladi."),
    ],
    flying: l(
      "After open heart surgery, UK guidance is to wait at least 10 days and until you manage normal daily activity. The surgeon checks you before you fly.",
      "После открытой операции на сердце британские рекомендации советуют подождать не менее 10 дней и дождаться, когда вы справляетесь с обычными делами. Перед вылетом вас осматривает хирург.",
      "Ochiq yurak operatsiyasidan keyin Britaniya tavsiyasi kamida 10 kun va kundalik ishlarni bajara oladigan bo'lguningizcha kutishdir. Uchishdan oldin jarroh sizni ko'rikdan o'tkazadi.",
    ),
    send: l("Heart ultrasound (within the last 3 to 6 months if possible), ECG, angiogram if done, blood tests and your medicines.", "УЗИ сердца (желательно за последние 3–6 месяцев), ЭКГ, коронарографию, если делали, анализы крови и список лекарств.", "Yurak UZIsi (iloji bo'lsa oxirgi 3–6 oydagi), EKG, qilingan bo'lsa koronarografiya, qon tahlillari va dorilaringiz ro'yxati."),
    faqs: [
      {
        q: l("Which valve should I choose?", "Какой клапан выбрать?", "Qaysi klapanni tanlash kerak?"),
        a: l("It depends on your age, other illnesses, plans for pregnancy and whether you can take blood thinners safely for life. The surgeon explains both before you decide.", "Это зависит от возраста, других болезней, планов беременности и от того, сможете ли вы безопасно всю жизнь принимать препараты, разжижающие кровь. Хирург объяснит оба варианта до вашего решения.", "Bu yoshingiz, boshqa kasalliklar, homiladorlik rejasi va qon suyultiruvchi dorini umrbod xavfsiz icha olishingizga bog'liq. Qaror qilishingizdan oldin jarroh ikkalasini ham tushuntiradi."),
      },
      {
        q: l("Can the valve be repaired instead?", "Можно ли восстановить клапан, а не менять?", "Klapanni almashtirmasdan tiklash mumkinmi?"),
        a: l("Sometimes, most often the mitral valve. The heart ultrasound shows whether a repair is likely to work.", "Иногда да, чаще всего митральный. По УЗИ сердца видно, есть ли у восстановления хорошие шансы.", "Ba'zan ha, ko'pincha mitral klapanni. Tiklash natija berish-bermasligi yurak UZIsida ko'rinadi."),
      },
    ],
    sources: [
      { title: "British Heart Foundation: Heart valve replacement surgery", url: "https://www.bhf.org.uk/informationsupport/heart-matters-magazine/medical/replacement-heart-valves" },
      { title: "NHS 111 Wales: Aortic valve replacement", url: "https://111.wales.nhs.uk/encyclopaedia/a/article/aorticvalvereplacement" },
      { title: "Leeds Teaching Hospitals NHS Trust: TAVI", url: "https://www.leedsth.nhs.uk/patients/resources/transcatheter-aortic-valve-implantation-tavi/" },
      CAA,
    ],
  },
  {
    code: "knee-osteoarthritis",
    lead: l(
      "Knee replacement removes the worn surfaces of the joint and puts metal and plastic parts in their place. It is considered when pain and stiffness limit daily life and exercise, weight loss, medicines and injections no longer help.",
      "При эндопротезировании изношенные поверхности коленного сустава удаляют и заменяют деталями из металла и пластика. Операцию рассматривают, когда боль и скованность мешают жить, а упражнения, снижение веса, лекарства и уколы больше не помогают.",
      "Tizza bo'g'imini almashtirishda yeyilgan yuzalar olib tashlanib, o'rniga metall va plastik qismlar qo'yiladi. Og'riq va qotib qolish kundalik hayotga xalaqit bersa, mashq, vazn kamaytirish, dori va ukollar yordam bermay qolsa, operatsiya ko'rib chiqiladi.",
    ),
    who: [
      l("Total replacement: arthritis across the whole knee.", "Полная замена: артроз всего коленного сустава.", "To'liq almashtirish: butun tizza bo'g'imi artrozi."),
      l("Partial replacement: only one side of the knee is worn and the ligaments are sound.", "Частичная замена: изношена только одна часть сустава, а связки целы.", "Qisman almashtirish: bo'g'imning faqat bir qismi yeyilgan va paylar butun."),
      l("Robotic help guides the surgeon in placing the parts. Ask what it would change for you, because it costs more.", "Робот помогает хирургу точнее установить детали. Спросите, что это даст именно вам: такая операция дороже.", "Robot jarrohga qismlarni aniqroq joylashtirishda yordam beradi. Bu sizga nima berishini so'rang, chunki u qimmatroq."),
    ],
    steps: [
      l("X-rays, blood tests, ECG and an anaesthetic check. Infections, including teeth, are treated first.", "Рентген, анализы крови, ЭКГ и осмотр анестезиолога. Сначала лечат инфекции, в том числе зубов.", "Rentgen, qon tahlili, EKG va anesteziolog ko'rigi. Avval infeksiyalar, jumladan tish infeksiyasi davolanadi."),
      l("The operation usually takes 1 to 2 hours, with a spinal or general anaesthetic.", "Операция обычно длится 1–2 часа под спинальной или общей анестезией.", "Operatsiya odatda 1–2 soat davom etadi, spinal yoki umumiy narkoz bilan."),
      l("You stand and take first steps with help, usually within a day, and physiotherapy starts at once.", "Вставать и делать первые шаги с помощью обычно начинают в течение суток, сразу же начинается физиотерапия.", "Odatda bir kun ichida yordam bilan turib, birinchi qadamlar qo'yiladi, fizioterapiya darhol boshlanadi."),
    ],
    recovery: [
      l("Walking gets easier week by week; the knee is at its best after about a year.", "Ходить становится легче с каждой неделей; лучший результат наступает примерно через год.", "Yurish haftadan haftaga yengillashadi; eng yaxshi natija taxminan bir yilda bo'ladi."),
      l("Daily exercises at home decide much of the result. Ask the hospital for a written programme.", "Результат во многом зависит от ежедневных упражнений дома. Попросите у клиники письменную программу.", "Natija ko'p jihatdan uydagi kundalik mashqlarga bog'liq. Shifoxonadan yozma dastur so'rang."),
      l("Most modern knee replacements last at least 15 years.", "Большинство современных протезов служит не менее 15 лет.", "Zamonaviy protezlarning ko'pi kamida 15 yil xizmat qiladi."),
    ],
    risks: [
      l("Blood clots in the leg or lung, infection of the joint, stiffness and lasting pain in some people.", "Тромбы в ноге или лёгких, инфекция сустава, тугоподвижность и у части людей сохраняющаяся боль.", "Oyoq yoki o'pkada tromb, bo'g'im infeksiyasi, harakat cheklanishi va ayrim odamlarda og'riq saqlanib qolishi."),
      l("The parts can loosen or wear out, and then a second, larger operation is needed.", "Детали могут расшататься или износиться, и тогда нужна повторная, более сложная операция.", "Qismlar bo'shashishi yoki yeyilishi mumkin, unda qayta, murakkabroq operatsiya kerak bo'ladi."),
    ],
    flying: l(
      "Long flights raise the risk of blood clots after this operation, and advice differs. Many UK hospitals suggest waiting 6 to 8 weeks for short flights and up to 12 weeks for long ones. The stay shown on this page is shorter than that, so an earlier flight needs your surgeon's written decision and a plan to prevent clots. Keep the return ticket flexible.",
      "Длительный перелёт повышает риск тромбов после этой операции, и рекомендации расходятся. Многие британские клиники советуют подождать 6–8 недель перед коротким перелётом и до 12 недель перед длительным. Срок, указанный на этой странице, короче, поэтому для более раннего вылета нужны письменное решение хирурга и план профилактики тромбов. Берите обратный билет с возможностью обмена.",
      "Uzoq parvoz bu operatsiyadan keyin tromb xavfini oshiradi va tavsiyalar turlicha. Ko'p Britaniya shifoxonalari qisqa parvoz uchun 6–8 hafta, uzoq parvoz uchun 12 haftagacha kutishni maslahat beradi. Bu sahifadagi muddat bundan qisqaroq, shuning uchun ertaroq uchish uchun jarrohning yozma qarori va trombning oldini olish rejasi kerak. Qaytish chiptasini almashtirsa bo'ladigan qilib oling.",
    ),
    send: l("Standing X-rays of both knees, an MRI if you have one, your weight and height, other illnesses, and medicines, especially blood thinners.", "Рентген обоих коленей стоя, МРТ, если есть, рост и вес, другие болезни и список лекарств, особенно разжижающих кровь.", "Ikkala tizzaning tik turgan holatdagi rentgeni, bo'lsa MRT, bo'y va vazningiz, boshqa kasalliklar va dorilar ro'yxati, ayniqsa qon suyultiruvchilar."),
    faqs: [
      {
        q: l("Can both knees be done in one trip?", "Можно ли заменить оба колена за одну поездку?", "Bir safarda ikkala tizzani almashtirsa bo'ladimi?"),
        a: l("Sometimes: together, or some days apart. It is harder on the heart and lungs, so the surgeon and anaesthetist decide after the tests. The stay and price are then different from those on this page.", "Иногда да: сразу или с перерывом в несколько дней. Нагрузка на сердце и лёгкие выше, поэтому решают хирург и анестезиолог после обследования. Срок и цена тогда отличаются от указанных на этой странице.", "Ba'zan ha: birdaniga yoki bir necha kun oralab. Yurak va o'pkaga yuk ko'proq, shuning uchun tekshiruvdan keyin jarroh va anesteziolog hal qiladi. Unda muddat va narx bu sahifadagidan farq qiladi."),
      },
      {
        q: l("Which implant will I get?", "Какой имплант мне поставят?", "Menga qaysi implant qo'yiladi?"),
        a: l("Ask for the maker and model in the written estimate, and keep the implant card you receive after surgery. Any surgeon who treats you later will need it.", "Попросите указать производителя и модель в письменной смете и сохраните паспорт импланта, который выдадут после операции. Он понадобится любому хирургу, который будет лечить вас позже.", "Yozma narx hisobida ishlab chiqaruvchi va model ko'rsatilishini so'rang va operatsiyadan keyin beriladigan implant pasportini saqlang. Keyinchalik sizni davolaydigan har qanday jarrohga u kerak bo'ladi."),
      },
    ],
    sources: [
      { title: "Newcastle Hospitals NHS: Knee replacement surgery", url: "https://www.newcastle-hospitals.nhs.uk/resources/knee-replacement-surgery/" },
      { title: "Royal National Orthopaedic Hospital: Hip and knee joint replacement guide", url: "https://www.rnoh.nhs.uk/patients-and-visitors/patient-information-guides/patients-guide-hip-and-knee-joint-replacement-surgery" },
      { title: "University Hospitals Dorset NHS: Your knee replacement surgery", url: "https://www.uhd.nhs.uk/uploads/about/docs/our_publications/patient_information_leaflets/orthopaedics/Your_knee_replacement_surgery_453-21.pdf" },
    ],
  },
  {
    code: "hip-osteoarthritis",
    lead: l(
      "Hip replacement swaps the worn ball and socket of the hip for an artificial joint. It is considered when hip or groin pain disturbs walking and sleep and other treatment no longer helps. A revision operation replaces an older artificial hip that has worn, loosened or become infected.",
      "При эндопротезировании изношенные головку и впадину тазобедренного сустава заменяют искусственным суставом. Операцию рассматривают, когда боль в бедре или паху мешает ходить и спать, а другое лечение не помогает. При ревизии меняют старый протез, который износился, расшатался или инфицирован.",
      "Chanoq-son bo'g'imini almashtirishda yeyilgan bo'g'im boshchasi va chuqurchasi sun'iy bo'g'imga almashtiriladi. Son yoki chov og'rig'i yurish va uyquga xalaqit bersa, boshqa davo yordam bermasa, operatsiya ko'rib chiqiladi. Revizion operatsiyada yeyilgan, bo'shashgan yoki infeksiya tushgan eski protez almashtiriladi.",
    ),
    who: [
      l("People with advanced hip arthritis, or loss of blood supply to the ball of the hip (avascular necrosis).", "Людям с выраженным артрозом или с нарушением кровоснабжения головки бедра (асептический некроз).", "Artrozi og'irlashgan yoki son suyagi boshchasining qon ta'minoti buzilgan (aseptik nekroz) odamlar."),
      l("People with a painful or loose older artificial hip, who may need a revision.", "Людям с болью или расшатыванием старого протеза: им может понадобиться ревизия.", "Eski protezi og'riyotgan yoki bo'shashgan odamlar: ularga revizion operatsiya kerak bo'lishi mumkin."),
    ],
    steps: [
      l("X-rays, blood tests, ECG and an anaesthetic check; infections are treated first.", "Рентген, анализы крови, ЭКГ и осмотр анестезиолога; инфекции лечат заранее.", "Rentgen, qon tahlili, EKG va anesteziolog ko'rigi; infeksiyalar oldindan davolanadi."),
      l("The operation is done with a spinal or general anaesthetic. The parts are fixed with bone cement or shaped so that bone grows onto them.", "Операцию делают под спинальной или общей анестезией. Детали закрепляют костным цементом или используют такие, с которыми срастается кость.", "Operatsiya spinal yoki umumiy narkoz bilan qilinadi. Qismlar suyak sementi bilan mahkamlanadi yoki suyak ularga o'sib birikadi."),
      l("You walk with support within a day or so and learn safe ways to sit, sleep and climb stairs.", "Примерно через сутки вы ходите с опорой и учитесь безопасно сидеть, спать и подниматься по лестнице.", "Taxminan bir kundan keyin tayanch bilan yurasiz va xavfsiz o'tirish, uxlash va zinadan chiqishni o'rganasiz."),
    ],
    recovery: [
      l("The new hip starts to feel normal after about 12 weeks and can keep improving for up to 18 months.", "Новый сустав начинает ощущаться как свой примерно через 12 недель, улучшение может продолжаться до 18 месяцев.", "Yangi bo'g'im taxminan 12 haftada o'zingiznikidek seziladi, yaxshilanish 18 oygacha davom etishi mumkin."),
      l("For the first 6 to 12 weeks many surgeons ask you not to bend the hip past 90 degrees, cross your legs or twist.", "Первые 6–12 недель многие хирурги просят не сгибать бедро больше чем на 90 градусов, не скрещивать ноги и не скручиваться.", "Dastlabki 6–12 hafta ko'p jarrohlar sonni 90 darajadan ortiq bukmaslik, oyoqlarni chalishtirmaslik va buralmaslikni so'raydi."),
    ],
    risks: [
      l("Dislocation (about 1 in 100, mostly in the first weeks), blood clots, infection, and a small difference in leg length.", "Вывих (примерно у 1 из 100, чаще в первые недели), тромбы, инфекция и небольшая разница в длине ног.", "Bo'g'im chiqishi (taxminan 100 kishidan 1 tasida, ko'proq dastlabki haftalarda), tromb, infeksiya va oyoq uzunligida kichik farq."),
      l("Revision is a longer operation with higher risks and a longer stay than the first replacement.", "Ревизия — более длительная операция, риск выше, а срок в клинике больше, чем при первой замене.", "Revizion operatsiya birinchisidan uzoqroq, xavfi yuqoriroq va shifoxonada ko'proq yotiladi."),
    ],
    flying: l(
      "As with knee replacement, long flights raise the risk of clots and advice differs: many UK hospitals suggest 6 to 8 weeks for short flights and up to 12 weeks for long ones. The stay shown on this page is shorter than that, so an earlier flight needs your surgeon's written decision and a plan to prevent clots. Keep the ticket flexible.",
      "Как и после замены колена, длительный перелёт повышает риск тромбов, и рекомендации расходятся: многие британские клиники советуют 6–8 недель перед коротким и до 12 недель перед длительным перелётом. Срок, указанный на этой странице, короче, поэтому для более раннего вылета нужны письменное решение хирурга и план профилактики тромбов. Берите билет с возможностью обмена.",
      "Tizza almashtirilgandagi kabi uzoq parvoz tromb xavfini oshiradi va tavsiyalar turlicha: ko'p Britaniya shifoxonalari qisqa parvozga 6–8 hafta, uzog'iga 12 haftagacha kutishni maslahat beradi. Bu sahifadagi muddat bundan qisqaroq, shuning uchun ertaroq uchish uchun jarrohning yozma qarori va trombning oldini olish rejasi kerak. Almashtirsa bo'ladigan chipta oling.",
    ),
    send: l("X-ray of the pelvis and hip, MRI or CT if you have one, records of any earlier hip surgery, blood tests and your medicines.", "Рентген таза и бедра, МРТ или КТ, если есть, выписки о прежних операциях на суставе, анализы крови и список лекарств.", "Tos va son rentgeni, bo'lsa MRT yoki KT, oldingi bo'g'im operatsiyalari hujjatlari, qon tahlillari va dorilaringiz ro'yxati."),
    faqs: [
      {
        q: l("Will I be able to pray on the floor and squat?", "Смогу ли я молиться на полу и сидеть на корточках?", "Yerda namoz o'qish va cho'nqayib o'tirish mumkin bo'ladimi?"),
        a: l("Tell the surgeon before the operation if this matters to you, because it can affect the choice of joint and technique. Deep bending is usually not allowed in the first weeks, and some people are advised to use a chair for longer.", "Если это важно для вас, скажите хирургу до операции: от этого может зависеть выбор протеза и техники. В первые недели глубоко сгибать ногу обычно нельзя, а некоторым и дальше советуют пользоваться стулом.", "Bu siz uchun muhim bo'lsa, operatsiyadan oldin jarrohga ayting: protez va usul tanlovi shunga bog'liq bo'lishi mumkin. Dastlabki haftalarda oyoqni qattiq bukish odatda mumkin emas, ayrimlarga keyin ham stuldan foydalanish tavsiya etiladi."),
      },
      {
        q: l("Who takes out the stitches and checks the wound at home?", "Кто снимет швы и проверит рану дома?", "Uyda choklarni kim oladi va yarani kim tekshiradi?"),
        a: l("Usually the hospital does it before you fly. Take the discharge summary and exercise plan to a doctor at home, and send us photographs of the wound if anything worries you.", "Обычно это делает клиника до вашего вылета. Дома покажите врачу выписку и план упражнений, а если что-то беспокоит, пришлите нам фото раны.", "Odatda buni uchishingizdan oldin shifoxona qiladi. Uyda shifokorga chiqish hujjati va mashqlar rejasini ko'rsating, biror narsa xavotirga solsa, bizga yara suratini yuboring."),
      },
    ],
    sources: [
      { title: "Royal National Orthopaedic Hospital: Hip precautions after replacement", url: "https://www.rnoh.nhs.uk/patients-and-visitors/patient-information-guides/patients-guide-hip-precautions-following-primary-or-revision-total-hip-replacement" },
      { title: "Leeds Teaching Hospitals NHS Trust: Total hip replacement, your rehabilitation", url: "https://www.leedsth.nhs.uk/patients/resources/total-hip-replacement-a-guide-to-your-rehabilitation/" },
      { title: "Royal National Orthopaedic Hospital: Hip and knee joint replacement guide", url: "https://www.rnoh.nhs.uk/patients-and-visitors/patient-information-guides/patients-guide-hip-and-knee-joint-replacement-surgery" },
    ],
  },
  {
    code: "breast-cancer",
    lead: l(
      "Breast cancer treatment is built from surgery, radiotherapy and medicines. Which ones, and in what order, depends on the stage and on what the biopsy shows about the cancer cells. A tumour board, where several specialists decide together, should review the plan before it starts.",
      "Лечение рака молочной железы складывается из операции, лучевой терапии и лекарств. Что именно нужно и в каком порядке, зависит от стадии и от того, что биопсия показала о клетках опухоли. До начала лечения план должен рассмотреть онкологический консилиум, где решение принимают несколько специалистов.",
      "Ko'krak bezi saratonini davolash operatsiya, nur terapiyasi va dorilardan iborat. Qaysi biri va qanday tartibda kerakligi bosqichga va biopsiya o'sma hujayralari haqida ko'rsatgan natijaga bog'liq. Davolash boshlanishidan oldin rejani bir nechta mutaxassis birga qaror qiladigan onkologik konsilium ko'rib chiqishi kerak.",
    ),
    who: [
      l("Breast-conserving surgery (removing the lump) is possible for many people with early cancer and is normally followed by radiotherapy.", "Органосохраняющая операция (удаление опухоли) возможна у многих при ранней стадии, после неё обычно проводят лучевую терапию.", "Ko'krakni saqlovchi operatsiya (o'smani olib tashlash) erta bosqichda ko'pchilikka mumkin, undan keyin odatda nur terapiyasi o'tkaziladi."),
      l("Mastectomy is advised when the tumour is large for the breast or in several places, or when the patient prefers it.", "Мастэктомию советуют, если опухоль велика относительно груди или находится в нескольких местах, либо по желанию пациентки.", "Mastektomiya o'sma ko'krakka nisbatan katta yoki bir necha joyda bo'lganda yoki bemor xohlaganda tavsiya etiladi."),
      l("Medicines may come before surgery, to shrink the tumour, or after it, to lower the chance of return.", "Лекарства могут назначить до операции, чтобы уменьшить опухоль, или после, чтобы снизить риск возврата.", "Dorilar o'smani kichraytirish uchun operatsiyadan oldin yoki qaytalanish xavfini kamaytirish uchun undan keyin berilishi mumkin."),
    ],
    steps: [
      l("The biopsy is checked again, including hormone receptors and HER2, and scans confirm the stage.", "Биопсию пересматривают, включая гормональные рецепторы и HER2, а снимки уточняют стадию.", "Biopsiya, jumladan gormon retseptorlari va HER2, qayta tekshiriladi, tasvirlar bosqichni aniqlaydi."),
      l("Surgery also checks the lymph nodes under the arm. Ask about breast reconstruction before the operation, not after.", "Во время операции проверяют и лимфоузлы под мышкой. О восстановлении груди спрашивайте до операции, а не после.", "Operatsiya paytida qo'ltiq osti limfa tugunlari ham tekshiriladi. Ko'krakni tiklash haqida operatsiyadan keyin emas, oldin so'rang."),
      l("Chemotherapy is given in cycles over months, and radiotherapy over several weeks. Part of this can often be done at home, following the same plan.", "Химиотерапию проводят курсами в течение месяцев, лучевую терапию — несколько недель. Часть лечения нередко можно пройти дома по тому же плану.", "Kimyoterapiya oylar davomida kurslar bilan, nur terapiyasi bir necha hafta o'tkaziladi. Davolashning bir qismini ko'pincha shu reja bo'yicha uyda olish mumkin."),
    ],
    recovery: [
      l("Arm and shoulder exercises start soon after surgery and prevent stiffness.", "Упражнения для руки и плеча начинают вскоре после операции, они предупреждают тугоподвижность.", "Qo'l va yelka mashqlari operatsiyadan so'ng tez orada boshlanadi va qotib qolishning oldini oladi."),
      l("Tiredness can last for months during and after chemotherapy or radiotherapy.", "Усталость может сохраняться месяцами во время и после химиотерапии или облучения.", "Charchoq kimyoterapiya yoki nur terapiyasi paytida va undan keyin oylab davom etishi mumkin."),
      l("Hormone-sensitive cancers usually need tablets for years, so arrange the supply and follow-up at home.", "При гормоночувствительном раке таблетки обычно принимают годами, поэтому заранее продумайте, где вы будете получать их и наблюдаться дома.", "Gormonga sezgir saratonda tabletkalar odatda yillab ichiladi, shuning uchun uyda dori olish va kuzatuvni oldindan hal qiling."),
    ],
    risks: [
      l("Surgery: infection, fluid under the wound, numbness and arm swelling (lymphoedema).", "Операция: инфекция, скопление жидкости под раной, онемение и отёк руки (лимфедема).", "Operatsiya: infeksiya, yara ostida suyuqlik yig'ilishi, uvishish va qo'l shishi (limfedema)."),
      l("Chemotherapy: infection, nausea, hair loss and an effect on fertility. If you may want children, ask about it before the first dose.", "Химиотерапия: инфекции, тошнота, выпадение волос и влияние на фертильность. Если вы планируете детей, обсудите это до первого введения.", "Kimyoterapiya: infeksiya, ko'ngil aynishi, soch to'kilishi va farzand ko'rish qobiliyatiga ta'sir. Farzand rejangiz bo'lsa, buni birinchi dozadan oldin muhokama qiling."),
    ],
    flying: l(
      "After surgery, wait until the drains are out and the surgeon has checked the wound. During chemotherapy, the risk of infection and clots changes from week to week, so agree each flight with the oncologist.",
      "После операции дождитесь удаления дренажей и осмотра раны хирургом. Во время химиотерапии риск инфекции и тромбов меняется от недели к неделе, поэтому каждый перелёт согласуйте с онкологом.",
      "Operatsiyadan keyin drenajlar olinishi va jarroh yarani ko'rishini kuting. Kimyoterapiya paytida infeksiya va tromb xavfi haftadan haftaga o'zgaradi, shuning uchun har bir parvozni onkolog bilan kelishing.",
    ),
    send: l("Biopsy report with ER, PR and HER2, mammogram or MRI, CT or PET-CT if done, records of treatment so far. Ask your hospital for the biopsy blocks: they may need to travel with you.", "Заключение биопсии с ER, PR и HER2, маммографию или МРТ, КТ или ПЭТ-КТ, если делали, выписки о лечении. Попросите в больнице блоки биопсии: возможно, их нужно будет взять с собой.", "ER, PR va HER2 ko'rsatilgan biopsiya xulosasi, mammografiya yoki MRT, qilingan bo'lsa KT yoki PET-KT, oldingi davolash hujjatlari. Shifoxonangizdan biopsiya bloklarini so'rang: ularni o'zingiz bilan olib kelish kerak bo'lishi mumkin."),
    faqs: [
      {
        q: l("Is it safe to keep the breast?", "Безопасно ли сохранить грудь?", "Ko'krakni saqlab qolish xavfsizmi?"),
        a: l("For early cancer, large studies show that removing the lump and having radiotherapy gives the same survival as removing the breast. Your surgeon tells you whether your tumour allows it.", "Крупные исследования показали: на ранней стадии удаление опухоли с последующим облучением даёт такую же выживаемость, как удаление груди. Подходит ли это при вашей опухоли, скажет хирург.", "Yirik tadqiqotlar ko'rsatishicha, erta bosqichda o'smani olib tashlab, nur terapiyasi o'tkazish ko'krakni butunlay olib tashlash bilan bir xil yashovchanlik beradi. Bu sizning o'smangizga mosligini jarroh aytadi."),
      },
      {
        q: l("Do you treat other cancers?", "Вы помогаете при других видах рака?", "Boshqa saraton turlarida ham yordam berasizmi?"),
        a: l("Yes. Send your reports whatever the cancer is, and we ask the hospital's specialists for that type.", "Да. Пришлите документы при любом виде рака, и мы обратимся к профильным специалистам клиники.", "Ha. Saratonning qaysi turi bo'lmasin, hujjatlarni yuboring, biz shifoxonaning shu soha mutaxassislariga murojaat qilamiz."),
      },
    ],
    sources: [
      { title: "US National Cancer Institute: Lumpectomy", url: "https://www.cancer.gov/types/breast/treatment/surgery/lumpectomy" },
      { title: "US National Cancer Institute: Breast cancer treatment (PDQ)", url: "https://www.cancer.gov/types/breast/hp/breast-treatment-pdq" },
      { title: "Cancer Research UK: Lumpectomy or mastectomy", url: "https://www.cancerresearchuk.org/about-cancer/breast-cancer/treatment/surgery/lumpectomy-or-mastectomy" },
      { title: "Cancer Research UK: Targeted and immunotherapy drugs for breast cancer", url: "https://www.cancerresearchuk.org/about-cancer/breast-cancer/treatment/targeted-immunotherapy-drugs" },
    ],
  },
  {
    code: "kidney-failure",
    lead: l(
      "When the kidneys stop working, a transplant usually gives a longer and freer life than staying on dialysis. Foreign patients in India should plan to come with their own living donor, normally a close relative, and Indian law requires an official committee to approve the transplant first.",
      "Когда почки перестают работать, пересадка обычно даёт более долгую и свободную жизнь, чем постоянный диализ. Иностранному пациенту следует планировать приезд в Индию со своим живым донором, как правило близким родственником, и по индийскому закону пересадку сначала должен одобрить официальный комитет.",
      "Buyraklar ishlamay qolganda transplantatsiya odatda doimiy dializga qaraganda uzoqroq va erkinroq hayot beradi. Xorijlik bemor Hindistonga o'zining tirik donori, odatda yaqin qarindoshi bilan kelishni rejalashtirishi kerak, hind qonuniga ko'ra transplantatsiyani avval rasmiy qo'mita tasdiqlashi shart.",
    ),
    who: [
      l("People with end-stage kidney disease who are on dialysis or close to it, and fit enough for surgery.", "Людям с терминальной стадией болезни почек, которые уже на диализе или близки к нему и могут перенести операцию.", "Buyrak kasalligining oxirgi bosqichida, dializda yoki unga yaqin bo'lgan va operatsiyani ko'tara oladigan odamlar."),
      l("Active infection, untreated cancer or severe heart disease must be dealt with first.", "Сначала нужно вылечить активную инфекцию, онкологическое заболевание или тяжёлую болезнь сердца.", "Avval faol infeksiya, davolanmagan saraton yoki og'ir yurak kasalligi davolanishi kerak."),
      l("The donor must be an adult who gives a kidney freely. Buying or selling an organ is a crime in India.", "Донором может быть только взрослый, который отдаёт почку добровольно. Покупка и продажа органов в Индии — преступление.", "Donor buyragini o'z ixtiyori bilan beradigan voyaga yetgan kishi bo'lishi shart. Hindistonda a'zo sotib olish va sotish jinoyat."),
    ],
    steps: [
      l("Patient and donor have blood group, tissue match and full health tests.", "Пациент и донор сдают анализы на группу крови и совместимость и проходят полное обследование.", "Bemor va donor qon guruhi va moslik tahlillarini topshiradi va to'liq tekshiruvdan o'tadi."),
      l("The hospital sends the papers to the Authorisation Committee. When patient or donor is a foreign citizen, its approval is always needed, and your embassy certifies the family relationship.", "Клиника передаёт документы в разрешительный комитет. Если пациент или донор — иностранный гражданин, его одобрение нужно всегда, а родство подтверждает ваше посольство.", "Shifoxona hujjatlarni ruxsat beruvchi qo'mitaga topshiradi. Bemor yoki donor xorijiy fuqaro bo'lsa, uning ruxsati doim kerak, qarindoshlikni esa elchixonangiz tasdiqlaydi."),
      l("Two operations on the same day: the donor's, usually by keyhole surgery, and the patient's.", "В один день проходят две операции: у донора, обычно лапароскопическая, и у пациента.", "Bir kunda ikki operatsiya bo'ladi: donorniki, odatda laparoskopik usulda, va bemorniki."),
    ],
    recovery: [
      l("The first weeks need frequent blood tests, which is why the stay in India is 2 to 3 months.", "В первые недели нужны частые анализы крови, поэтому в Индии остаются на 2–3 месяца.", "Dastlabki haftalarda tez-tez qon tahlili kerak, shuning uchun Hindistonda 2–3 oy qolinadi."),
      l("Medicines against rejection are taken every day for life. Check their price and supply at home before you decide.", "Лекарства от отторжения принимают каждый день всю жизнь. До решения узнайте их цену и наличие дома.", "Rad etishga qarshi dorilar umr bo'yi har kuni ichiladi. Qaror qilishdan oldin ularning uyingizdagi narxi va bor-yo'qligini bilib oling."),
      l("Donors usually recover in 6 to 12 weeks and need a yearly check afterwards.", "Донор обычно восстанавливается за 6–12 недель, а затем раз в год проходит осмотр.", "Donor odatda 6–12 haftada tiklanadi va keyin har yili ko'rikdan o'tadi."),
    ],
    risks: [
      l("Rejection of the kidney, infections because immunity is lowered, clots, bleeding and urine leak.", "Отторжение почки, инфекции из-за сниженного иммунитета, тромбы, кровотечение и подтекание мочи.", "Buyrakning rad etilishi, immunitet pasaygani uchun infeksiyalar, tromb, qon ketishi va siydik sizishi."),
      l("In the longer term: diabetes, high blood pressure and a higher risk of some cancers from the medicines.", "В дальнейшем: диабет, повышенное давление и более высокий риск некоторых видов рака из-за лекарств.", "Keyinchalik: dorilar tufayli diabet, yuqori qon bosimi va ayrim saraton turlari xavfi oshishi."),
      l("The donor's operation carries risks too, and the donor may refuse at any moment.", "Операция донора тоже связана с риском, и донор может отказаться в любой момент.", "Donor operatsiyasining ham xavfi bor va donor istalgan paytda rad eta oladi."),
    ],
    flying: l(
      "You fly home when the kidney works steadily and the medicine doses are settled, usually after 2 to 3 months. Carry the medicines in your hand luggage with a doctor's letter.",
      "Домой летят, когда почка стабильно работает и подобраны дозы лекарств, обычно через 2–3 месяца. Везите лекарства в ручной клади вместе с письмом врача.",
      "Buyrak barqaror ishlab, dori dozalari tanlangach uyga uchiladi, odatda 2–3 oydan keyin. Dorilarni shifokor xati bilan qo'l yukida olib yuring.",
    ),
    send: l("Kidney function and other blood tests, blood groups of patient and donor, ultrasound, dialysis records, heart tests, and how the donor is related to you.", "Анализы функции почек и другие анализы крови, группы крови пациента и донора, УЗИ, данные о диализе, обследование сердца и сведения о том, кем вам приходится донор.", "Buyrak faoliyati va boshqa qon tahlillari, bemor va donor qon guruhi, UZI, dializ hujjatlari, yurak tekshiruvi va donor sizga kim bo'lishi."),
    faqs: [
      {
        q: l("Can Shifain or the hospital find a donor?", "Могут ли Shifain или клиника найти донора?", "Shifain yoki shifoxona donor topib bera oladimi?"),
        a: l("No. We never look for donors, and an Indian citizen cannot donate to a foreigner unless they are a near relative. Anyone who offers you a paid donor is breaking the law.", "Нет. Мы никогда не ищем доноров, а гражданин Индии не может стать донором для иностранца, если он не близкий родственник. Тот, кто предлагает платного донора, нарушает закон.", "Yo'q. Biz hech qachon donor qidirmaymiz, Hindiston fuqarosi yaqin qarindosh bo'lmasa, xorijlikka donor bo'la olmaydi. Pullik donor taklif qilgan odam qonunni buzadi."),
      },
      {
        q: l("How long does a transplanted kidney last?", "Сколько служит пересаженная почка?", "Ko'chirilgan buyrak qancha xizmat qiladi?"),
        a: l("The UK transplant service gives an average of 20 to 25 years for a kidney from a living donor. It varies a lot, and taking the medicines exactly as told matters most.", "Британская служба трансплантации называет в среднем 20–25 лет для почки от живого донора. Срок сильно различается, и важнее всего принимать лекарства точно по назначению.", "Britaniya transplantatsiya xizmati tirik donor buyragi uchun o'rtacha 20–25 yilni ko'rsatadi. Muddat juda farq qiladi, eng muhimi dorilarni aynan aytilganidek ichish."),
      },
      {
        q: l("What if my relative's blood group does not match?", "Что делать, если группа крови родственника не подходит?", "Qarindoshimning qon guruhi mos kelmasa-chi?"),
        a: l("Some hospitals can transplant across blood groups after extra treatment, at a higher cost and risk. Ask before you travel.", "Некоторые клиники делают пересадку при несовместимой группе крови после дополнительной подготовки, это дороже и рискованнее. Уточните до поездки.", "Ayrim shifoxonalar qo'shimcha tayyorgarlikdan keyin qon guruhi mos kelmasa ham ko'chiradi, bu qimmatroq va xavfliroq. Safardan oldin so'rang."),
      },
    ],
    sources: [
      { title: "NHS Blood and Transplant: Kidney transplant questions", url: "https://www.nhsbt.nhs.uk/organ-transplantation/kidney/is-a-kidney-transplant-right-for-you/kidney-transplant-faqs/" },
      { title: "NHS Blood and Transplant: Living donor kidney transplant", url: "https://www.nhsbt.nhs.uk/organ-transplantation/kidney/receiving-a-kidney/living-donor-kidney-transplant/" },
      { title: "India Code: Transplantation of Human Organs (Amendment) Act, 2011", url: "https://www.indiacode.nic.in/bitstream/123456789/6852/1/transplantationof_human_organ_act_-amended-act-2011.pdf" },
    ],
  },
  {
    code: "liver-failure",
    lead: l(
      "A liver transplant replaces a liver that can no longer do its work. For foreign patients in India this usually means a living donor, a close relative who gives part of the liver. The donor's liver grows back, and an official committee must approve the transplant first.",
      "Пересадка печени нужна, когда печень больше не справляется со своей работой. Для иностранных пациентов в Индии это обычно пересадка от живого донора: близкий родственник отдаёт часть печени. Печень донора восстанавливается, а операцию сначала должен одобрить официальный комитет.",
      "Jigar o'z ishini bajara olmay qolganda uni ko'chirish kerak bo'ladi. Hindistondagi xorijlik bemorlar uchun bu odatda tirik donordan ko'chirishdir: yaqin qarindosh jigarining bir qismini beradi. Donor jigari qayta tiklanadi, operatsiyani esa avval rasmiy qo'mita tasdiqlashi shart.",
    ),
    who: [
      l("People with advanced cirrhosis, sudden liver failure, some liver cancers and some inherited diseases.", "Людям с тяжёлым циррозом, острой печёночной недостаточностью, некоторыми видами рака печени и наследственными болезнями.", "Og'ir sirroz, o'tkir jigar yetishmovchiligi, jigar saratonining ayrim turlari va ayrim irsiy kasalliklari bor odamlar."),
      l("If alcohol caused the disease, hospitals ask for a period without it and support to stay off it.", "Если причина в алкоголе, клиники требуют периода воздержания и поддержки, чтобы к нему не вернуться.", "Kasallikka spirtli ichimlik sabab bo'lsa, shifoxonalar ma'lum muddat ichmaslikni va qaytmaslik uchun yordam olishni talab qiladi."),
      l("The donor is a healthy adult with a suitable blood group and enough liver for two.", "Донор — здоровый взрослый с подходящей группой крови и достаточным объёмом печени.", "Donor qon guruhi mos, jigar hajmi yetarli, sog'lom voyaga yetgan kishi bo'lishi kerak."),
    ],
    steps: [
      l("Patient and donor are examined for one to two weeks: scans, heart tests, infections and a talk about consent.", "Пациента и донора обследуют одну-две недели: снимки, сердце, инфекции и беседа о согласии.", "Bemor va donor bir-ikki hafta tekshiriladi: tasvirlar, yurak, infeksiyalar va rozilik bo'yicha suhbat."),
      l("The Authorisation Committee reviews the papers. Your embassy certifies the family relationship.", "Разрешительный комитет рассматривает документы. Родство подтверждает ваше посольство.", "Ruxsat beruvchi qo'mita hujjatlarni ko'rib chiqadi. Qarindoshlikni elchixonangiz tasdiqlaydi."),
      l("The transplant takes many hours, followed by intensive care and then the ward.", "Операция длится много часов, затем реанимация и обычная палата.", "Operatsiya ko'p soat davom etadi, keyin reanimatsiya va oddiy palata."),
    ],
    recovery: [
      l("Rejection is most likely in the first 3 to 6 months, so blood tests are frequent and the stay in India is long.", "Отторжение наиболее вероятно в первые 3–6 месяцев, поэтому анализы берут часто, а срок в Индии длинный.", "Rad etish ehtimoli dastlabki 3–6 oyda eng yuqori, shuning uchun tahlillar tez-tez olinadi va Hindistonda uzoq qolinadi."),
      l("Some medicines are taken for life. Find a doctor at home who will follow you before you leave.", "Часть лекарств принимают всю жизнь. Ещё до отъезда найдите дома врача, который будет вас вести.", "Dorilarning bir qismi umrbod ichiladi. Jo'nashdan oldin uyda sizni kuzatadigan shifokorni toping."),
      l("Donors usually leave hospital after about a week and return to work in 1 to 3 months.", "Донора обычно выписывают примерно через неделю, к работе он возвращается через 1–3 месяца.", "Donor odatda bir haftacha yotadi va 1–3 oyda ishga qaytadi."),
    ],
    risks: [
      l("Bleeding, clots in the liver's vessels, bile duct problems, infection and rejection. This is one of the largest operations there is, and some patients do not survive it.", "Кровотечение, тромбы в сосудах печени, проблемы с желчными протоками, инфекция и отторжение. Это одна из самых тяжёлых операций, и часть пациентов её не переживает.", "Qon ketishi, jigar tomirlarida tromb, o't yo'li muammolari, infeksiya va rad etish. Bu eng og'ir operatsiyalardan biri va ayrim bemorlar undan omon qolmaydi."),
      l("For the donor: bile leak, bleeding, infection and a small risk of death. UK hospitals quote about 1 in 200 for the larger part of the liver and 1 in 500 for the smaller part.", "Для донора: подтекание желчи, кровотечение, инфекция и небольшой риск смерти. Британские клиники называют примерно 1 на 200 при донорстве большей части печени и 1 на 500 при меньшей.", "Donor uchun: o't sizishi, qon ketishi, infeksiya va kichik o'lim xavfi. Britaniya shifoxonalari jigarning katta qismi berilganda taxminan 200 tadan 1, kichik qismida 500 tadan 1 deb ko'rsatadi."),
    ],
    flying: l(
      "Most patients stay about 2.5 to 3.5 months, until tests are steady and the team clears the flight. A very sick patient may need medical help on the way to India too, so tell us early.",
      "Большинство остаётся примерно на 2,5–3,5 месяца, пока анализы не станут стабильными и врачи не разрешат лететь. Тяжёлому пациенту может понадобиться медицинское сопровождение и по пути в Индию, поэтому сообщите нам заранее.",
      "Ko'pchilik tahlillar barqarorlashib, shifokorlar uchishga ruxsat berguncha taxminan 2,5–3,5 oy qoladi. Og'ir bemorga Hindistonga kelishda ham tibbiy hamrohlik kerak bo'lishi mumkin, shuning uchun bizga oldindan xabar bering.",
    ),
    send: l("Liver function, INR, creatinine and sodium, CT or MRI of the liver, endoscopy, hepatitis tests, blood groups of patient and donor, and the donor's age, weight and height.", "Печёночные пробы, МНО, креатинин и натрий, КТ или МРТ печени, эндоскопию, анализы на гепатиты, группы крови пациента и донора, возраст, вес и рост донора.", "Jigar tahlillari, XNN (INR), kreatinin va natriy, jigar KT yoki MRTsi, endoskopiya, gepatit tahlillari, bemor va donor qon guruhi, donorning yoshi, vazni va bo'yi."),
    faqs: [
      {
        q: l("Does the donor's liver really grow back?", "Печень донора действительно восстанавливается?", "Donor jigari haqiqatan tiklanadimi?"),
        a: l("Yes. It returns close to its earlier size within weeks to a few months.", "Да. За срок от нескольких недель до нескольких месяцев она возвращается почти к прежнему размеру.", "Ha. Bir necha haftadan bir necha oygacha deyarli avvalgi hajmiga qaytadi."),
      },
      {
        q: l("Who should come with the patient?", "Кто должен приехать с пациентом?", "Bemor bilan kim kelishi kerak?"),
        a: l("The donor and at least one other adult, because for some days both patient and donor need care.", "Донор и ещё хотя бы один взрослый, потому что несколько дней уход нужен и пациенту, и донору.", "Donor va yana kamida bitta katta yoshli odam, chunki bir necha kun bemorga ham, donorga ham qarov kerak."),
      },
    ],
    sources: [
      { title: "US NIDDK: Living with a liver transplant", url: "https://www.niddk.nih.gov/health-information/liver-disease/liver-transplant/living-with-transplant" },
      { title: "US NIDDK: Liver transplant surgery", url: "https://www.niddk.nih.gov/health-information/liver-disease/liver-transplant/liver-transplant-surgery" },
      { title: "Leeds Teaching Hospitals NHS Trust: Information for living liver donors", url: "https://www.leedsth.nhs.uk/patients/resources/information-for-potential-living-liver-donors/" },
      { title: "India Code: Transplantation of Human Organs (Amendment) Act, 2011", url: "https://www.indiacode.nic.in/bitstream/123456789/6852/1/transplantationof_human_organ_act_-amended-act-2011.pdf" },
    ],
  },
  {
    code: "bone-marrow-failure",
    lead: l(
      "In bone marrow failure, such as aplastic anaemia, the body stops making enough blood cells. A bone marrow (stem cell) transplant gives the patient healthy blood-forming cells from a matched donor, most often a brother or sister. Medicines that calm the immune system are the other main treatment.",
      "При недостаточности костного мозга, например апластической анемии, организм перестаёт вырабатывать достаточно клеток крови. Пересадка костного мозга (стволовых клеток) даёт пациенту здоровые кроветворные клетки от подходящего донора, чаще всего брата или сестры. Другой основной метод — лекарства, подавляющие иммунную систему.",
      "Suyak iligi yetishmovchiligida, masalan aplastik anemiyada, organizm yetarli qon hujayralarini ishlab chiqarmay qo'yadi. Ilik (o'zak hujayra) ko'chirishda bemorga mos donordan, ko'pincha aka-uka yoki opa-singildan, sog'lom qon hosil qiluvchi hujayralar beriladi. Boshqa asosiy usul immun tizimini bosuvchi dorilardir.",
    ),
    who: [
      l("People with severe aplastic anaemia or another marrow failure, especially younger patients with a matched brother or sister.", "Людям с тяжёлой апластической анемией или другой недостаточностью костного мозга, особенно молодым, у которых есть подходящий брат или сестра.", "Og'ir aplastik anemiya yoki boshqa ilik yetishmovchiligi bor, ayniqsa mos aka-uka yoki opa-singli bo'lgan yosh bemorlar."),
      l("Without a full match, a half-matched relative or an unrelated donor may be possible. The hospital tells you after the HLA test.", "Если полностью совместимого донора нет, возможен наполовину совместимый родственник или неродственный донор. Клиника скажет это после анализа HLA.", "To'liq mos donor bo'lmasa, yarim mos qarindosh yoki qarindosh bo'lmagan donor bo'lishi mumkin. Buni shifoxona HLA tahlilidan keyin aytadi."),
    ],
    steps: [
      l("HLA tests for the patient and family, a check of the marrow, heart, lungs and infections.", "Анализ HLA у пациента и родственников, исследование костного мозга, сердца, лёгких и инфекций.", "Bemor va oilaning HLA tahlili, ilik, yurak, o'pka va infeksiyalar tekshiruvi."),
      l("Conditioning: several days of strong medicines, sometimes with radiation, to make room for the new cells.", "Подготовка (кондиционирование): несколько дней сильных препаратов, иногда с облучением, чтобы новые клетки прижились.", "Tayyorgarlik (konditsionerlash): yangi hujayralar o'rnashishi uchun bir necha kun kuchli dorilar, ba'zan nur bilan."),
      l("The donor's cells are given through a drip, like a transfusion. New blood cells usually appear after 2 to 4 weeks, spent in a protected room.", "Клетки донора вводят через капельницу, как при переливании. Новые клетки крови обычно появляются через 2–4 недели, это время проводят в защищённой палате.", "Donor hujayralari qon quyish kabi tomchilatib yuboriladi. Yangi qon hujayralari odatda 2–4 haftada paydo bo'ladi, bu vaqt himoyalangan palatada o'tadi."),
    ],
    recovery: [
      l("After leaving hospital you live nearby for weeks, with visits several times a week at first.", "После выписки несколько недель живут рядом с клиникой, вначале с визитами несколько раз в неделю.", "Shifoxonadan chiqqach bir necha hafta yaqin joyda yashab, dastlab haftasiga bir necha marta ko'rikka kelinadi."),
      l("The risk of infection stays higher for a year or longer. Vaccinations are repeated later.", "Риск инфекций остаётся повышенным год или дольше. Позже прививки делают заново.", "Infeksiya xavfi bir yil yoki undan uzoq yuqori bo'ladi. Keyinroq emlashlar qaytadan qilinadi."),
    ],
    risks: [
      l("Serious infection, bleeding, and failure of the new cells to grow.", "Тяжёлые инфекции, кровотечения и неприживление новых клеток.", "Og'ir infeksiya, qon ketishi va yangi hujayralarning o'rnashmasligi."),
      l("Graft-versus-host disease: the donor's cells attack the patient's skin, gut or liver. It can come early or months later.", "Реакция «трансплантат против хозяина»: клетки донора атакуют кожу, кишечник или печень пациента. Она бывает ранней или возникает спустя месяцы.", "«Transplantat xo'jayinga qarshi» reaksiyasi: donor hujayralari bemorning terisi, ichagi yoki jigariga hujum qiladi. U erta yoki oylar o'tib boshlanishi mumkin."),
      l("Infertility. Ask about storing eggs or sperm before conditioning starts. Some patients die from complications of the transplant.", "Бесплодие. Спросите о заморозке яйцеклеток или спермы до начала подготовки. Часть пациентов умирает от осложнений пересадки.", "Bepushtlik. Tayyorgarlik boshlanishidan oldin tuxum hujayra yoki spermani saqlash haqida so'rang. Ayrim bemorlar transplantatsiya asoratlaridan vafot etadi."),
    ],
    flying: l(
      "Expect 3 to 4 months in India, because the first 100 days are the time when most early complications show. Fly only when the transplant doctor confirms that blood counts are safe.",
      "Рассчитывайте на 3–4 месяца в Индии: большинство ранних осложнений проявляется в первые 100 дней. Лететь можно, только когда трансплантолог подтвердит, что показатели крови безопасны.",
      "Hindistonda 3–4 oy bo'lishni rejalashtiring: erta asoratlarning ko'pi dastlabki 100 kunda ko'rinadi. Faqat transplantolog qon ko'rsatkichlari xavfsizligini tasdiqlagach uching.",
    ),
    send: l("Complete blood counts over the last months, bone marrow report, record of transfusions, infections and medicines, and HLA results if done.", "Общие анализы крови за последние месяцы, заключение по костному мозгу, сведения о переливаниях, инфекциях и лекарствах и результаты HLA, если есть.", "Oxirgi oylardagi umumiy qon tahlillari, ilik xulosasi, qon quyish, infeksiya va dorilar haqida ma'lumot hamda bo'lsa HLA natijalari."),
    faqs: [
      {
        q: l("Is it dangerous for the donor?", "Опасно ли это для донора?", "Bu donor uchun xavflimi?"),
        a: l("Serious problems are rare. Cells are taken from the hip bone under anaesthetic or from the blood after some days of injections. Tiredness and aching for a few days are common.", "Серьёзные осложнения редки. Клетки берут из тазовой кости под наркозом или из крови после нескольких дней уколов. Обычно несколько дней беспокоят усталость и ломота.", "Jiddiy muammolar kam uchraydi. Hujayralar narkoz ostida tos suyagidan yoki bir necha kunlik ukoldan keyin qondan olinadi. Bir necha kun charchoq va suyak og'rig'i bo'lishi odatiy."),
      },
      {
        q: l("Is this page also for leukaemia and thalassaemia?", "Относится ли это к лейкозу и талассемии?", "Bu leykoz va talassemiyaga ham tegishlimi?"),
        a: l("The steps are similar, but the timing, medicines and results differ. Send the reports and we ask the transplant team about your diagnosis.", "Этапы похожи, но сроки, препараты и результаты отличаются. Пришлите документы, и мы спросим врачей-трансплантологов о вашем диагнозе.", "Bosqichlar o'xshash, lekin vaqti, dorilari va natijalari farq qiladi. Hujjatlarni yuboring, biz tashxisingiz bo'yicha transplantatsiya jamoasidan so'raymiz."),
      },
    ],
    sources: [
      { title: "NHS: Recovering from a stem cell or bone marrow transplant", url: "https://www.nhs.uk/tests-and-treatments/stem-cell-or-bone-marrow-transplants/recovery/" },
      { title: "NHS: Complications of a stem cell or bone marrow transplant", url: "https://www.nhs.uk/tests-and-treatments/stem-cell-or-bone-marrow-transplants/complications/" },
      { title: "NMDP: ASTCT guidelines for severe aplastic anaemia", url: "https://network.nmdp.org/research/research-publications/astct-guidelines-for-hct-in-saa" },
    ],
  },
  {
    code: "spinal-stenosis",
    lead: l(
      "Spinal stenosis is a narrowing that presses on the nerves, often causing leg pain, heaviness or numbness on walking. Many people manage with exercise, medicines and injections. Surgery makes room for the nerves, and adds a fusion with screws and rods only when the spine is unstable.",
      "Стеноз позвоночника — это сужение, при котором сдавливаются нервы; часто при ходьбе появляются боль, тяжесть или онемение в ногах. Многим помогают упражнения, лекарства и уколы. Операция освобождает нервы, а скрепление позвонков винтами и стержнями нужно только при нестабильности.",
      "Umurtqa stenozi nervlarni siqadigan torayish bo'lib, ko'pincha yurganda oyoqda og'riq, og'irlik yoki uvishish beradi. Ko'pchilikka mashq, dori va ukollar yordam beradi. Operatsiya nervlarni bo'shatadi, umurtqani vint va sterjen bilan mahkamlash esa faqat beqarorlikda kerak.",
    ),
    who: [
      l("People whose leg pain or walking distance does not improve after months of other treatment.", "Людям, у которых боль в ногах и дистанция ходьбы не улучшаются после месяцев другого лечения.", "Boshqa davodan bir necha oy o'tib ham oyoq og'rig'i va yurish masofasi yaxshilanmagan odamlar."),
      l("Growing weakness in a leg needs a quick decision. Loss of control of the bladder or bowel, or numbness between the legs, is an emergency: go to the nearest hospital, do not wait for travel.", "Нарастающая слабость в ноге требует быстрого решения. Потеря контроля над мочеиспусканием или стулом, онемение в промежности — экстренная ситуация: обращайтесь в ближайшую больницу, не ждите поездки.", "Oyoqda kuchayib borayotgan holsizlik tez qaror talab qiladi. Siydik yoki najasni tuta olmaslik, chot sohasining uvishishi shoshilinch holat: safarni kutmay, eng yaqin shifoxonaga boring."),
    ],
    steps: [
      l("MRI and standing X-rays show where the nerves are pressed and whether the spine is stable.", "МРТ и рентген стоя показывают, где сдавлены нервы и стабилен ли позвоночник.", "MRT va tik turgan holatdagi rentgen nervlar qayerda siqilganini va umurtqa barqarorligini ko'rsatadi."),
      l("Decompression removes the bone and tissue that press on the nerves. Microdiscectomy removes the part of a disc that presses on a nerve.", "Декомпрессия убирает кость и ткани, которые давят на нервы. При микродискэктомии удаляют часть диска, которая сдавливает нерв.", "Dekompressiyada nervlarni siqayotgan suyak va to'qima olib tashlanadi. Mikrodiskektomiyada nervni siqayotgan disk qismi olinadi."),
      l("Fusion joins two or more bones. Ask why you need it, because it is a bigger operation with a longer recovery.", "При спондилодезе соединяют два или более позвонков. Спросите, зачем это нужно вам: операция больше и восстановление дольше.", "Spondilodezda ikki yoki undan ortiq umurtqa birlashtiriladi. Bu sizga nega kerakligini so'rang: operatsiya kattaroq, tiklanish uzoqroq."),
    ],
    recovery: [
      l("You usually walk the next day. Avoid heavy lifting, bending and twisting for at least 6 weeks after decompression and about 12 weeks after fusion.", "Обычно встают на следующий день. Не поднимайте тяжёлое, не наклоняйтесь и не скручивайтесь не менее 6 недель после декомпрессии и около 12 недель после спондилодеза.", "Odatda ertasi kuni yurasiz. Dekompressiyadan keyin kamida 6 hafta, spondilodezdan keyin taxminan 12 hafta og'ir ko'tarmang, egilmang va buralmang."),
      l("Office work is often possible after 4 to 6 weeks, heavy work after 12 weeks or more.", "К офисной работе часто возвращаются через 4–6 недель, к тяжёлой — через 12 недель и позже.", "Idora ishiga ko'pincha 4–6 haftada, og'ir ishga 12 hafta va undan keyin qaytiladi."),
      l("Leg pain improves more reliably than back pain. Numbness may stay.", "Боль в ноге проходит надёжнее, чем боль в спине. Онемение может остаться.", "Oyoq og'rig'i bel og'rig'iga qaraganda ishonchliroq kamayadi. Uvishish qolishi mumkin."),
    ],
    risks: [
      l("Infection, clots, a tear in the covering of the nerves (about 4 to 5 in 100) and, rarely, nerve damage.", "Инфекция, тромбы, повреждение оболочки нервов (примерно у 4–5 из 100) и редко повреждение нерва.", "Infeksiya, tromb, nerv pardasining yirtilishi (taxminan 100 tadan 4–5 tasida) va kamdan-kam nerv shikastlanishi."),
      l("After fusion, screws can loosen or the bones may not join, more often in smokers.", "После спондилодеза винты могут расшататься или кости не срастись, чаще у курящих.", "Spondilodezdan keyin vintlar bo'shashishi yoki suyaklar bitmasligi mumkin, chekuvchilarda ko'proq."),
    ],
    flying: l(
      "There is no single rule. The surgeon clears you once you sit and walk comfortably and the wound is healing. Ask for an aisle seat, and get up to walk during the flight.",
      "Единого правила нет. Хирург разрешает лететь, когда вы спокойно сидите и ходите, а рана заживает. Попросите место у прохода и вставайте во время полёта.",
      "Yagona qoida yo'q. Bemalol o'tirib-yurganingizda va yara bitayotganida jarroh ruxsat beradi. Yo'lak yonidan joy so'rang va parvoz paytida turib yuring.",
    ),
    send: l("MRI of the spine (the images, not only the report), X-rays, how far you can walk, and what treatment you have tried.", "МРТ позвоночника (снимки, а не только заключение), рентген, какое расстояние вы можете пройти и какое лечение уже пробовали.", "Umurtqa MRTsi (faqat xulosa emas, tasvirlar ham), rentgen, qancha masofa yura olishingiz va qanday davo olganingiz."),
    faqs: [
      {
        q: l("Can I avoid surgery?", "Можно ли обойтись без операции?", "Operatsiyasiz bo'ladimi?"),
        a: l("Often, yes. Unless there is weakness or loss of bladder control, exercise, medicines and injections are normally tried first. If the hospital thinks you do not need surgery, we tell you so.", "Часто да. Если нет слабости и нарушений мочеиспускания, сначала обычно пробуют упражнения, лекарства и уколы. Если клиника считает, что операция не нужна, мы так и скажем.", "Ko'pincha ha. Holsizlik yoki siydik tutolmaslik bo'lmasa, odatda avval mashq, dori va ukollar sinab ko'riladi. Shifoxona operatsiya kerak emas desa, sizga shuni aytamiz."),
      },
      {
        q: l("Will the problem come back?", "Может ли проблема вернуться?", "Muammo qaytishi mumkinmi?"),
        a: l("It can. One UK hospital tells patients that about 1 in 10 has more back surgery within 10 years, as other levels wear.", "Может. Одна британская клиника сообщает, что примерно 1 из 10 пациентов в течение 10 лет переносит ещё одну операцию из-за износа других отделов.", "Mumkin. Bir Britaniya shifoxonasi ma'lumotiga ko'ra, boshqa bo'limlar yeyilgani uchun 10 yil ichida taxminan 10 bemordan 1 tasi yana operatsiya qilinadi."),
      },
    ],
    sources: [
      { title: "American Academy of Orthopaedic Surgeons: Lumbar spinal stenosis", url: "https://orthoinfo.aaos.org/en/diseases--conditions/lumbar-spinal-stenosis/" },
      { title: "Royal Berkshire NHS: Lumbar spinal decompression", url: "https://www.royalberkshire.nhs.uk/media/ghfcdqv2/lumbar-spinal-decompression_aug26.pdf" },
      { title: "Lancashire Teaching Hospitals NHS: Recovering from lumbar spinal surgery", url: "https://www.lancsteachinghospitals.nhs.uk/media/.leaflets/657b15c51f0877.97097125.pdf" },
    ],
  },
  {
    code: "brain-tumour",
    lead: l(
      "Treatment of a brain tumour depends on its type, size and place. Surgery (craniotomy) removes as much as is safe and gives a sample for diagnosis. Small or deep tumours can sometimes be treated with focused radiation such as Gamma Knife. Some slow-growing tumours are only watched with regular MRI.",
      "Лечение опухоли мозга зависит от её вида, размера и расположения. Операция (краниотомия) удаляет столько, сколько безопасно, и даёт материал для диагноза. Небольшие или глубокие опухоли иногда лечат сфокусированным облучением, например «Гамма-ножом». За некоторыми медленно растущими опухолями только наблюдают с помощью МРТ.",
      "Miya o'smasini davolash uning turi, kattaligi va joyiga bog'liq. Operatsiya (kraniotomiya) xavfsiz bo'lgan qismini olib tashlaydi va tashxis uchun namuna beradi. Kichik yoki chuqur o'smalar ba'zan Gamma pichoq kabi yo'naltirilgan nur bilan davolanadi. Sekin o'sadigan ayrim o'smalar faqat muntazam MRT bilan kuzatiladi.",
    ),
    who: [
      l("Surgery: tumours that can be reached safely, or that cause pressure, seizures or weakness.", "Операция: опухоли, к которым можно безопасно подойти или которые вызывают давление, судороги или слабость.", "Operatsiya: xavfsiz yetib borish mumkin bo'lgan yoki bosim, tutqanoq, holsizlik keltirayotgan o'smalar."),
      l("Awake surgery: tumours next to the areas for speech or movement, so that the team can test them during the operation.", "Операция в сознании: опухоли рядом с зонами речи и движения, чтобы врачи могли проверять их во время операции.", "Hushyor holatda operatsiya: nutq yoki harakat sohalariga yaqin o'smalar, shifokorlar ularni operatsiya paytida tekshirishi uchun."),
      l("Focused radiation: small tumours, or remains after surgery. It is not suitable when the tumour is large or presses hard on the brain.", "Сфокусированное облучение: небольшие опухоли или остаток после операции. Не подходит, если опухоль большая или сильно давит на мозг.", "Yo'naltirilgan nur: kichik o'smalar yoki operatsiyadan keyingi qoldiq. O'sma katta bo'lsa yoki miyani kuchli bossa, mos emas."),
    ],
    steps: [
      l("New MRI, blood tests and medicines against swelling and seizures.", "Новая МРТ, анализы крови, лекарства от отёка и судорог.", "Yangi MRT, qon tahlillari, shish va tutqanoqqa qarshi dorilar."),
      l("Craniotomy: a piece of skull is opened, the tumour is removed with computer navigation, and the bone is put back.", "Краниотомия: открывают участок черепа, удаляют опухоль с компьютерной навигацией и возвращают кость на место.", "Kraniotomiya: bosh suyagining bir qismi ochiladi, o'sma kompyuter navigatsiyasi yordamida olinadi va suyak joyiga qo'yiladi."),
      l("The laboratory result decides whether radiotherapy or chemotherapy follows. A tumour board should make that plan.", "От результата лаборатории зависит, нужны ли потом облучение или химиотерапия. Этот план должен составить консилиум.", "Keyin nur yoki kimyoterapiya kerakligi laboratoriya natijasiga bog'liq. Bu rejani konsilium tuzishi kerak."),
    ],
    recovery: [
      l("After a craniotomy most people rest at home for 6 to 12 weeks. Tiredness and headaches are common at first.", "После краниотомии большинству нужен отдых дома 6–12 недель. Вначале часто беспокоят усталость и головная боль.", "Kraniotomiyadan keyin ko'pchilikka uyda 6–12 hafta dam olish kerak. Dastlab charchoq va bosh og'rig'i ko'p uchraydi."),
      l("Speech, movement or memory may need rehabilitation.", "Для речи, движений или памяти может понадобиться реабилитация.", "Nutq, harakat yoki xotira uchun reabilitatsiya kerak bo'lishi mumkin."),
      l("Do not drive until a doctor allows it, because of the risk of seizures.", "Не садитесь за руль, пока не разрешит врач: есть риск судорог.", "Tutqanoq xavfi borligi uchun shifokor ruxsat bermaguncha mashina haydamang."),
    ],
    risks: [
      l("Bleeding, infection, swelling, seizures, and new weakness or speech problems, which may be temporary or permanent.", "Кровотечение, инфекция, отёк, судороги, а также новая слабость или нарушение речи, временные или постоянные.", "Qon ketishi, infeksiya, shish, tutqanoq hamda yangi holsizlik yoki nutq buzilishi, vaqtinchalik yoki doimiy."),
      l("Many tumours can return, so MRI checks continue for years.", "Многие опухоли могут вернуться, поэтому контроль МРТ продолжается годами.", "Ko'p o'smalar qaytalanishi mumkin, shuning uchun MRT nazorati yillab davom etadi."),
    ],
    flying: l(
      "Air left inside the skull after surgery can expand in flight, so never fly without the neurosurgeon's written clearance. They may ask for a scan first.",
      "Воздух, оставшийся в черепе после операции, может расшириться в полёте, поэтому никогда не летите без письменного разрешения нейрохирурга. Возможно, сначала нужен будет снимок.",
      "Operatsiyadan keyin bosh suyagi ichida qolgan havo parvozda kengayishi mumkin, shuning uchun neyroxirurgning yozma ruxsatisiz hech qachon uchmang. U avval tasvir so'rashi mumkin.",
    ),
    send: l("MRI with contrast (the images), biopsy report if there is one, a description of symptoms and seizures, and medicines with doses.", "МРТ с контрастом (снимки), заключение биопсии, если есть, описание симптомов и судорог, лекарства с дозами.", "Kontrastli MRT (tasvirlar), bo'lsa biopsiya xulosasi, belgilar va tutqanoqlar tavsifi, dorilar va dozalari."),
    faqs: [
      {
        q: l("Is every brain tumour cancer?", "Всякая ли опухоль мозга — рак?", "Har qanday miya o'smasi saratonmi?"),
        a: l("No. Many, such as most meningiomas, are benign, but they can still cause harm by pressing on the brain.", "Нет. Многие, например большинство менингиом, доброкачественные, но и они могут вредить, сдавливая мозг.", "Yo'q. Ko'pi, masalan meningiomalarning aksariyati, xavfsiz sifatli, lekin ular ham miyani bosib zarar yetkazishi mumkin."),
      },
      {
        q: l("Is Gamma Knife an operation?", "«Гамма-нож» — это операция?", "Gamma pichoq operatsiyami?"),
        a: l("No, nothing is cut. It is precise radiation, usually given in one session, and it takes months to show its effect.", "Нет, разрезов не делают. Это точное облучение, обычно за один сеанс, а эффект виден через месяцы.", "Yo'q, hech narsa kesilmaydi. Bu odatda bir seansda beriladigan aniq nur, natijasi oylar o'tib ko'rinadi."),
      },
    ],
    sources: [
      { title: "US National Cancer Institute: Adult central nervous system tumours", url: "https://www.cancer.gov/types/brain/patient/adult-brain-treatment-pdq" },
      { title: "University College London Hospitals: Management of your brain tumour", url: "https://www.uclh.nhs.uk/our-services/find-service/neurology-and-neurosurgery/brain-tumour-service-neuro-oncology/management-your-brain-tumour" },
      { title: "Cambridge University Hospitals: Craniotomy and removal of a brain tumour", url: "https://www.cuh.nhs.uk/patient-information/craniotomy-and-resection-of-brain-tumour-in-adults/" },
    ],
  },
  {
    code: "female-infertility",
    lead: l(
      "In IVF, eggs are collected after hormone injections, fertilised in the laboratory, and an embryo is placed in the womb. ICSI, where one sperm is injected into each egg, is added when sperm quality is low. The woman's age, or the egg donor's, affects the chance of success more than anything else.",
      "При ЭКО после гормональных уколов забирают яйцеклетки, оплодотворяют их в лаборатории и переносят эмбрион в матку. ИКСИ, когда в каждую яйцеклетку вводят один сперматозоид, добавляют при низком качестве спермы. Сильнее всего на шансы влияет возраст женщины или донора яйцеклетки.",
      "EKOda gormon ukollaridan keyin tuxum hujayralar olinadi, laboratoriyada urug'lantiriladi va embrion bachadonga o'tkaziladi. Sperma sifati past bo'lsa, har bir tuxum hujayraga bitta spermatozoid kiritiladigan IKSI qo'shiladi. Imkoniyatga eng ko'p ayolning yoki tuxum donorining yoshi ta'sir qiladi.",
    ),
    who: [
      l("Couples with blocked tubes, low sperm quality, endometriosis, ovulation problems or no clear cause after a year or more of trying.", "Парам с непроходимостью труб, низким качеством спермы, эндометриозом, нарушением овуляции или без ясной причины после года и более попыток.", "Naylari berk, sperma sifati past, endometrioz, ovulyatsiya buzilishi bor yoki bir yil va undan ortiq urinishdan keyin sababi noma'lum juftliklar."),
      l("Indian law sets age limits, 21 to 50 for the woman and 21 to 55 for the man, and describes the couple as married. The clinic confirms whether you qualify and which papers you need.", "Закон Индии ограничивает возраст: 21–50 лет для женщины и 21–55 для мужчины, а под парой понимает супругов. Клиника подтвердит, подходите ли вы и какие документы нужны.", "Hindiston qonuni yoshni cheklaydi: ayol 21–50, erkak 21–55, juftlik deganda er-xotin tushuniladi. Sizga mosligi va qanday hujjatlar kerakligini klinika tasdiqlaydi."),
    ],
    steps: [
      l("Hormone tests, ultrasound and semen analysis. Many of these can be done at home before you travel.", "Анализы на гормоны, УЗИ и спермограмма. Многое можно сделать дома до поездки.", "Gormon tahlillari, UZI va spermogramma. Ko'pini safardan oldin uyda qilish mumkin."),
      l("About 10 to 14 days of injections with ultrasound checks, then egg collection under light anaesthetic.", "Около 10–14 дней уколов с контролем УЗИ, затем забор яйцеклеток под лёгким наркозом.", "UZI nazorati bilan taxminan 10–14 kun ukol, keyin yengil narkoz ostida tuxum hujayralar olinadi."),
      l("An embryo is transferred after 3 to 5 days, or frozen for a later cycle. A pregnancy test follows about two weeks later.", "Эмбрион переносят через 3–5 дней или замораживают для следующего цикла. Тест на беременность делают примерно через две недели.", "Embrion 3–5 kundan keyin o'tkaziladi yoki keyingi sikl uchun muzlatiladi. Homiladorlik testi taxminan ikki haftadan keyin qilinadi."),
    ],
    recovery: [
      l("Most people return to light activity within a day or two of egg collection.", "Большинство возвращается к обычным лёгким делам через день-два после забора яйцеклеток.", "Ko'pchilik tuxum hujayra olingandan bir-ikki kun o'tib yengil ishlarga qaytadi."),
      l("Medicines usually continue until the pregnancy test and, if it is positive, for some weeks more.", "Лекарства обычно принимают до теста на беременность, а если он положительный — ещё несколько недель.", "Dorilar odatda homiladorlik testigacha, natija ijobiy bo'lsa yana bir necha hafta davom etadi."),
    ],
    risks: [
      l("Overstimulated ovaries (OHSS): usually mild, but strong pain, vomiting, fast swelling of the belly or breathlessness need a doctor at once.", "Гиперстимуляция яичников (СГЯ): обычно лёгкая, но сильная боль, рвота, быстрое увеличение живота или одышка требуют срочной помощи врача.", "Tuxumdonlar giperstimulyatsiyasi: odatda yengil, lekin kuchli og'riq, qusish, qorinning tez kattalashishi yoki nafas qisishi darhol shifokorni talab qiladi."),
      l("Twins or triplets if more than one embryo is transferred, which is riskier for mother and babies. Ask about transferring one.", "Двойня или тройня при переносе нескольких эмбрионов, это опаснее для матери и детей. Спросите о переносе одного.", "Bir nechta embrion o'tkazilsa, egizak yoki uch egizak bo'lishi mumkin, bu ona va bolalar uchun xavfliroq. Bitta embrion o'tkazish haqida so'rang."),
      l("The cycle may not work. Decide in advance how many you are ready to try.", "Цикл может не дать результата. Заранее решите, сколько попыток вы готовы сделать.", "Sikl natija bermasligi mumkin. Necha marta urinib ko'rishga tayyorligingizni oldindan hal qiling."),
    ],
    flying: l(
      "There is usually no medical reason to avoid flying after an embryo transfer, but do not fly with signs of OHSS. Ask the clinic when to travel, and who will check you at home.",
      "После переноса эмбриона медицинских причин отказываться от перелёта обычно нет, но нельзя лететь с признаками СГЯ. Спросите у клиники, когда лететь и кто будет наблюдать вас дома.",
      "Embrion o'tkazilgandan keyin uchmaslikka odatda tibbiy sabab yo'q, ammo giperstimulyatsiya belgilari bilan uchmang. Klinikadan qachon uchish va uyda kim kuzatishini so'rang.",
    ),
    send: l("Hormone tests (AMH, FSH, TSH), ultrasound, semen analysis, a tube test if done, records of earlier IVF cycles and both partners' ages.", "Анализы на гормоны (АМГ, ФСГ, ТТГ), УЗИ, спермограмму, проверку труб, если делали, выписки о прежних циклах ЭКО и возраст обоих партнёров.", "Gormon tahlillari (AMH, FSH, TSH), UZI, spermogramma, qilingan bo'lsa naylar tekshiruvi, oldingi EKO sikllari hujjatlari va ikkala juftning yoshi."),
    faqs: [
      {
        q: l("What is the chance of success?", "Каковы шансы на успех?", "Muvaffaqiyat ehtimoli qancha?"),
        a: l("In the UK in 2024, about 38 in 100 embryo transfers led to a birth at ages 18 to 34, and about 8 in 100 at ages 43 to 44. Ask any clinic for its births per transfer at your age, not only for pregnancies.", "В Великобритании в 2024 году рождением ребёнка заканчивались примерно 38 из 100 переносов эмбриона в возрасте 18–34 лет и примерно 8 из 100 в возрасте 43–44 лет. Спрашивайте у клиники число родов на перенос в вашем возрасте, а не только беременностей.", "Buyuk Britaniyada 2024-yilda 18–34 yoshda 100 ta embrion o'tkazishdan taxminan 38 tasi, 43–44 yoshda taxminan 8 tasi tug'ruq bilan tugagan. Klinikadan faqat homiladorlik emas, sizning yoshingizda har o'tkazishga to'g'ri keladigan tug'ruqlar sonini so'rang."),
      },
      {
        q: l("Can we choose the baby's sex?", "Можно ли выбрать пол ребёнка?", "Bolaning jinsini tanlash mumkinmi?"),
        a: l("No. Choosing or revealing the sex is illegal in India. Embryo testing (PGT) is only for inherited or chromosome disease.", "Нет. Выбирать или сообщать пол в Индии запрещено законом. Тестирование эмбрионов (ПГТ) проводят только для выявления наследственных и хромосомных болезней.", "Yo'q. Hindistonda jinsni tanlash yoki aytish qonunan taqiqlangan. Embrion tekshiruvi (PGT) faqat irsiy yoki xromosoma kasalliklari uchun qilinadi."),
      },
      {
        q: l("Do you arrange surrogacy?", "Организуете ли вы суррогатное материнство?", "Surrogat onalikni tashkil qilasizmi?"),
        a: l("No. Indian law does not allow surrogacy for foreign citizens.", "Нет. Закон Индии не разрешает суррогатное материнство для иностранных граждан.", "Yo'q. Hindiston qonuni xorijiy fuqarolarga surrogat onalikka ruxsat bermaydi."),
      },
    ],
    sources: [
      { title: "HFEA: Fertility treatment 2024, trends and figures", url: "https://www.hfea.gov.uk/about-us/publications/research-and-data/fertility-treatment-2024-trends-and-figures/" },
      { title: "HFEA: Risks of fertility treatment", url: "https://www.hfea.gov.uk/treatments/explore-all-treatments/risks-of-fertility-treatment" },
      { title: "NHS 111 Wales: IVF", url: "https://111.wales.nhs.uk/ivf/" },
      { title: "India Code: Assisted Reproductive Technology (Regulation) Act, 2021", url: "https://www.indiacode.nic.in/handle/123456789/17031" },
    ],
  },
];

export const findGuide = (code: string): Guide | null => GUIDES.find((guide) => guide.code === code) ?? null;

/** The guide a patient may see: only one a named doctor has reviewed. */
export function publishedGuide(code: string): { guide: Guide; review: GuideReview } | null {
  const guide = findGuide(code);
  const review = GUIDE_REVIEWS[code];
  return guide && review ? { guide, review } : null;
}
