import type { Character, CharacterRole, Discipline } from '../../characters';
import type { RulerTrait } from '../../dynasty';

export const DYNASTIES: Record<string, { en: string; ar: string }> = {
  umayyad: { en: 'Umayyads', ar: 'بنو أمية' },
  fihri: { en: 'Fihrids', ar: 'الفهريون' },
  abbadid: { en: 'Abbadids', ar: 'بنو عباد' },
  jahwarid: { en: 'Jahwarids', ar: 'بنو جهور' },
  zirid: { en: 'Zirids', ar: 'بنو زيري' },
  dhunnunid: { en: 'Dhunnunids', ar: 'بنو ذي النون' },
  aftasid: { en: 'Aftasids', ar: 'بنو الأفطس' },
  hudid: { en: 'Hudids', ar: 'بنو هود' },
  tujibid: { en: 'Tujibids', ar: 'بنو تجيب' },
  amirid: { en: 'Amirids', ar: 'العامريون' },
  sumadihid: { en: 'Sumadihids', ar: 'بنو صمادح' },
  muzaynid: { en: 'Muzaynids', ar: 'بنو مزين' },
  hammudid: { en: 'Hammudids', ar: 'بنو حمود' },
  almoravid: { en: 'Almoravids', ar: 'المرابطون' },
  visigoth: { en: 'Visigothic Royal House', ar: 'بيت القوط الملكي' },
  asturian: { en: 'Asturian Dynasty', ar: 'سلالة أشتوريش' },
  leonese: { en: 'Leonese Dynasty', ar: 'سلالة ليون' },
  carolingian: { en: 'Carolingians', ar: 'الكارولنجيون' },
};

interface SeedOpts {
  title?: [string, string];
  gender?: 'M' | 'F';
  death?: number;
  dynasty?: string;
  father?: string;
  mother?: string;
  spouses?: string[];
  role?: CharacterRole;
  martial?: number; statecraft?: number; learning?: number; loyalty?: number;
  traits?: RulerTrait[];
  discipline?: Discipline;
}

/** Compact historical character seed builder (Hijri birth year). */
export function mk(
  id: string, en: string, ar: string, birthYearHijri: number,
  factionId: string, locationProvinceId: string, opts: SeedOpts = {},
): Character {
  const character: Character = {
    id, name: { en, ar },
    gender: opts.gender ?? 'M',
    birthYearHijri,
    alive: true, isHistorical: true,
    spouseIds: opts.spouses ?? [],
    role: opts.role ?? 'family', factionId, locationProvinceId,
    martial: opts.martial ?? 5, statecraft: opts.statecraft ?? 5,
    learning: opts.learning ?? 5, loyalty: opts.loyalty ?? 70,
    traits: opts.traits ?? ['just'],
  };
  if (opts.title) character.title = { en: opts.title[0], ar: opts.title[1] };
  if (opts.death !== undefined) character.historicalDeathYearHijri = opts.death;
  if (opts.dynasty) character.dynastyId = opts.dynasty;
  if (opts.father) character.fatherId = opts.father;
  if (opts.mother) character.motherId = opts.mother;
  if (opts.discipline) character.discipline = opts.discipline;
  return character;
}
