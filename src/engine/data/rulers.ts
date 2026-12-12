import { hijriYearFromCE, type DynastyState, type Heir, type SuccessionType, type Trait } from '../dynasty';
import { FACTION_BY_ID } from './factions';

/** Historically grounded starting rulers & heirs per bookmark (birth/accession years approximate). */
type RulerSeed = [nameEn: string, nameAr: string, birthYear: number, accessionYear: number, traits: Trait[], legitimacy: number, heir: Heir | null];
const h = (nameEn: string, nameAr: string, birthYear: number): Heir => ({ nameEn, nameAr, birthYear });

const RULERS_1031: Record<string, RulerSeed> = {
  seville: ['Abu al-Qasim Muhammad ibn Abbad', 'أبو القاسم محمد بن عباد', 984, 1023, ['diplomatic', 'scholarly', 'charismatic'], 68, h('Abbad al-Mu‘tadid', 'عباد المعتضد', 1016)],
  cordoba: ['Abu al-Hazm Jahwar ibn Muhammad', 'أبو الحزم جهور بن محمد', 975, 1031, ['just', 'diplomatic'], 62, h('Abu al-Walid Muhammad', 'أبو الوليد محمد', 1000)],
  toledo: ['Ya‘ish ibn Muhammad', 'يعيش بن محمد', 980, 1028, ['cruel', 'greedy'], 48, h('Isma‘il al-Zafir', 'إسماعيل الظافر', 1005)],
  zaragoza: ['al-Mundhir ibn Yahya al-Tujibi', 'المنذر بن يحيى التجيبي', 985, 1018, ['warlike', 'charismatic'], 60, h('Sulayman ibn Hud', 'سليمان بن هود', 1000)],
  granada: ['Habbus ibn Maksan', 'حبوس بن ماكسن', 985, 1019, ['warlike', 'just'], 64, h('Badis ibn Habbus', 'باديس بن حبوس', 1002)],
  badajoz: ['Abd Allah ibn al-Aftas', 'عبد الله بن الأفطس', 985, 1022, ['scholarly', 'just'], 58, h('Muhammad al-Muzaffar', 'محمد المظفر', 1010)],
  valencia: ['Abd al-Aziz ibn Amir', 'عبد العزيز بن عامر', 1000, 1021, ['diplomatic', 'just'], 60, h('Abd al-Malik ibn Abd al-Aziz', 'عبد الملك بن عبد العزيز', 1025)],
  almeria: ['Zuhayr al-Amiri', 'زهير العامري', 995, 1028, ['warlike', 'cruel'], 52, h('Abu al-Ahwas Ma‘n', 'أبو الأحوص معن', 1005)],
  murcia: ['Ahmad ibn Tahir', 'أحمد بن طاهر', 1000, 1030, ['scholarly', 'diplomatic'], 50, null],
  malaga: ['Yahya ibn Ali al-Hammudi', 'يحيى بن علي الحمودي', 995, 1021, ['warlike', 'cruel'], 55, h('Idris ibn Yahya', 'إدريس بن يحيى', 1015)],
  algeciras: ['al-Qasim ibn Hammud', 'القاسم بن حمود', 975, 1031, ['cruel', 'greedy'], 45, h('Muhammad ibn al-Qasim', 'محمد بن القاسم', 1010)],
  silves: ['Abu Bakr Muhammad ibn Muzayn', 'أبو بكر محمد بن مزين', 990, 1028, ['just', 'diplomatic'], 55, h('Isa ibn Muzayn', 'عيسى بن مزين', 1015)],
  denia: ['Mujahid al-Amiri', 'مجاهد العامري', 980, 1014, ['warlike', 'scholarly', 'charismatic'], 66, h('Ali ibn Mujahid', 'علي بن مجاهد', 1010)],
  leon: ['Bermudo III', 'برمودو الثالث', 1017, 1028, ['warlike', 'charismatic'], 58, null],
  castile: ['Fernando I', 'فرناندو الأول', 1016, 1029, ['warlike', 'just', 'diplomatic'], 65, h('Sancho II', 'سانشو الثاني', 1038)],
  navarre: ['Sancho III el Mayor', 'سانشو الثالث الكبير', 992, 1004, ['warlike', 'charismatic', 'diplomatic'], 78, h('García Sánchez III', 'غارسيا سانشيز الثالث', 1012)],
  aragon: ['Ramiro I', 'راميرو الأول', 1007, 1035, ['warlike', 'just'], 55, null],
  barcelona: ['Berenguer Ramon I', 'بيرينغير رامون الأول', 1005, 1018, ['diplomatic', 'greedy'], 55, h('Ramon Berenguer I', 'رامون بيرينغير الأول', 1023)],
  almoravids: ['Yahya ibn Ibrahim', 'يحيى بن إبراهيم', 990, 1035, ['pious', 'warlike'], 60, h('Yahya ibn Umar', 'يحيى بن عمر', 1005)],
  hammadids: ['al-Qa’id ibn Hammad', 'القائد بن حماد', 995, 1028, ['just', 'diplomatic'], 62, h('Muhsin ibn al-Qa’id', 'محسن بن القائد', 1020)],
  ceuta: ['Suqut al-Barghawati', 'سقوت البرغواطي', 990, 1026, ['cruel', 'warlike'], 52, null],
  tariq: ['Tariq ibn Ziyad', 'طارق بن زياد', 670, 711, ['warlike', 'charismatic', 'pious'], 72, null],
  visigoths: ['Roderic', 'لذريق', 680, 710, ['warlike', 'cruel', 'greedy'], 42, null],
  holdouts: ['Pelayo', 'بلاي', 685, 718, ['warlike', 'pious'], 58, h('Favila', 'فافيلا', 710)],
  ifriqiya: ['Musa ibn Nusayr', 'موسى بن نصير', 640, 698, ['warlike', 'diplomatic', 'charismatic'], 76, h('Abd al-Aziz ibn Musa', 'عبد العزيز بن موسى', 680)],
  umayyad: ['Abd al-Rahman al-Dakhil', 'عبد الرحمن الداخل', 731, 756, ['charismatic', 'warlike', 'diplomatic'], 70, h('Hisham ibn Abd al-Rahman', 'هشام بن عبد الرحمن', 757)],
  fihri: ['Yusuf al-Fihri', 'يوسف الفهري', 711, 747, ['diplomatic', 'cruel'], 52, h('al-Sumayl ibn Hatim', 'الصميل بن حاتم', 700)],
  uppermarch: ['Sulayman ibn Yaqzan al-Kalbi', 'سليمان بن يقظان الكلبي', 720, 756, ['warlike', 'cruel'], 50, null],
  asturias: ['Alfonso I', 'ألفونسو الأول', 693, 739, ['warlike', 'pious'], 68, h('Fruela I', 'فرويلا الأول', 722)],
  franks: ['Pepin the Short', 'بيبان القصير', 714, 751, ['warlike', 'just', 'charismatic'], 72, h('Charlemagne', 'شارلمان', 748)],
  maghreb138: ['Abd al-Rahman ibn Habib', 'عبد الرحمن بن حبيب', 700, 745, ['warlike', 'greedy'], 48, null],
  abbasidrebels: ['Al-Ala ibn Mughith', 'العلاء بن مغيث', 720, 763, ['pious', 'warlike'], 45, null],
  emirate300: ['Abd al-Rahman III al-Nasir', 'عبد الرحمن الثالث الناصر', 891, 912, ['charismatic', 'diplomatic', 'just'], 78, null],
  bobastro: ['Umar ibn Hafsun', 'عمر بن حفصون', 850, 880, ['warlike', 'charismatic', 'cruel'], 55, h('Ja‘far ibn Umar', 'جعفر بن عمر', 875)],
  fatimids: ['Ubayd Allah al-Mahdi', 'عبيد الله المهدي', 873, 909, ['pious', 'charismatic', 'diplomatic'], 80, h('Muhammad al-Qa’im', 'محمد القائم', 893)],
  caliphate366: ['Hisham II al-Mu’ayyad', 'هشام الثاني المؤيد', 964, 976, ['pious', 'diplomatic'], 55, null],
  medinaceli: ['Ghalib al-Nasiri', 'غالب الناصري', 900, 950, ['warlike', 'just', 'charismatic'], 72, null],
  maghreb366: ['Buluggin ibn Ziri', 'بلقين بن زيري', 935, 972, ['warlike', 'diplomatic'], 65, h('Al-Mansur ibn Buluggin', 'المنصور بن بلقين', 955)],
};

const RULERS_1086: Record<string, RulerSeed> = {
  seville: ['al-Mu‘tamid ibn Abbad', 'المعتمد بن عباد', 1040, 1069, ['scholarly', 'diplomatic', 'charismatic'], 70, h('al-Rashid ibn al-Mu‘tamid', 'الرشيد بن المعتمد', 1065)],
  cordoba: ['Abd al-Malik ibn Jahwar', 'عبد الملك بن جهور', 1025, 1064, ['greedy', 'cruel'], 40, null],
  toledo: ['al-Qadir ibn Dhunnun', 'القادر بن ذي النون', 1045, 1075, ['cruel', 'greedy'], 38, null],
  zaragoza: ['al-Musta‘in II Ahmad ibn Hud', 'المستعين الثاني أحمد بن هود', 1045, 1085, ['warlike', 'diplomatic'], 62, h('Abd al-Malik Imad al-Dawla', 'عبد الملك عماد الدولة', 1070)],
  granada: ['Abd Allah ibn Buluggin', 'عبد الله بن بلقين', 1056, 1073, ['scholarly', 'cruel'], 58, h('Tamim ibn Buluggin', 'تميم بن بلقين', 1055)],
  badajoz: ['Umar al-Mutawakkil ibn al-Aftas', 'عمر المتوكل بن الأفطس', 1040, 1072, ['scholarly', 'just', 'diplomatic'], 64, h('al-Fadl ibn Umar', 'الفضل بن عمر', 1065)],
  valencia: ['Abu Bakr ibn Abd al-Aziz', 'أبو بكر بن عبد العزيز', 1040, 1085, ['diplomatic', 'just'], 52, null],
  almeria: ['Muhammad al-Mu‘tasim ibn Ma‘n', 'محمد المعتصم بن معن', 1030, 1051, ['scholarly', 'diplomatic', 'pious'], 68, h('Ahmad Mu‘izz al-Dawla', 'أحمد معز الدولة', 1060)],
  murcia: ['Abu Abd al-Rahman ibn Tahir', 'أبو عبد الرحمن بن طاهر', 1035, 1081, ['just', 'scholarly'], 52, null],
  malaga: ['Tamim ibn Buluggin', 'تميم بن بلقين', 1055, 1073, ['warlike', 'cruel'], 50, null],
  algeciras: ['Yazid al-Radi ibn al-Mu‘tamid', 'يزيد الراضي بن المعتمد', 1065, 1080, ['charismatic', 'diplomatic'], 50, null],
  silves: ['Muhammad ibn Muzayn', 'محمد بن مزين', 1040, 1060, ['just', 'diplomatic'], 48, null],
  denia: ['Iqbal al-Dawla ibn Mujahid', 'إقبال الدولة بن مجاهد', 1035, 1076, ['diplomatic', 'greedy'], 50, null],
  leon: ['Alfonso VI', 'ألفونسو السادس', 1040, 1065, ['warlike', 'charismatic', 'diplomatic'], 74, h('Urraca of León', 'أوراكا الليونية', 1081)],
  castile: ['Alfonso VI', 'ألفونسو السادس', 1040, 1072, ['warlike', 'charismatic', 'diplomatic'], 74, h('Urraca of León', 'أوراكا الليونية', 1081)],
  navarre: ['Sancho Ramírez', 'سانشو راميريز', 1042, 1076, ['warlike', 'pious'], 66, h('Pedro I', 'بيدرو الأول', 1068)],
  aragon: ['Sancho Ramírez', 'سانشو راميريز', 1042, 1063, ['warlike', 'pious'], 66, h('Pedro I', 'بيدرو الأول', 1068)],
  barcelona: ['Berenguer Ramon II', 'بيرينغير رامون الثاني', 1053, 1076, ['cruel', 'just'], 45, h('Ramon Berenguer III', 'رامون بيرينغير الثالث', 1082)],
  almoravids: ['Yusuf ibn Tashfin', 'يوسف بن تاشفين', 1009, 1061, ['pious', 'warlike', 'just'], 82, h('Ali ibn Yusuf', 'علي بن يوسف', 1083)],
  hammadids: ['al-Nasir ibn Alnas', 'الناصر بن علناس', 1035, 1062, ['diplomatic', 'scholarly'], 66, h('al-Mansur ibn al-Nasir', 'المنصور بن الناصر', 1065)],
  ceuta: ['Ibrahim ibn Suqut', 'إبراهيم بن سقوت', 1030, 1058, ['warlike', 'cruel'], 50, null],
  tariq: ['Tariq ibn Ziyad', 'طارق بن زياد', 670, 711, ['warlike', 'charismatic', 'pious'], 72, null],
  visigoths: ['Roderic', 'لذريق', 680, 710, ['warlike', 'cruel', 'greedy'], 42, null],
  holdouts: ['Pelayo', 'بلاي', 685, 718, ['warlike', 'pious'], 58, h('Favila', 'فافيلا', 710)],
  ifriqiya: ['Musa ibn Nusayr', 'موسى بن نصير', 640, 698, ['warlike', 'diplomatic', 'charismatic'], 76, h('Abd al-Aziz ibn Musa', 'عبد العزيز بن موسى', 680)],
  umayyad: ['Abd al-Rahman al-Dakhil', 'عبد الرحمن الداخل', 731, 756, ['charismatic', 'warlike', 'diplomatic'], 70, h('Hisham ibn Abd al-Rahman', 'هشام بن عبد الرحمن', 757)],
  fihri: ['Yusuf al-Fihri', 'يوسف الفهري', 711, 747, ['diplomatic', 'cruel'], 52, h('al-Sumayl ibn Hatim', 'الصميل بن حاتم', 700)],
  uppermarch: ['Sulayman ibn Yaqzan al-Kalbi', 'سليمان بن يقظان الكلبي', 720, 756, ['warlike', 'cruel'], 50, null],
  asturias: ['Alfonso I', 'ألفونسو الأول', 693, 739, ['warlike', 'pious'], 68, h('Fruela I', 'فرويلا الأول', 722)],
  franks: ['Pepin the Short', 'بيبان القصير', 714, 751, ['warlike', 'just', 'charismatic'], 72, h('Charlemagne', 'شارلمان', 748)],
  maghreb138: ['Abd al-Rahman ibn Habib', 'عبد الرحمن بن حبيب', 700, 745, ['warlike', 'greedy'], 48, null],
  abbasidrebels: ['Al-Ala ibn Mughith', 'العلاء بن مغيث', 720, 763, ['pious', 'warlike'], 45, null],
  emirate300: ['Abd al-Rahman III al-Nasir', 'عبد الرحمن الثالث الناصر', 891, 912, ['charismatic', 'diplomatic', 'just'], 78, null],
  bobastro: ['Umar ibn Hafsun', 'عمر بن حفصون', 850, 880, ['warlike', 'charismatic', 'cruel'], 55, h('Ja‘far ibn Umar', 'جعفر بن عمر', 875)],
  fatimids: ['Ubayd Allah al-Mahdi', 'عبيد الله المهدي', 873, 909, ['pious', 'charismatic', 'diplomatic'], 80, h('Muhammad al-Qa’im', 'محمد القائم', 893)],
  caliphate366: ['Hisham II al-Mu’ayyad', 'هشام الثاني المؤيد', 964, 976, ['pious', 'diplomatic'], 55, null],
  medinaceli: ['Ghalib al-Nasiri', 'غالب الناصري', 900, 950, ['warlike', 'just', 'charismatic'], 72, null],
  maghreb366: ['Buluggin ibn Ziri', 'بلقين بن زيري', 935, 972, ['warlike', 'diplomatic'], 65, h('Al-Mansur ibn Buluggin', 'المنصور بن بلقين', 955)],
};

const RULERS_92: Record<string, RulerSeed> = {
  ...RULERS_1031,
  tariq: ['Tariq ibn Ziyad', 'طارق بن زياد', 670, 711, ['warlike', 'charismatic', 'pious'], 72, null],
  visigoths: ['Roderic', 'لذريق', 680, 710, ['warlike', 'cruel', 'greedy'], 42, null],
  holdouts: ['Pelayo', 'بلاي', 685, 711, ['warlike', 'pious'], 58, h('Favila', 'فافيلا', 710)],
  ifriqiya: ['Musa ibn Nusayr', 'موسى بن نصير', 640, 698, ['warlike', 'diplomatic', 'charismatic'], 76, h('Abd al-Aziz ibn Musa', 'عبد العزيز بن موسى', 680)],
  seville: ['Visigothic Count of Seville', 'قومس إشبيلية القوطي', 670, 700, ['diplomatic', 'greedy'], 45, null],
  cordoba: ['Visigothic Count of Córdoba', 'قومس قرطبة القوطي', 670, 700, ['just', 'scholarly'], 48, null],
  toledo: ['Roderic', 'لذريق', 680, 710, ['warlike', 'cruel'], 42, null],
  granada: ['Visigothic Count of Elvira', 'قومس إلبيرة القوطي', 675, 700, ['cruel', 'greedy'], 40, null],
  murcia: ['Theodemir (Tudmir)', 'تدمير', 670, 700, ['diplomatic', 'just'], 55, null],
};

const RULERS_138: Record<string, RulerSeed> = { ...RULERS_1031 };

const RULERS_300: Record<string, RulerSeed> = {
  ...RULERS_1031,
  emirate300: ['Abd al-Rahman III al-Nasir', 'عبد الرحمن الثالث الناصر', 891, 912, ['charismatic', 'diplomatic', 'just'], 78, null],
  seville: ['Muhammad ibn Ibrahim ibn Hajjaj', 'محمد بن إبراهيم بن حجاج', 865, 899, ['diplomatic', 'greedy'], 55, h('Ahmad ibn Maslama', 'أحمد بن مسلمة', 880)],
  badajoz: ['Abd Allah ibn Muhammad ibn Marwan al-Jilliqi', 'عبد الله بن محمد بن مروان الجليقي', 860, 889, ['warlike', 'diplomatic'], 58, null],
  zaragoza: ['Muhammad al-Anqar al-Tujibi', 'محمد الأنقر التجيبي', 865, 890, ['warlike', 'just'], 60, null],
  bobastro: ['Umar ibn Hafsun', 'عمر بن حفصون', 850, 880, ['warlike', 'charismatic', 'cruel'], 55, h('Ja‘far ibn Umar', 'جعفر بن عمر', 875)],
  leon: ['Garcia I of Leon', 'غارسيا الأول الليوني', 871, 910, ['warlike', 'charismatic'], 62, h('Ordoño II', 'أردون الثاني', 873)],
  navarre: ['Sancho Garces I', 'سانشو غارسيس الأول', 860, 905, ['warlike', 'just'], 66, h('Garcia Sanchez I', 'غارسيا سانشيث الأول', 919)],
  fatimids: ['Ubayd Allah al-Mahdi', 'عبيد الله المهدي', 873, 909, ['pious', 'charismatic', 'diplomatic'], 80, h('Muhammad al-Qa’im', 'محمد القائم', 893)],
  barcelona: ['Wilfred II Borrell', 'ويلفريد الثاني بوريل', 874, 897, ['warlike', 'just'], 58, null],
};

const RULERS_366: Record<string, RulerSeed> = {
  ...RULERS_1031,
  caliphate366: ['Hisham II al-Mu’ayyad', 'هشام الثاني المؤيد', 964, 976, ['pious', 'diplomatic'], 55, null],
  medinaceli: ['Ghalib al-Nasiri', 'غالب الناصري', 900, 950, ['warlike', 'just', 'charismatic'], 72, null],
  zaragoza: ['Abd al-Rahman ibn Yahya al-Tujibi', 'عبد الرحمن بن يحيى التجيبي', 925, 960, ['warlike', 'diplomatic'], 60, null],
  leon: ['Ramiro III of Leon', 'راميرو الثالث الليوني', 961, 966, ['charismatic', 'pious'], 45, null],
  castile: ['Garcia Fernandez', 'غارسيا فرنانديث', 938, 970, ['warlike', 'just'], 68, h('Sancho Garcia', 'سانشو غارسيا', 965)],
  navarre: ['Sancho II Garces Abarca', 'سانشو الثاني غارسيس أباركا', 938, 970, ['warlike', 'just'], 70, h('Garcia Sanchez II', 'غارسيا سانشيث الثاني', 964)],
  barcelona: ['Borrell II', 'بوريل الثاني', 927, 947, ['diplomatic', 'just'], 62, h('Ramon Borrell', 'رامون بوريل', 972)],
  maghreb366: ['Buluggin ibn Ziri', 'بلقين بن زيري', 935, 972, ['warlike', 'diplomatic'], 65, h('Al-Mansur ibn Buluggin', 'المنصور بن بلقين', 955)],
};

export const STARTING_RULERS: Record<string, Record<string, RulerSeed>> = {
  '92ah': RULERS_92,
  '138ah': RULERS_138,
  '300ah': RULERS_300,
  '366ah': RULERS_366,
  'fall-of-caliphate': RULERS_1031,
  'eve-of-zallaqa': RULERS_1086,
};

/** Succession type per bookmark/faction; hereditary unless listed. */
const SUCCESSION_OVERRIDES: Record<string, Record<string, SuccessionType>> = {
  '92ah': { tariq: 'command_mandate', ifriqiya: 'command_mandate' },
  '138ah': { fihri: 'command_mandate', uppermarch: 'oligarchic_council' },
  'fall-of-caliphate': { cordoba: 'oligarchic_council' }, // Jahwarid council
  'eve-of-zallaqa': { cordoba: 'oligarchic_council' },
};
const TITLES: Record<SuccessionType, { en: string; ar: string }> = {
  hereditary: { en: 'Emir', ar: 'أمير' },
  command_mandate: { en: 'Commander (Wali)', ar: 'قائد (والٍ)' },
  oligarchic_council: { en: 'Council Leader', ar: 'رئيس المجلس' },
};

export function startingDynasties(bookmarkId: string, factionIds: string[]): Record<string, DynastyState> {
  const table = STARTING_RULERS[bookmarkId] ?? RULERS_1031;
  const out: Record<string, DynastyState> = {};
  for (const id of factionIds) {
    const seed = table[id];
    if (!seed) throw new Error(`No starting ruler for faction ${id} in bookmark ${bookmarkId}`);
    const [nameEn, nameAr, birthYear, accessionYear, traits, legitimacy, heir] = seed;
    const successionType = SUCCESSION_OVERRIDES[bookmarkId]?.[id] ?? 'hereditary';
    const def = FACTION_BY_ID.get(id);
    const title = def?.polityGroup === 'christian_kingdom'
      ? { en: 'King', ar: 'ملك' } : TITLES[successionType];
    out[id] = {
      ruler: {
        id: `${id}-ruler-start`, dynastyId: def?.dynastyEn ?? id, dynastyNameAr: def?.dynastyAr ?? id,
        nameEn, nameAr, titleEn: title.en, titleAr: title.ar,
        birthYear, accessionYear,
        birthYearHijri: hijriYearFromCE(birthYear),
        accessionYearHijri: hijriYearFromCE(accessionYear),
        traits: [...traits], legitimacy,
      },
      heir: heir ? { ...heir } : null,
      regencyUntilTick: 0,
      successionType,
    };
  }
  return out;
}
