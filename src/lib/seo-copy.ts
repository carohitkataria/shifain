/**
 * The titles and descriptions search engines show, for each kind of page.
 * Arabic is written here too (patients from Iraq search in it); a language
 * without its own text reads the English.
 */
export type SeoText = { en: string; ru: string; uz: string; ar: string };

const s = (en: string, ru: string, uz: string, ar: string): SeoText => ({ en, ru, uz, ar });

export const SEO = {
  home: {
    title: s(
      "Medical Treatment in India for International Patients",
      "Лечение в Индии для иностранных пациентов",
      "Hindistonda davolanish: xorijlik bemorlar uchun",
      "العلاج في الهند للمرضى الدوليين",
    ),
    description: s(
      "Plan treatment in India with one coordinator: hospitals, doctors, a written estimate, medical visa, travel and interpreter. Send your reports for a free plan.",
      "Лечение в Индии с одним координатором: клиники, врачи, письменная смета, медицинская виза, поездка и переводчик. Пришлите документы и получите бесплатный план.",
      "Hindistonda davolanish bitta koordinator bilan: shifoxona, shifokor, yozma narx hisobi, tibbiy viza, safar va tarjimon. Hujjatlarni yuboring, bepul reja oling.",
      "خطط لعلاجك في الهند مع منسق واحد: المستشفيات والأطباء وتقدير مكتوب للتكلفة والتأشيرة الطبية والسفر والمترجم. أرسل تقاريرك واحصل على خطة مجانية.",
    ),
  },
  treatments: {
    title: s("Treatments in India: Heart, Cancer, Joints, Transplant, IVF", "Виды лечения в Индии: сердце, онкология, суставы, ЭКО", "Hindistonda davolash yo'nalishlari: yurak, onkologiya, bo'g'imlar", "العلاجات في الهند: القلب والسرطان والمفاصل وزراعة الأعضاء"),
  },
  conditions: {
    title: s("Conditions Treated in India: Stay, Costs and Hospitals", "Заболевания, которые лечат в Индии: сроки, цены, клиники", "Hindistonda davolanadigan kasalliklar: muddat, narx, shifoxonalar", "الأمراض التي تُعالج في الهند: مدة الإقامة والتكلفة والمستشفيات"),
  },
  hospitals: {
    title: s("Hospitals in India for International Patients", "Клиники Индии для иностранных пациентов", "Hindistondagi shifoxonalar: xorijlik bemorlar uchun", "مستشفيات الهند للمرضى الدوليين"),
    description: s(
      "Shifain's partner hospitals in India: accreditations, specialties, doctors and facilities. Compare them and book through one coordinator.",
      "Клиники-партнёры Shifain в Индии: аккредитации, направления, врачи и оснащение. Сравните и запишитесь через одного координатора.",
      "Shifain'ning Hindistondagi hamkor shifoxonalari: akkreditatsiya, yo'nalishlar, shifokorlar va sharoitlar. Solishtiring va bitta koordinator orqali yoziling.",
      "المستشفيات الشريكة لShifain في الهند: الاعتمادات والتخصصات والأطباء والمرافق. قارن بينها واحجز عبر منسق واحد.",
    ),
  },
  doctors: {
    title: s("Doctors in India for International Patients", "Врачи Индии для иностранных пациентов", "Hindistondagi shifokorlar: xorijlik bemorlar uchun", "أطباء في الهند للمرضى الدوليين"),
    description: s(
      "Specialists at our partner hospitals in India: specialty, experience and where each doctor works. Request a consultation through Shifain.",
      "Специалисты клиник-партнёров в Индии: направление, опыт и место работы каждого врача. Запишитесь на консультацию через Shifain.",
      "Hindistondagi hamkor shifoxonalar mutaxassislari: yo'nalishi, tajribasi va ish joyi. Shifain orqali maslahatga yoziling.",
      "أطباء متخصصون في مستشفياتنا الشريكة في الهند: التخصص والخبرة ومكان عمل كل طبيب. اطلب استشارة عبر Shifain.",
    ),
  },
  /** {name}: the condition. */
  condition: {
    title: s("{name}: Treatment in India, Cost and Hospitals", "{name}: лечение в Индии, цены и клиники", "{name}: Hindistonda davolash, narxi va shifoxonalar", "{name}: العلاج في الهند والتكلفة والمستشفيات"),
    description: s(
      "{name}: treatment options in India, usual hospital stay, days in the country and indicative cost. Send your reports for a free plan and estimate.",
      "{name}: варианты лечения в Индии, срок в стационаре, дни в стране и ориентировочная стоимость. Пришлите документы и получите бесплатный план и смету.",
      "{name}: Hindistonda davolash usullari, shifoxonada yotish muddati, mamlakatdagi kunlar va taxminiy narx. Hujjatlarni yuboring, bepul reja oling.",
      "{name}: خيارات العلاج في الهند ومدة الإقامة في المستشفى وعدد الأيام في البلد والتكلفة التقريبية. أرسل تقاريرك للحصول على خطة وتقدير مجاني.",
    ),
  },
  /** {name}: the hospital with its city. */
  hospital: {
    title: s("{name}: Doctors, Specialties, Booking", "{name}: врачи, направления, запись", "{name}: shifokorlar, yo'nalishlar, yozilish", "{name}: الأطباء والتخصصات والحجز"),
    description: s(
      "{name}, India: specialties, doctors, accreditations and facilities for patients from abroad. Free plan and estimate through Shifain.",
      "{name}, Индия: направления, врачи, аккредитации и условия для пациентов из-за рубежа. Бесплатный план и смета через Shifain.",
      "{name}, Hindiston: yo'nalishlar, shifokorlar, akkreditatsiya va xorijlik bemorlar uchun sharoitlar. Shifain orqali bepul reja va narx hisobi.",
      "{name}، الهند: التخصصات والأطباء والاعتمادات والمرافق للمرضى من الخارج. خطة وتقدير مجاني عبر Shifain.",
    ),
  },
  /** {name}, {specialty}, {place}: the doctor, what they practise, the hospital or "India". */
  doctor: {
    title: s("{name}, {specialty}, {place}", "{name}, {specialty}, {place}", "{name}, {specialty}, {place}", "{name}، {specialty}، {place}"),
    description: s(
      "{name}: {specialty}, {place}. Qualifications, experience and conditions treated. Request a consultation through Shifain.",
      "{name}: {specialty}, {place}. Образование, опыт и заболевания, которые лечит врач. Запишитесь на консультацию через Shifain.",
      "{name}: {specialty}, {place}. Ma'lumoti, tajribasi va davolaydigan kasalliklari. Shifain orqali maslahatga yoziling.",
      "{name}: {specialty}، {place}. المؤهلات والخبرة والأمراض التي يعالجها. اطلب استشارة عبر Shifain.",
    ),
  },
  india: s("India", "Индия", "Hindiston", "الهند"),
  /** Who runs the site, under the footer. */
  operator: s("Operated by", "Оператор сайта:", "Sayt operatori:", "تديره شركة"),
  founder: s("Founder", "Основатель", "Asoschi", "المؤسس"),
} as const;

/** Treatment pages: the words patients search for, where they differ from the page's own heading. */
export const TREATMENT_TITLES: Record<string, SeoText> = {
  "cardiac-care": s("Heart Surgery and Cardiac Care in India", "Кардиология и операции на сердце в Индии", "Hindistonda yurak jarrohligi va kardiologiya", "جراحة القلب وعلاج أمراض القلب في الهند"),
  oncology: s("Cancer Treatment in India", "Лечение рака в Индии", "Hindistonda saraton (onkologiya) davosi", "علاج السرطان في الهند"),
  orthopaedics: s("Knee, Hip and Spine Surgery in India", "Замена коленного и тазобедренного сустава в Индии", "Hindistonda tizza va chanoq-son bo'g'imini almashtirish", "جراحة الركبة والورك والعمود الفقري في الهند"),
  neurosurgery: s("Neurosurgery in India: Brain and Spine", "Нейрохирургия в Индии: мозг и позвоночник", "Hindistonda neyroxirurgiya: miya va umurtqa", "جراحة المخ والأعصاب والعمود الفقري في الهند"),
  "organ-transplant": s("Kidney, Liver and Bone Marrow Transplant in India", "Пересадка почки, печени и костного мозга в Индии", "Hindistonda buyrak, jigar va ilik ko'chirish", "زراعة الكلى والكبد ونخاع العظم في الهند"),
  "fertility-ivf": s("IVF and Fertility Treatment in India", "ЭКО и лечение бесплодия в Индии", "Hindistonda EKO va bepushtlikni davolash", "أطفال الأنابيب وعلاج العقم في الهند"),
};

/** Any other treatment page. */
export const TREATMENT_FALLBACK = s("{name} in India", "{name} в Индии", "{name} Hindistonda", "{name} في الهند");

/** Conditions patients search for by the operation, not the diagnosis. */
export const CONDITION_TITLES: Record<string, SeoText> = {
  "coronary-artery-disease": s("Heart Bypass and Angioplasty in India: Cost, Hospitals", "Шунтирование и стентирование в Индии: цены, клиники", "Hindistonda yurak shuntlash va stentlash: narxi, shifoxonalar", "عملية القلب المفتوح والقسطرة في الهند: التكلفة والمستشفيات"),
  "heart-valve-disease": s("Heart Valve Replacement in India: Cost, Hospitals", "Замена клапана сердца в Индии: цены, клиники", "Hindistonda yurak klapanini almashtirish: narxi, shifoxonalar", "استبدال صمام القلب في الهند: التكلفة والمستشفيات"),
  "knee-osteoarthritis": s("Knee Replacement in India: Cost, Stay, Hospitals", "Замена коленного сустава в Индии: цены, сроки, клиники", "Hindistonda tizza bo'g'imini almashtirish: narxi, shifoxonalar", "تبديل مفصل الركبة في الهند: التكلفة والمستشفيات"),
  "hip-osteoarthritis": s("Hip Replacement in India: Cost, Stay, Hospitals", "Замена тазобедренного сустава в Индии: цены, клиники", "Hindistonda chanoq-son bo'g'imini almashtirish: narxi", "تبديل مفصل الورك في الهند: التكلفة والمستشفيات"),
  "kidney-failure": s("Kidney Transplant in India: Cost, Stay, Hospitals", "Пересадка почки в Индии: цены, сроки, клиники", "Hindistonda buyrak ko'chirish: narxi, muddati, shifoxonalar", "زراعة الكلى في الهند: التكلفة والمستشفيات"),
  "liver-failure": s("Liver Transplant in India: Cost, Stay, Hospitals", "Пересадка печени в Индии: цены, сроки, клиники", "Hindistonda jigar ko'chirish: narxi, muddati, shifoxonalar", "زراعة الكبد في الهند: التكلفة والمستشفيات"),
  "bone-marrow-failure": s("Bone Marrow Transplant in India: Cost, Hospitals", "Пересадка костного мозга в Индии: цены, клиники", "Hindistonda ilik ko'chirish: narxi, shifoxonalar", "زراعة نخاع العظم في الهند: التكلفة والمستشفيات"),
  "female-infertility": s("IVF in India: Cost, Stay and Hospitals", "ЭКО в Индии: цены, сроки, клиники", "Hindistonda EKO: narxi, muddati, shifoxonalar", "أطفال الأنابيب في الهند: التكلفة والمستشفيات"),
  "spinal-stenosis": s("Spine Surgery in India: Cost, Stay, Hospitals", "Операции на позвоночнике в Индии: цены, клиники", "Hindistonda umurtqa jarrohligi: narxi, shifoxonalar", "جراحة العمود الفقري في الهند: التكلفة والمستشفيات"),
};

