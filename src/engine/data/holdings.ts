/** Historically named holdings per province (curated + generated fallback). */
import type { HoldingType } from '../types';
import { PROVINCE_SEEDS } from './provinces';

export interface HoldingSeed {
  id: string; provinceId: string; type: HoldingType;
  nameEn: string; nameAr: string; dx: number; dy: number;
}

type Entry = [string, string, HoldingType];
const CURATED: Record<string, Entry[]> = {
  seville: [['Ishbiliya', 'إشبيلية', 'madina'], ['Carmona', 'قرمونة', 'hisn'],
    ['Niebla', 'لبلة', 'hisn'], ['Alcalá de Guadaíra', 'قلعة جابر', 'hisn'],
    ['Utrera', 'أتريرة', 'qarya']],
  cordoba: [['Qurtuba', 'قرطبة', 'madina'], ['Almodóvar', 'المدور', 'hisn'],
    ['Priego', 'باغو', 'hisn'], ['Lucena', 'أليسانة', 'qarya']],
  granada: [['Gharnata', 'غرناطة', 'madina'], ['Guadix', 'وادي آش', 'hisn'],
    ['Loja', 'لوشة', 'hisn'], ['Elvira', 'إلبيرة', 'qarya']],
  jaen: [['Jayyan', 'جيان', 'madina'], ['Baeza', 'بياسة', 'hisn'],
    ['Úbeda', 'أبدة', 'hisn'], ['Arjona', 'أرجونة', 'qarya']],
  toledo: [['Tulaytula', 'طليطلة', 'madina'], ['Talavera', 'طلبيرة', 'hisn'],
    ['Calatrava', 'قلعة رباح', 'hisn'], ['Guadalajara', 'وادي الحجارة', 'hisn']],
  valencia: [['Balansiya', 'بلنسية', 'madina'], ['Játiva', 'شاطبة', 'hisn'],
    ['Murviedro', 'مربيطر', 'hisn'], ['Alzira', 'جزيرة شقر', 'qarya']],
  zaragoza: [['Saraqusta', 'سرقسطة', 'madina'], ['Huesca', 'وشقة', 'hisn'],
    ['Tudela', 'تطيلة', 'hisn'], ['Calatayud', 'قلعة أيوب', 'hisn']],
  badajoz: [['Batalyaws', 'بطليوس', 'madina'], ['Mérida', 'ماردة', 'hisn'],
    ['Évora', 'يابرة', 'hisn'], ['Elvas', 'يلبش', 'qarya']],
  murcia: [['Mursiya', 'مرسية', 'madina'], ['Lorca', 'لورقة', 'hisn'],
    ['Orihuela', 'أوريولة', 'hisn'], ['Cartagena', 'قرطاجنة', 'mina']],
  malaga: [['Malaqa', 'مالقة', 'madina'], ['Antequera', 'أنتقيرة', 'hisn'],
    ['Archidona', 'أرشذونة', 'hisn'], ['Vélez', 'بلش', 'qarya']],
  almeria: [['al-Mariyya', 'المرية', 'madina'], ['Vera', 'بيرة', 'hisn'],
    ['Pechina', 'بجانة', 'qarya'], ['Adra', 'عذرة', 'mina']],
  ceuta: [['Sabta', 'سبتة', 'madina'], ['Tittawin', 'تطوان', 'hisn'],
    ['Qasr al-Saghir', 'القصر الصغير', 'mina']],
  tangier: [['Tanja', 'طنجة', 'madina'], ['Asila', 'أصيلة', 'mina'],
    ['Larache', 'العرائش', 'qarya']],
  ronda: [['Takurunna', 'تاكرنا', 'madina'], ['Setenil', 'شط نيل', 'hisn'],
    ['Olvera', 'ألبيرة', 'qarya']],
  silves: [['Shilb', 'شلب', 'madina'], ['Faro', 'فارو', 'mina'],
    ['Loulé', 'لولي', 'qarya']],
  leon: [['León', 'ليون', 'madina'], ['Astorga', 'أستورقة', 'hisn'],
    ['Benavente', 'بنافنت', 'qarya']],
  castile: [['Burgos', 'برغش', 'madina'], ['Soria', 'صوريا', 'hisn'],
    ['Sepúlveda', 'سبولبدة', 'qarya']],
  coimbra: [['Qulumriya', 'قلمريّة', 'madina'], ['Montemor', 'مونتيمور', 'hisn'],
    ['Aveiro', 'أفيرو', 'mina']],
  fez: [['Fas', 'فاس', 'madina'], ['Sefrou', 'صفرو', 'hisn'],
    ['Moulay Idris', 'مولاي إدريس', 'qarya']],
  tlemcen: [['Tilimsan', 'تلمسان', 'madina'], ['Nedroma', 'ندرومة', 'hisn'],
    ['Honaine', 'هنين', 'mina']],
};

const OFFSETS: [number, number][] = [
  [0, 0], [0.32, -0.18], [-0.3, 0.22], [0.18, 0.3], [-0.22, -0.28],
];

export const HOLDING_SEEDS: HoldingSeed[] = PROVINCE_SEEDS.flatMap((province) => {
  const curated = CURATED[province.id];
  const entries: Entry[] = curated ?? [
    [province.nameEn, province.nameAr, 'madina'],
    [`Hisn ${province.nameEn}`, `حصن ${province.nameAr}`, 'hisn'],
    [`Qarya ${province.nameEn}`, `قرية ${province.nameAr}`,
      province.terrain === 'coast' ? 'mina' : 'qarya'],
  ];
  return entries.map(([nameEn, nameAr, type], index) => ({
    id: `${province.id}-${index}`,
    provinceId: province.id,
    type, nameEn, nameAr,
    dx: OFFSETS[index]![0], dy: OFFSETS[index]![1],
  }));
});

export const HOLDING_BY_ID = new Map(HOLDING_SEEDS.map((h) => [h.id, h]));
export const holdingsOfProvince = (provinceId: string): HoldingSeed[] =>
  HOLDING_SEEDS.filter((h) => h.provinceId === provinceId);
