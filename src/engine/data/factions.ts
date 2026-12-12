export type FactionKind = 'taifa' | 'christian' | 'maghreb';
export type PolityGroup = 'andalusi_muslim' | 'maghreb_muslim' | 'christian_kingdom';
export interface FactionDef {
  id: string; nameEn: string; nameAr: string; dynastyEn: string; dynastyAr: string;
  color: string; kind: FactionKind; capital: string; treasury: number; prestige: number; aggression: number;
  /** Only Andalusi Muslim polities (Taifas + the 92 AH expedition) are playable;
   *  Christian kingdoms and Maghreb imperial powers are active AI-only forces. */
  polityGroup: PolityGroup;
  playable: boolean;
}
const f = (id: string, nameEn: string, nameAr: string, dynastyEn: string, dynastyAr: string, color: string, kind: FactionKind, capital: string, treasury: number, prestige: number, aggression: number): FactionDef => ({
  id, nameEn, nameAr, dynastyEn, dynastyAr, color, kind, capital, treasury, prestige, aggression,
  polityGroup: kind === 'taifa' ? 'andalusi_muslim' : kind === 'maghreb' ? 'maghreb_muslim' : 'christian_kingdom',
  playable: kind === 'taifa',
});

export const FACTIONS: FactionDef[] = [
  f('seville','Seville','إشبيلية','Abbadids','بنو عباد','#8c3b2e','taifa','seville',420,62,72),
  f('cordoba','Córdoba','قرطبة','Jahwarids','بنو جهور','#b5893c','taifa','cordoba',300,58,38),
  f('toledo','Toledo','طليطلة','Dhunnunids','بنو ذي النون','#5d6e8c','taifa','toledo',380,55,55),
  f('zaragoza','Zaragoza','سرقسطة','Tujibids / Hudids','بنو تجيب / بنو هود','#4f7a5a','taifa','zaragoza',360,56,60),
  f('granada','Granada','غرناطة','Zirids','بنو زيري','#6b4f8c','taifa','granada',320,54,58),
  f('badajoz','Badajoz','بطليوس','Aftasids','بنو الأفطس','#7a6a35','taifa','badajoz',300,52,50),
  f('valencia','Valencia','بلنسية','Amirids','العامريون','#3e7d86','taifa','valencia',340,50,48),
  f('almeria','Almería','المرية','Sumadihids','بنو صمادح','#a05a7a','taifa','almeria',300,50,44),
  f('murcia','Murcia','مرسية','Tahirids','بنو طاهر','#718c3e','taifa','murcia',240,44,46),
  f('malaga','Málaga','مالقة','Hammudids','بنو حمود','#94502e','taifa','malaga',260,48,52),
  f('algeciras','Algeciras','الجزيرة الخضراء','Hammudids','بنو حمود','#5a7a8c','taifa','algeciras',220,46,50),
  f('silves','Silves','شلب','Muzaynids','بنو مزين','#8c7a4f','taifa','silves',200,42,40),
  f('leon','León','ليون','León','ليون','#7d2e3e','christian','leon',380,64,68),
  f('castile','Castile','قشتالة','Castile','قشتالة','#93333f','christian','castile',420,66,80),
  f('navarre','Navarre','نافارا','Navarre','نافارا','#b04a3a','christian','navarre',260,55,62),
  f('aragon','Aragon','أراغون','Aragon','أراغون','#c08a2d','christian','aragon',260,55,70),
  f('barcelona','Barcelona','برشلونة','Counts of Barcelona','كونتات برشلونة','#a63d40','christian','catalonia',320,58,64),
  f('almoravids','Almoravids','المرابطون','Almoravids','المرابطون','#2e5e4e','maghreb','fez',520,70,78),
  f('hammadids','Hammadids','بنو حماد','Hammadids','بنو حماد','#476b5d','maghreb','algiers',360,56,54),
  f('denia','Denia & Balearics','دانية والبليار','Mujahidids','المجاهديون','#4f8c7a','taifa','balearics',280,52,56),
  f('ceuta','Ceuta','سبتة','Barghawata / Suqut','برغواطة / سقوت','#6e7f4f','maghreb','ceuta',240,48,52),
  // 92 AH / 711 CE factions (inactive in later bookmarks).
  f('tariq','Tariq ibn Ziyad’s Expedition','حملة طارق بن زياد','Conquest Expedition','حملة الفتح','#2e6e5e','taifa','algeciras',300,60,85),
  f('visigoths','Visigothic Kingdom of Toledo','مملكة القوط الغربيين بطليطلة','Visigoths','القوط الغربيون','#7a4a6e','christian','toledo',600,55,45),
  f('holdouts','Northern Mountain Holdouts','معاقل الجبال الشمالية','Asturias / Cantabria','أشتوريش / قنطبرية','#5e6e7a','christian','asturias',180,50,55),
  f('ifriqiya','Ifriqiya (Umayyad)','إفريقية (الأمويون)','Musa ibn Nusayr','موسى بن نصير','#476b5d','maghreb','fez',500,68,70),
  // 138 AH / 756 CE factions (inactive in other bookmarks).
  f('umayyad','Umayyad Claimants','المطالبون الأمويون','Abd al-Rahman al-Dakhil','عبد الرحمن الداخل','#3a6e4f','taifa','malaga',160,55,80),
  f('fihri','Governorate of Cordoba','ولاية قرطبة','Yusuf al-Fihri','يوسف الفهري','#8a6d3b','taifa','cordoba',650,60,45),
  f('uppermarch','Upper March (Ebro Lords)','الثغر الأعلى (سادة إبرة)','Zaragoza','سرقسطة','#5d7a8a','taifa','zaragoza',320,52,55),
  f('asturias','Kingdom of Asturias','مملكة أشتوريش','Alfonso I','ألفونسو الأول','#6e5a7a','christian','asturias',260,50,60),
  f('franks','Frankish / Pyrenean March','الثغر الفرنجي البريني','Carolingians','الكارولنجيون','#4a5e8a','christian','catalonia',420,58,60),
  f('maghreb138','Maghreb Berber Polities','قبائل المغرب البربرية','Berber Confederations','اتحادات البربر','#7a7a4a','maghreb','fez',380,50,50),
  f('abbasidrebels','Abbasid-Backed Rebels','ثوار مدعومون من العباسيين','Al-Ala ibn Mughith','العلاء بن مغيث','#333333','maghreb','silves',100,40,50),
  // 300 AH / 912 CE factions.
  f('emirate300','Emirate of Cordoba','إمارة قرطبة','Umayyads','بنو أمية','#2e6e4e','taifa','cordoba',350,72,70),
  { ...f('bobastro','Bobastro Rebellion (Banu Hafsun)','ثورة ببشتر (بنو حفصون)','Banu Hafsun','بنو حفصون','#6e3a2e','taifa','ronda',260,55,65),
    polityGroup: 'andalusi_muslim', playable: false },
  f('fatimids','Fatimid Caliphate','الخلافة الفاطمية','Fatimids','الفاطميون','#3a7a5e','maghreb','fez',650,75,72),
  // 366 AH / 976 CE factions.
  f('caliphate366','Caliphate of Cordoba','خلافة قرطبة','Umayyads / Regency Court','بنو أمية / بلاط الوصاية','#2e6e4e','taifa','cordoba',800,80,75),
  f('medinaceli','Middle March (Medinaceli)','الثغر الأوسط (مدينة سالم)','Ghalib al-Nasiri','غالب الناصري','#5d7a5a','taifa','madrid',380,65,68),
  f('maghreb366','Maghreb Zirids & Zanata','زيريو المغرب وزناتة','Zirids / Zanata','بنو زيري وزناتة','#476b5d','maghreb','fez',450,60,60),
];
export const FACTION_BY_ID: ReadonlyMap<string, FactionDef> = new Map(FACTIONS.map((x) => [x.id, x]));

export type CourtFactionKey = 'nobles' | 'berbers' | 'saqaliba' | 'ulema';
export interface Bookmark {
  id: string; nameEn: string; nameAr: string; descEn: string; descAr: string;
  startYearCE: number; startMonth: number; // 1-12
  owners: Record<string, string>;
  playable: string[];
  almoravidDecision: boolean;
  /** Era-accurate internal court groups, keyed by the engine's court slots. */
  courtFactions: Record<CourtFactionKey, { en: string; ar: string }>;
}
const TAIFA_COURT: Bookmark['courtFactions'] = {
  nobles: { en: 'Andalusi Nobles', ar: 'نبلاء الأندلس' },
  berbers: { en: 'Berber Commanders', ar: 'قادة البربر' },
  saqaliba: { en: 'Palace Guard (Saqaliba)', ar: 'حرس القصر (الصقالبة)' },
  ulema: { en: 'Religious Scholars (Ulema)', ar: 'العلماء (الفقهاء)' },
};
// 138 AH court slots: nobles=qays, ulema=yaman, saqaliba=mawali, berbers=berbers.
const DAKHIL_COURT: Bookmark['courtFactions'] = {
  nobles: { en: 'Qays / Mudar Arabs', ar: 'قيس ومضر' },
  berbers: { en: 'Andalusi Berbers', ar: 'القبائل البربرية' },
  saqaliba: { en: 'Umayyad Mawali & Syrian Junds', ar: 'موالي بني أمية والأجناد' },
  ulema: { en: 'Yamanite Arabs', ar: 'اليمنية' },
};
// 300 AH court slots: nobles=umayyad_arab, berbers=muwallad, saqaliba, ulema.
const NASIR_COURT: Bookmark['courtFactions'] = {
  nobles: { en: 'Quraysh & Arab Aristocracy', ar: 'الأرستقراطية العربية وقريش' },
  berbers: { en: 'Muwallad Landowners', ar: 'المولدون وأعيان الكور' },
  saqaliba: { en: 'Palace Guard / Saqaliba', ar: 'الصقالبة وحرس القصر' },
  ulema: { en: 'Maliki Jurists & Qadis', ar: 'الفقهاء والقضاة' },
};
// 366 AH court slots: nobles=amirid_chancery, saqaliba=saqaliba_palace,
// berbers=berber_mercenaries, ulema=frontier_army.
const MANSUR_COURT: Bookmark['courtFactions'] = {
  nobles: { en: "Amirid Chancery & Subh's Circle", ar: 'ديوان ابن أبي عامر وبطانة صبح' },
  berbers: { en: 'Zanata Berber Contingent', ar: 'الجند البربر والزناتيون' },
  saqaliba: { en: 'Palace Saqaliba Eunuchs', ar: 'فتيان الصقالبة في الزهراء' },
  ulema: { en: 'Traditional Frontier Commanders', ar: 'قادة الثغور والجيش النظامي' },
};
const FATH_COURT: Bookmark['courtFactions'] = {
  nobles: { en: 'Defected Visigothic Nobles', ar: 'نبلاء القوط المنشقون' },
  berbers: { en: 'Berber Forces', ar: 'القوات البربرية' },
  saqaliba: { en: 'Ifriqiyan Arab Jund', ar: 'جند العرب الإفريقي' },
  ulema: { en: 'Damascus Caliphate Mandate', ar: 'تفويض خلافة دمشق' },
};

// 1031 ownership for every province.
const owners1031: Record<string, string> = {
  galicia:'leon', asturias:'leon', leon:'leon', zamora:'leon', porto:'leon', salamanca:'leon',
  coimbra:'badajoz', castile:'castile', soria:'castile', segovia:'castile',
  navarre:'navarre', aragon:'aragon', catalonia:'barcelona',
  madrid:'toledo', guadalajara:'toledo', toledo:'toledo', cuenca:'toledo', chinchilla:'toledo',
  zaragoza:'zaragoza', lleida:'zaragoza', tortosa:'zaragoza', teruel:'zaragoza',
  plasencia:'badajoz', lisbon:'badajoz', badajoz:'badajoz', merida:'badajoz',
  valencia:'valencia', murcia:'murcia', jaen:'granada', granada:'granada',
  cordoba:'cordoba', seville:'seville', huelva:'seville', cadiz:'seville',
  silves:'silves', algeciras:'algeciras', ronda:'malaga', malaga:'malaga', almeria:'almeria',
  tangier:'ceuta', ceuta:'ceuta', rif:'ceuta', sale:'almoravids', meknes:'almoravids', fez:'almoravids',
  melilla:'hammadids', oujda:'hammadids', tlemcen:'hammadids', oran:'hammadids', algiers:'hammadids', bejaia:'hammadids', laghouat:'hammadids', balearics:'denia',
};
const owners1086: Record<string, string> = {
  ...owners1031,
  coimbra:'leon', salamanca:'leon', plasencia:'badajoz',
  toledo:'castile', madrid:'castile', guadalajara:'castile', cuenca:'castile', chinchilla:'valencia',
  cordoba:'seville', jaen:'seville', murcia:'seville', algeciras:'seville', cadiz:'seville', huelva:'seville',
  ronda:'seville', malaga:'granada', lisbon:'badajoz', merida:'badajoz',
  tangier:'almoravids', ceuta:'ceuta', rif:'almoravids', sale:'almoravids', meknes:'almoravids', fez:'almoravids',
  melilla:'almoravids', oujda:'almoravids', tlemcen:'almoravids', oran:'hammadids', algiers:'hammadids',
  tortosa:'zaragoza', lleida:'zaragoza',
};

const owners92: Record<string, string> = Object.fromEntries(
  Object.keys(owners1031).map((pid) => [pid, 'visigoths']),
);
Object.assign(owners92, {
  tangier: 'tariq', ceuta: 'tariq', algeciras: 'tariq',
  galicia: 'holdouts', asturias: 'holdouts', navarre: 'holdouts',
  rif: 'ifriqiya', sale: 'ifriqiya', meknes: 'ifriqiya', fez: 'ifriqiya',
  melilla: 'ifriqiya', oujda: 'ifriqiya', tlemcen: 'ifriqiya', oran: 'ifriqiya',
  algiers: 'ifriqiya', bejaia: 'ifriqiya', laghouat: 'ifriqiya',
});

const owners138: Record<string, string> = Object.fromEntries(
  Object.keys(owners1031).map((pid) => [pid, 'fihri']),
);
Object.assign(owners138, {
  malaga: 'umayyad', granada: 'umayyad', ronda: 'umayyad', algeciras: 'umayyad',
  zaragoza: 'uppermarch', huesca: 'uppermarch', lleida: 'uppermarch', tortosa: 'uppermarch',
  galicia: 'asturias', asturias: 'asturias',
  catalonia: 'franks',
  tangier: 'maghreb138', ceuta: 'maghreb138', rif: 'maghreb138', sale: 'maghreb138',
  meknes: 'maghreb138', fez: 'maghreb138', melilla: 'maghreb138', oujda: 'maghreb138',
  tlemcen: 'maghreb138', oran: 'maghreb138', algiers: 'maghreb138', bejaia: 'maghreb138',
  laghouat: 'maghreb138',
});

const owners300: Record<string, string> = Object.fromEntries(
  Object.keys(owners1031).map((pid) => [pid, 'emirate300']),
);
Object.assign(owners300, {
  // Emirate core: Cordoba & central Guadalquivir
  cordoba: 'emirate300', jaen: 'emirate300', granada: 'emirate300', almeria: 'emirate300',
  murcia: 'emirate300', valencia: 'emirate300', toledo: 'emirate300', madrid: 'emirate300',
  guadalajara: 'emirate300', cuenca: 'emirate300', chinchilla: 'emirate300', balearics: 'emirate300',
  // Autonomous Andalusi lordships (playable)
  seville: 'seville', huelva: 'seville', cadiz: 'seville', silves: 'seville',
  badajoz: 'badajoz', merida: 'badajoz', lisbon: 'badajoz', plasencia: 'badajoz', coimbra: 'badajoz',
  zaragoza: 'zaragoza', lleida: 'zaragoza', tortosa: 'zaragoza', teruel: 'zaragoza',
  // Bobastro rebellion (AI-only)
  ronda: 'bobastro', malaga: 'bobastro', algeciras: 'bobastro',
  // Christian kingdoms (AI-only)
  galicia: 'leon', asturias: 'leon', leon: 'leon', zamora: 'leon', porto: 'leon',
  salamanca: 'leon', castile: 'leon', soria: 'leon', segovia: 'leon',
  navarre: 'navarre', aragon: 'navarre', catalonia: 'barcelona',
  // Fatimid Maghreb coast (AI-only)
  tangier: 'fatimids', ceuta: 'fatimids', rif: 'fatimids', sale: 'fatimids', meknes: 'fatimids',
  fez: 'fatimids', melilla: 'fatimids', oujda: 'fatimids', tlemcen: 'fatimids', oran: 'fatimids',
  algiers: 'fatimids', bejaia: 'fatimids', laghouat: 'fatimids',
});

const owners366: Record<string, string> = Object.fromEntries(
  Object.keys(owners1031).map((pid) => [pid, 'caliphate366']),
);
Object.assign(owners366, {
  // Middle March (Ghalib) and Upper March (Banu Tujib), playable
  madrid: 'medinaceli', guadalajara: 'medinaceli', cuenca: 'medinaceli',
  zaragoza: 'zaragoza', lleida: 'zaragoza', tortosa: 'zaragoza', teruel: 'zaragoza',
  // Christian kingdoms (AI-only)
  galicia: 'leon', asturias: 'leon', leon: 'leon', zamora: 'leon', porto: 'leon', salamanca: 'leon',
  castile: 'castile', soria: 'castile', segovia: 'castile',
  navarre: 'navarre', aragon: 'navarre', catalonia: 'barcelona',
  // Maghreb Zirids & Zanata (AI-only)
  tangier: 'maghreb366', ceuta: 'maghreb366', rif: 'maghreb366', sale: 'maghreb366',
  meknes: 'maghreb366', fez: 'maghreb366', melilla: 'maghreb366', oujda: 'maghreb366',
  tlemcen: 'maghreb366', oran: 'maghreb366', algiers: 'maghreb366', bejaia: 'maghreb366',
  laghouat: 'maghreb366',
});

export const BOOKMARKS: Bookmark[] = [
  {
    id: '92ah', nameEn: '92 AH / 711 CE — Al-Fath: Crossing of Tariq', nameAr: '٩٢ هـ / ٧١١ م — الفتح: عبور طارق بن زياد',
    descEn: 'Tariq ibn Ziyad holds Tangier, Ceuta, and the Gibraltar bridgehead. Roderic’s Visigothic kingdom is vast but fractured — offer sulh capitulation pacts, or storm its fortresses. Musa ibn Nusayr will cross in 93 AH.',
    descAr: 'يمسك طارق بن زياد بطنجة وسبتة ورأس جسر جبل طارق. مملكة لذريق القوطية واسعة لكنها ممزقة — اعرض عهود الصلح أو اقتحم حصونها. وسيعبر موسى بن نصير في ٩٣ هـ.',
    startYearCE: 711, startMonth: 4, owners: owners92,
    playable: ['tariq'],
    almoravidDecision: false,
    courtFactions: FATH_COURT,
  },
  {
    id: '138ah', nameEn: '138 AH / 756 CE — Al-Dakhil: Rise of the Umayyad Emirate', nameAr: '١٣٨ هـ / ٧٥٦ م — الداخل: قيام الإمارة الأموية',
    descEn: 'Abd al-Rahman al-Dakhil, last Umayyad prince, lands at Almuñécar with a loyal retinue and little gold. Yusuf al-Fihri holds Cordoba amid Qays–Yaman tribal strife. Take Cordoba and proclaim the Emirate — but Baghdad will answer.',
    descAr: 'نزل عبد الرحمن الداخل، آخر أمراء بني أمية، بالمنكب مع حاشية وفية ومال قليل. يمسك يوسف الفهري بقرطبة وسط صراع قيس واليمنية. خذ قرطبة وأعلن الإمارة — لكن بغداد سترد.',
    startYearCE: 756, startMonth: 5, owners: owners138,
    playable: ['umayyad', 'fihri', 'uppermarch'],
    almoravidDecision: false,
    courtFactions: DAKHIL_COURT,
  },
  {
    id: '300ah', nameEn: '300 AH / 912 CE — Al-Nasir: Dawn of the Caliphate', nameAr: '٣٠٠ هـ / ٩١٢ م — الناصر: فجر الخلافة',
    descEn: 'Abd al-Rahman III inherits a shrunken Emirate: Cordoba and little more. Autonomous lords rule Seville, Badajoz, and Zaragoza; Umar ibn Hafsun defies you from Bobastro; the Fatimids watch across the Strait. Reunify Al-Andalus and proclaim the Caliphate.',
    descAr: 'ورث عبد الرحمن الثالث إمارة منكمشة: قرطبة وقليلاً غيرها. يحكم أمراء مستقلون إشبيلية وبطليوس وسرقسطة، ويتحداك عمر بن حفصون من ببشتر، ويراقب الفاطميون عبر المضيق. وحّد الأندلس وأعلن الخلافة.',
    startYearCE: 912, startMonth: 10, owners: owners300,
    playable: ['emirate300', 'seville', 'badajoz', 'zaragoza'],
    almoravidDecision: false,
    courtFactions: NASIR_COURT,
  },
  {
    id: '366ah', nameEn: '366 AH / 976 CE — Al-Mansur: Court of the Child Caliph', nameAr: '٣٦٦ هـ / ٩٧٦ م — المنصور: بلاط الخليفة الصبي',
    descEn: 'Al-Hakam II is dead and Hisham II is a child. Subh, al-Mushafi, and the rising Muhammad ibn Abi Amir struggle for the regency while Ghalib guards the Duero frontier. Dominate the court, launch the summer sawa’if, and become al-Mansur.',
    descAr: 'مات الحكم الثاني وهشام الثاني صبي. تتصارع صبح والمصحفي والصاعد محمد بن أبي عامر على الوصاية بينما يحرس غالب ثغر دويرة. سيطر على البلاط وشنّ الصوائف الصيفية وكن المنصور.',
    startYearCE: 976, startMonth: 10, owners: owners366,
    playable: ['caliphate366', 'medinaceli', 'zaragoza'],
    almoravidDecision: false,
    courtFactions: MANSUR_COURT,
  },
  {
    id: 'fall-of-caliphate', nameEn: '422 AH / 1031 CE — Fall of the Caliphate', nameAr: '٤٢٢ هـ / ١٠٣١ م — سقوط الخلافة',
    descEn: 'Córdoba has fallen. Every city is a kingdom, and every kingdom is prey.',
    descAr: 'سقطت قرطبة، فصارت كل مدينة مملكة، وكل مملكة فريسة.',
    startYearCE: 1031, startMonth: 11, owners: owners1031,
    playable: ['seville','cordoba','toledo','zaragoza','granada','badajoz','valencia','almeria','murcia','malaga','algeciras','silves','denia'],
    courtFactions: TAIFA_COURT,
    almoravidDecision: false,
  },
  {
    id: 'eve-of-zallaqa', nameEn: '479 AH / 1086 CE — Eve of Zallaqa', nameAr: '٤٧٩ هـ / ١٠٨٦ م — قبيل الزلاقة',
    descEn: 'Toledo has fallen to Alfonso VI. Pay the parias, fight alone — or call Yusuf ibn Tashfin across the Strait.',
    descAr: 'سقطت طليطلة بيد ألفونسو السادس. ادفع الجزية، أو قاتل وحيداً، أو استدعِ يوسف بن تاشفين عبر المضيق.',
    startYearCE: 1086, startMonth: 5, owners: owners1086,
    playable: ['seville','zaragoza','granada','badajoz','valencia','almeria','denia'],
    courtFactions: TAIFA_COURT,
    almoravidDecision: true,
  },
];
