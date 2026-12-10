import type { ISODate } from '../types';
import { parts, weekdayIdx } from './dates';

export const WD_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
export const WD_LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
export const MONTHS = [
  'Jänner',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember',
];

const pad = (n: number) => String(n).padStart(2, '0');

/** Minuten als 'h:mm'. Bewusst nur Zeichen, die auch die PDF-Standardschrift kennt. */
export function fmtHM(min: number): string {
  const rounded = Math.round(min);
  const abs = Math.abs(rounded);
  return `${rounded < 0 ? '-' : ''}${Math.floor(abs / 60)}:${pad(abs % 60)}`;
}

export function fmtSigned(min: number): string {
  const rounded = Math.round(min);
  if (rounded === 0) return '±0:00';
  return `${rounded > 0 ? '+' : ''}${fmtHM(rounded)}`;
}

/** Minuten als Dezimalstunden, z. B. '7,50'. */
export function fmtDec(min: number): string {
  return (min / 60).toFixed(2).replace('.', ',');
}

/** Tage mit höchstens zwei Nachkommastellen, z. B. '10', '9,5', '2,52'. */
export function fmtDays(days: number): string {
  const rounded = Math.round(days * 100) / 100;
  return String(rounded).replace('.', ',');
}

export function dayWord(days: number): string {
  return Math.abs(days - 1) < 1e-9 ? 'Tag' : 'Tage';
}

export function fmtDate(date: ISODate): string {
  const { y, m, d } = parts(date);
  return `${pad(d)}.${pad(m)}.${y}`;
}

export function fmtDateShort(date: ISODate): string {
  const { m, d } = parts(date);
  return `${pad(d)}.${pad(m)}.`;
}

export function fmtDateWd(date: ISODate): string {
  return `${WD_SHORT[weekdayIdx(date)]}, ${fmtDate(date)}`;
}

export function fmtRange(from: ISODate, to: ISODate): string {
  return from === to ? fmtDate(from) : `${fmtDate(from)} - ${fmtDate(to)}`;
}

export function monthLabel(y: number, m: number): string {
  return `${MONTHS[m - 1]} ${y}`;
}

/** Stunden-Eingabe ('8', '7,5', '7.5' oder '7:30') in Minuten; null bei ungültiger Eingabe. */
export function parseHours(input: string): number | null {
  const text = input.trim();
  if (text === '') return 0;
  const negative = text.startsWith('-');
  const body = negative ? text.slice(1) : text;
  let minutes: number;
  if (/^\d{1,3}:\d{1,2}$/.test(body)) {
    const [h, m] = body.split(':').map(Number);
    if (m > 59) return null;
    minutes = h * 60 + m;
  } else if (/^\d+([.,]\d+)?$/.test(body)) {
    minutes = Math.round(Number(body.replace(',', '.')) * 60);
  } else {
    return null;
  }
  return negative ? -minutes : minutes;
}
