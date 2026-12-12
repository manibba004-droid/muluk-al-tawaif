/**
 * Deterministic dual Hijri / Gregorian daily calendar (pure headless TS).
 * Gregorian: fixed 365-day year. Hijri: tabular Islamic calendar,
 * 30/29 alternating months, 30-year leap cycle (leap years add a day
 * to Dhu al-Hijja). Both synchronized day-for-day via totalDays.
 */
export const GREGORIAN_MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const HIJRI_LEAP_YEARS = new Set([2, 5, 7, 10, 13, 16, 18, 21, 24, 26, 29]);

export interface CalendarDate { year: number; month: number; day: number }

export const hijriMonthDays = (year: number, month: number): number =>
  month === 12
    ? (HIJRI_LEAP_YEARS.has(((year - 1) % 30) + 1) ? 30 : 29)
    : (month % 2 === 1 ? 30 : 29);
export const hijriYearDays = (year: number): number =>
  HIJRI_LEAP_YEARS.has(((year - 1) % 30) + 1) ? 355 : 354;

/** Gregorian date `totalDays` after (startYear, startMonth, 1). */
export function gregorianFromTotalDays(
  startYear: number, startMonth: number, totalDays: number,
): CalendarDate {
  let year = startYear, month = startMonth, remaining = totalDays;
  while (remaining >= 365) { remaining -= 365; year += 1; }
  while (remaining >= GREGORIAN_MONTH_DAYS[month - 1]!) {
    remaining -= GREGORIAN_MONTH_DAYS[month - 1]!;
    month += 1;
    if (month > 12) { month = 1; year += 1; }
  }
  return { year, month, day: remaining + 1 };
}

/** Days from Hijri epoch (1 Muharram 1 AH) to a tabular Hijri date. */
export function hijriToDayCount(date: CalendarDate): number {
  let days = 0;
  for (let y = 1; y < date.year; y++) days += hijriYearDays(y);
  for (let m = 1; m < date.month; m++) days += hijriMonthDays(date.year, m);
  return days + date.day - 1;
}

/** Tabular Hijri date for an absolute day count since 1 Muharram 1 AH. */
export function hijriFromDayCount(dayCount: number): CalendarDate {
  let year = 1, remaining = dayCount;
  while (remaining >= hijriYearDays(year)) { remaining -= hijriYearDays(year); year += 1; }
  let month = 1;
  while (remaining >= hijriMonthDays(year, month)) {
    remaining -= hijriMonthDays(year, month);
    month += 1;
  }
  return { year, month, day: remaining + 1 };
}

export const GREGORIAN_MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];
export const GREGORIAN_MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
export const HIJRI_MONTHS_EN = ['Muharram', 'Safar', 'Rabi I', 'Rabi II', 'Jumada I', 'Jumada II',
  'Rajab', 'Sha\'ban', 'Ramadan', 'Shawwal', 'Dhu al-Qa\'da', 'Dhu al-Hijja'];
export const HIJRI_MONTHS_AR = ['محرم', 'صفر', 'ربيع الأول', 'ربيع الثاني', 'جمادى الأولى',
  'جمادى الثانية', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];

export function formatGregorian(date: CalendarDate, lang: 'en' | 'ar'): string {
  return lang === 'ar'
    ? `${date.day} ${GREGORIAN_MONTHS_AR[date.month - 1]} ${date.year} م`
    : `${date.day} ${GREGORIAN_MONTHS_EN[date.month - 1]} ${date.year} CE`;
}
export function formatHijri(date: CalendarDate, lang: 'en' | 'ar'): string {
  return lang === 'ar'
    ? `${date.day} ${HIJRI_MONTHS_AR[date.month - 1]} ${date.year} هـ`
    : `${date.day} ${HIJRI_MONTHS_EN[date.month - 1]} ${date.year} AH`;
}
