import type { Absence, AbsenceType, AppData, ISODate, TimeEntry } from '../types';
import { addDays, diffDays, eachDay, hmToMin, weekdayIdx } from './dates';
import { getHoliday, isDec2431, type Holiday } from './holidays';

export const ABSENCE_LABEL: Record<AbsenceType, string> = {
  urlaub: 'Urlaub',
  krank: 'Krankenstand',
  pflege: 'Pflegefreistellung',
  dienstverhinderung: 'Dienstverhinderung',
  zeitausgleich: 'Zeitausgleich',
};

/** Precedence when several absences overlap on one day. */
const PRIORITY: AbsenceType[] = ['krank', 'urlaub', 'pflege', 'dienstverhinderung', 'zeitausgleich'];

const NOON_MIN = 12 * 60;

export function entryMinutes(e: Pick<TimeEntry, 'start' | 'end' | 'breakMin'>): number {
  return Math.max(0, hmToMin(e.end) - hmToMin(e.start) - e.breakMin);
}

/** Length of an absence in calendar days. */
export function absenceLength(a: Pick<Absence, 'from' | 'to'>): number {
  return diffDays(a.from, a.to) + 1;
}

export interface DayInfo {
  date: ISODate;
  /** 0 = Monday … 6 = Sunday */
  weekday: number;
  /** Contractual working time per the weekly schedule (from the entry date), regardless of the tracking start. */
  plannedMin: number;
  /** Day is on or after the tracking start and counts towards target/balance. */
  tracked: boolean;
  holiday?: Holiday;
  /** 24 Dec / 31 Dec off all day ("betriebsfrei" setting). */
  companyFree: boolean;
  /** 24 Dec / 31 Dec with work ending at 12:00 per IT-KV. */
  shortDay: boolean;
  /** Effective absence on this day. */
  absence?: Absence;
  /** Other absences on this day that the effective one overrides. */
  shadowed: Absence[];
  entries: TimeEntry[];
  workedMin: number;
  holidayCreditMin: number;
  kvCreditMin: number;
  absenceCreditMin: number;
  sollMin: number;
  istMin: number;
  /** Vacation days used on this day (0, 0.5 or 1). */
  vacationDays: number;
  warnings: string[];
}

export interface Ctx {
  data: AppData;
  entriesByDate: Map<ISODate, TimeEntry[]>;
  cache: Map<ISODate, DayInfo>;
}

export function makeCtx(data: AppData): Ctx {
  const entriesByDate = new Map<ISODate, TimeEntry[]>();
  for (const e of data.entries) {
    const list = entriesByDate.get(e.date);
    if (list) list.push(e);
    else entriesByDate.set(e.date, [e]);
  }
  for (const list of entriesByDate.values()) list.sort((a, b) => a.start.localeCompare(b.start));
  return { data, entriesByDate, cache: new Map() };
}

function resolveAbsence(list: Absence[]): Absence | undefined {
  if (list.length <= 1) return list[0];
  const sick = list.find((a) => a.type === 'krank');
  const vacation = list.find((a) => a.type === 'urlaub');
  if (sick && vacation) {
    // § 5 UrlG: illness during vacation interrupts the vacation only if it lasts longer than
    // three calendar days. Otherwise the day remains a (used) vacation day.
    return absenceLength(sick) > 3 ? sick : vacation;
  }
  for (const type of PRIORITY) {
    const hit = list.find((a) => a.type === type);
    if (hit) return hit;
  }
  return list[0];
}

export function getDay(ctx: Ctx, date: ISODate): DayInfo {
  const cached = ctx.cache.get(date);
  if (cached) return cached;

  const { settings, absences } = ctx.data;
  const weekday = weekdayIdx(date);
  const plannedMin = date >= settings.entryDate ? (settings.weeklyMinutes[weekday] ?? 0) : 0;
  const tracked = date >= settings.trackingStart;
  const holiday = getHoliday(date);
  const dec = isDec2431(date);
  const companyFree = dec && settings.dec2431 === 'free';
  const free = !!holiday || companyFree;
  const shortDay = dec && settings.dec2431 === 'kv-noon' && plannedMin > 0 && !free;

  const entries = ctx.entriesByDate.get(date) ?? [];
  const workedMin = entries.reduce((sum, e) => sum + entryMinutes(e), 0);

  const covering = absences.filter((a) => a.from <= date && date <= a.to);
  const absence = resolveAbsence(covering);
  const shadowed = covering.filter((a) => a !== absence);

  let holidayCreditMin = 0;
  let kvCreditMin = 0;
  let absenceCreditMin = 0;
  let vacationDays = 0;

  if (plannedMin > 0) {
    if (free) {
      // Public holiday on a working day: full credit, no vacation used.
      holidayCreditMin = plannedMin;
    } else {
      if (shortDay) {
        const morning = Math.min(plannedMin, Math.max(0, NOON_MIN - hmToMin(settings.regularStart)));
        kvCreditMin = plannedMin - morning;
      }
      const toWork = plannedMin - kvCreditMin;
      switch (absence?.type) {
        case 'urlaub':
          if (shortDay) {
            vacationDays = absence.halfDay || settings.shortDayVacationHalf ? 0.5 : 1;
            absenceCreditMin = toWork;
          } else {
            vacationDays = absence.halfDay ? 0.5 : 1;
            absenceCreditMin = Math.round(toWork * vacationDays);
          }
          break;
        case 'krank':
        case 'pflege':
        case 'dienstverhinderung':
          // Fills the day up to the target (e.g. worked half a day, then sick).
          absenceCreditMin = Math.max(0, toWork - workedMin);
          break;
        default:
          break;
      }
    }
  }

  if (!tracked) {
    holidayCreditMin = 0;
    kvCreditMin = 0;
    absenceCreditMin = 0;
  }
  const sollMin = tracked ? plannedMin : 0;
  const istMin = workedMin + holidayCreditMin + kvCreditMin + absenceCreditMin;

  const info: DayInfo = {
    date,
    weekday,
    plannedMin,
    tracked,
    holiday,
    companyFree,
    shortDay,
    absence,
    shadowed,
    entries,
    workedMin,
    holidayCreditMin,
    kvCreditMin,
    absenceCreditMin,
    sollMin,
    istMin,
    vacationDays,
    warnings: buildWarnings(entries, workedMin, free && plannedMin > 0, absence, plannedMin),
  };
  ctx.cache.set(date, info);
  return info;
}

function buildWarnings(
  entries: TimeEntry[],
  workedMin: number,
  isFreeWorkday: boolean,
  absence: Absence | undefined,
  plannedMin: number,
): string[] {
  const warnings: string[] = [];
  if (entries.length === 0) return warnings;

  let breakMin = entries.reduce((sum, e) => sum + e.breakMin, 0);
  for (let i = 1; i < entries.length; i++) {
    breakMin += Math.max(0, hmToMin(entries[i].start) - hmToMin(entries[i - 1].end));
  }
  if (workedMin > 6 * 60 && breakMin < 30) {
    warnings.push('Mehr als 6 Stunden Arbeitszeit: mindestens 30 Minuten Ruhepause nötig (§ 11 AZG).');
  }
  if (workedMin > 12 * 60) {
    warnings.push('Tägliche Höchstarbeitszeit von 12 Stunden überschritten (§ 9 AZG).');
  } else if (workedMin > 10 * 60) {
    warnings.push('Über 10 Stunden: liegt über der täglichen Normalarbeitszeit laut IT-KV § 4 II.');
  }
  if (isFreeWorkday) warnings.push('Arbeitszeit an einem Feiertag bzw. freien Tag gebucht.');
  if (plannedMin > 0 && absence?.type === 'urlaub' && !absence.halfDay && !isFreeWorkday) {
    warnings.push('Arbeitszeit an einem ganzen Urlaubstag gebucht.');
  }
  return warnings;
}

export function getDays(ctx: Ctx, from: ISODate, to: ISODate): DayInfo[] {
  return eachDay(from, to).map((d) => getDay(ctx, d));
}

/** Working day that is dropped because of a public holiday or a company day off. */
export function isFreeWorkday(day: DayInfo): boolean {
  return day.plannedMin > 0 && (!!day.holiday || day.companyFree);
}

export interface Summary {
  sollMin: number;
  workedMin: number;
  holidayMin: number;
  kvMin: number;
  vacationMin: number;
  sickMin: number;
  otherMin: number;
  istMin: number;
  saldoMin: number;
  vacationDays: number;
  sickWorkdays: number;
  byProject: Map<string, number>;
}

export function summarize(days: DayInfo[]): Summary {
  const s: Summary = {
    sollMin: 0,
    workedMin: 0,
    holidayMin: 0,
    kvMin: 0,
    vacationMin: 0,
    sickMin: 0,
    otherMin: 0,
    istMin: 0,
    saldoMin: 0,
    vacationDays: 0,
    sickWorkdays: 0,
    byProject: new Map(),
  };
  for (const d of days) {
    s.sollMin += d.sollMin;
    s.workedMin += d.workedMin;
    s.holidayMin += d.holidayCreditMin;
    s.kvMin += d.kvCreditMin;
    s.istMin += d.istMin;
    s.vacationDays += d.vacationDays;
    const type = d.absence?.type;
    if (type === 'urlaub') s.vacationMin += d.absenceCreditMin;
    else if (type === 'krank') s.sickMin += d.absenceCreditMin;
    else s.otherMin += d.absenceCreditMin;
    if (type === 'krank' && d.plannedMin > 0 && !isFreeWorkday(d)) s.sickWorkdays += 1;
    for (const e of d.entries) {
      s.byProject.set(e.projectId, (s.byProject.get(e.projectId) ?? 0) + entryMinutes(e));
    }
  }
  s.saldoMin = s.istMin - s.sollMin;
  return s;
}

/** Cumulative time balance from the tracking start up to and including asOf. */
export function balanceAt(ctx: Ctx, asOf: ISODate): number {
  const { trackingStart, openingBalanceMin } = ctx.data.settings;
  let balance = openingBalanceMin;
  for (const d of eachDay(trackingStart, asOf)) {
    const day = getDay(ctx, d);
    balance += day.istMin - day.sollMin;
  }
  return balance;
}

/**
 * Reference date for "balance until today": a working day with nothing booked yet only
 * counts as a deficit from tomorrow on, otherwise the balance would show −8:00 every morning.
 */
export function balanceDate(ctx: Ctx, today: ISODate): ISODate {
  const day = getDay(ctx, today);
  return day.sollMin > 0 && day.istMin === 0 ? addDays(today, -1) : today;
}

/** Affected working days and credited minutes of an absence. */
export function absenceStats(ctx: Ctx, a: Absence): { workdays: number; creditMin: number } {
  let workdays = 0;
  let creditMin = 0;
  for (const d of eachDay(a.from, a.to)) {
    const day = getDay(ctx, d);
    if (day.absence?.id !== a.id || day.plannedMin === 0 || isFreeWorkday(day)) continue;
    workdays += a.type === 'urlaub' ? day.vacationDays : 1;
    creditMin += day.absenceCreditMin;
  }
  return { workdays, creditMin };
}
