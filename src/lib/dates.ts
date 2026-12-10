import type { ISODate } from '../types';

// Alle Datumsrechnungen laufen über UTC-Mitternacht, damit Sommerzeit-Umstellungen
// keine Tage verschieben.

const DAY_MS = 86_400_000;
const pad = (n: number) => String(n).padStart(2, '0');

/** Monat 1-basiert. */
export function iso(y: number, m: number, d: number): ISODate {
  return `${y}-${pad(m)}-${pad(d)}`;
}

export function parts(date: ISODate): { y: number; m: number; d: number } {
  const [y, m, d] = date.split('-').map(Number);
  return { y, m, d };
}

function toMs(date: ISODate): number {
  const { y, m, d } = parts(date);
  return Date.UTC(y, m - 1, d);
}

function fromMs(ms: number): ISODate {
  const dt = new Date(ms);
  return iso(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function isValidISO(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return fromMs(toMs(value)) === value;
}

export function addDays(date: ISODate, n: number): ISODate {
  return fromMs(toMs(date) + n * DAY_MS);
}

/** Anzahl Tage von a bis b (b − a). */
export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((toMs(b) - toMs(a)) / DAY_MS);
}

/** 0 = Montag … 6 = Sonntag. */
export function weekdayIdx(date: ISODate): number {
  return (new Date(toMs(date)).getUTCDay() + 6) % 7;
}

export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Monatsende wird geklemmt (31.1. + 1 Monat = 28./29.2.). */
export function addMonths(date: ISODate, n: number): ISODate {
  const { y, m, d } = parts(date);
  const total = y * 12 + (m - 1) + n;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  return iso(ny, nm, Math.min(d, daysInMonth(ny, nm)));
}

export function addYears(date: ISODate, n: number): ISODate {
  return addMonths(date, n * 12);
}

/** Alle Tage von from bis to inklusive; leer, wenn from > to. */
export function eachDay(from: ISODate, to: ISODate): ISODate[] {
  const out: ISODate[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export function startOfMonth(date: ISODate): ISODate {
  const { y, m } = parts(date);
  return iso(y, m, 1);
}

export function endOfMonth(date: ISODate): ISODate {
  const { y, m } = parts(date);
  return iso(y, m, daysInMonth(y, m));
}

/** Montag der Woche. */
export function startOfWeek(date: ISODate): ISODate {
  return addDays(date, -weekdayIdx(date));
}

/** Kalenderwoche nach ISO 8601. */
export function isoWeek(date: ISODate): number {
  const thursday = addDays(startOfWeek(date), 3);
  const jan1 = iso(parts(thursday).y, 1, 1);
  return Math.floor(diffDays(jan1, thursday) / 7) + 1;
}

/** Heutiges Datum in lokaler Zeit. */
export function todayISO(): ISODate {
  const now = new Date();
  return iso(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function hmToMin(hm: string): number {
  const [h, m] = hm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minToHM(min: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(min)));
  return `${pad(Math.floor(clamped / 60))}:${pad(clamped % 60)}`;
}
