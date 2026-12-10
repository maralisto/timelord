import type { ISODate } from '../types';
import { addDays, iso, parts } from './dates';

export interface Holiday {
  date: ISODate;
  name: string;
}

/** Easter Sunday by the Gregorian Easter algorithm (Meeus/Jones/Butcher). */
export function easterSunday(year: number): ISODate {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return iso(year, month, day);
}

const cache = new Map<number, Map<ISODate, Holiday>>();

/**
 * The 13 public holidays under § 7 para. 2 Arbeitsruhegesetz (Austrian Rest Periods Act).
 * Good Friday has not been a public holiday since 2019 ("personal holiday" = a vacation day).
 */
export function holidaysOfYear(year: number): Holiday[] {
  return [...yearMap(year).values()];
}

function yearMap(year: number): Map<ISODate, Holiday> {
  let map = cache.get(year);
  if (map) return map;
  const easter = easterSunday(year);
  const list: Holiday[] = [
    { date: iso(year, 1, 1), name: 'Neujahr' },
    { date: iso(year, 1, 6), name: 'Heilige Drei Könige' },
    { date: addDays(easter, 1), name: 'Ostermontag' },
    { date: iso(year, 5, 1), name: 'Staatsfeiertag' },
    { date: addDays(easter, 39), name: 'Christi Himmelfahrt' },
    { date: addDays(easter, 50), name: 'Pfingstmontag' },
    { date: addDays(easter, 60), name: 'Fronleichnam' },
    { date: iso(year, 8, 15), name: 'Mariä Himmelfahrt' },
    { date: iso(year, 10, 26), name: 'Nationalfeiertag' },
    { date: iso(year, 11, 1), name: 'Allerheiligen' },
    { date: iso(year, 12, 8), name: 'Mariä Empfängnis' },
    { date: iso(year, 12, 25), name: 'Christtag' },
    { date: iso(year, 12, 26), name: 'Stefanitag' },
  ].sort((x, y) => x.date.localeCompare(y.date));
  map = new Map(list.map((h) => [h.date, h]));
  cache.set(year, map);
  return map;
}

export function getHoliday(date: ISODate): Holiday | undefined {
  return yearMap(parts(date).y).get(date);
}

/** 24 Dec and 31 Dec: under IT-KV § 4 I para. 3, normal working time ends at 12:00. */
export function isDec2431(date: ISODate): boolean {
  return date.endsWith('-12-24') || date.endsWith('-12-31');
}
