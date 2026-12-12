/**
 * Deterministic Andalusi name generator (Kunya + Ism + Nasab + Nisba).
 * Pure seeded generation; zero React/DOM imports.
 */
import { randInt, type RngHolder } from './rng';

const ISM_M: [string, string][] = [
  ['Muhammad', 'محمد'], ['Ahmad', 'أحمد'], ['Yusuf', 'يوسف'], ['Ali', 'علي'],
  ['Ibrahim', 'إبراهيم'], ['Umar', 'عمر'], ['Yahya', 'يحيى'], ['Isma‘il', 'إسماعيل'],
  ['Sulayman', 'سليمان'], ['Abd Allah', 'عبد الله'], ['Hisham', 'هشام'], ['Ziyad', 'زياد'],
];
const ISM_F: [string, string][] = [
  ['Fatima', 'فاطمة'], ['Maryam', 'مريم'], ['Aisha', 'عائشة'], ['Zaynab', 'زينب'],
  ['Khadija', 'خديجة'], ['Hafsa', 'حفصة'], ['Layla', 'ليلى'], ['Safiyya', 'صفية'],
  ['Wallada', 'ولادة'], ['Subh', 'صبح'], ['Itimad', 'اعتماد'], ['Lubna', 'لبنى'],
  ['Qasmuna', 'قسمونة'], ['Zahra', 'الزهراء'], ['Tarub', 'طروب'], ['Muzna', 'مزنة'],
  ['Buthayna', 'بثينة'], ['Nazhun', 'نزهون'], ['Umm al-Kiram', 'أم الكرام'],
];
const KUNYA_M: [string, string][] = [
  ['Abu al-Qasim', 'أبو القاسم'], ['Abu al-Walid', 'أبو الوليد'], ['Abu Bakr', 'أبو بكر'],
  ['Abu al-Hasan', 'أبو الحسن'], ['Abu Marwan', 'أبو مروان'], ['Abu al-Abbas', 'أبو العباس'],
];
const NISBA: [string, string][] = [
  ['al-Andalusi', 'الأندلسي'], ['al-Qurtubi', 'القرطبي'], ['al-Ishbili', 'الإشبيلي'],
  ['al-Gharnati', 'الغرناطي'], ['al-Batalyawsi', 'البطليوسي'], ['al-Saraqusti', 'السرقسطي'],
  ['al-Tulaytuli', 'الطليطلي'], ['al-Balansi', 'البلنسي'],
];

export interface GeneratedName { en: string; ar: string }

/** Generate a bilingual Andalusi name; nasab from the father's ism when known. */
export function generateAndalusiName(
  rng: RngHolder, gender: 'M' | 'F', fatherNameEn?: string,
): GeneratedName {
  const pool = gender === 'M' ? ISM_M : ISM_F;
  const ism = pool[randInt(rng, 0, pool.length - 1)]!;
  const nisba = NISBA[randInt(rng, 0, NISBA.length - 1)]!;
  const father = fatherNameEn
    ? ISM_M.find(([en]) => fatherNameEn.includes(en)) ?? ISM_M[randInt(rng, 0, ISM_M.length - 1)]!
    : ISM_M[randInt(rng, 0, ISM_M.length - 1)]!;
  if (gender === 'F') {
    return {
      en: `${ism[0]} bint ${father[0]} ${nisba[0]}`,
      ar: `${ism[1]} بنت ${father[1]} ${nisba[1]}`,
    };
  }
  const kunya = KUNYA_M[randInt(rng, 0, KUNYA_M.length - 1)]!;
  return {
    en: `${kunya[0]} ${ism[0]} ibn ${father[0]} ${nisba[0]}`,
    ar: `${kunya[1]} ${ism[1]} بن ${father[1]} ${nisba[1]}`,
  };
}
