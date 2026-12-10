import type { ISODate, Settings } from '../types';
import { getDay, type Ctx } from './calc';
import { addDays, addMonths, addYears, diffDays, eachDay, parts } from './dates';

/*
 * Vacation account under the Austrian Urlaubsgesetz (UrlG, Annual Leave Act) and the IT-KV:
 *
 * - § 2 para. 1 UrlG: 30 Werktage (5 weeks) per year of service, 36 Werktage (6 weeks) after
 *   25 completed years of service. Werktage are Mon–Sat; with fewer working days per week
 *   the entitlement is converted pro rata (2-day week: 30 × 2/6 = 10 working days).
 * - § 2 para. 2 UrlG: in the first six months of the first year of service the entitlement
 *   accrues in proportion to the time served, after that in full; from the second year of
 *   service on, at the start of that year.
 * - § 2 UrlG: vacation year = year of service (from the entry date) unless agreed otherwise.
 * - § 4 para. 5 UrlG: an entitlement expires two years after the end of the vacation year in
 *   which it arose. The oldest open entitlement is always used up first.
 * - § 5 UrlG: illness of more than three calendar days interrupts the vacation (see calc.ts).
 * - IT-KV § 12: +3 Werktage of additional vacation for registered disabled employees
 *   (begünstigte Behinderte).
 */

export interface VacationYear {
  index: number;
  start: ISODate;
  end: ISODate;
  /** Last day on which the entitlement can still be used. */
  expires: ISODate;
  werktage: number;
  /** Full annual entitlement in working days. */
  entitledDays: number;
  /** Entitlement accrued as of the reference date (pro rata in the first half-year). */
  accruedDays: number;
  usedDays: number;
  plannedDays: number;
  expiredDays: number;
  remainingDays: number;
  /** Vacation year has started as of the reference date. */
  started: boolean;
  /** Reference date lies within the first six months of the first year of service. */
  aliquot: boolean;
}

export interface VacationAccount {
  asOf: ISODate;
  years: VacationYear[];
  /** Average minutes per vacation day (for the display in hours). */
  dayMinutes: number;
  accruedTotal: number;
  usedTotal: number;
  expiredTotal: number;
  /** Remaining vacation as of the reference date. */
  remaining: number;
  /** Vacation already entered for dates after the reference date. */
  planned: number;
  /** Remaining vacation minus planned vacation from entitlements that have already accrued. */
  remainingAfterPlanned: number;
  /** Vacation days per vacation entry. */
  perAbsence: Record<string, number>;
  /** Next upcoming expiry. */
  nextExpiry?: { date: ISODate; days: number; yearIndex: number };
}

export function workdaysPerWeek(settings: Settings): number {
  return settings.weeklyMinutes.filter((m) => m > 0).length;
}

export function werktageForYear(settings: Settings, index: number): number {
  const base = index + settings.creditedServiceYears >= 25 ? 36 : 30;
  return base + (settings.disabilityExtraLeave ? 3 : 0);
}

/** Annual entitlement in working days for the vacation year with the given index (0 = first). */
export function entitlementDays(settings: Settings, index: number): number {
  return (werktageForYear(settings, index) * workdaysPerWeek(settings)) / 6;
}

/** Year of service (= vacation year) that contains the date. Before the entry date: the first one. */
export function workYearOf(entryDate: ISODate, date: ISODate): { start: ISODate; end: ISODate } {
  let index = 0;
  while (index < 100 && addYears(entryDate, index + 1) <= date) index++;
  return { start: addYears(entryDate, index), end: addDays(addYears(entryDate, index + 1), -1) };
}

export function vacationYearLabel(start: ISODate, end: ISODate): string {
  const a = parts(start).y;
  const b = parts(end).y;
  return a === b ? String(a) : `${a}/${String(b).slice(2)}`;
}

const EPS = 1e-9;

export function computeVacationAccount(ctx: Ctx, asOf: ISODate): VacationAccount {
  const { settings, absences } = ctx.data;
  const entry = settings.entryDate;

  // 1) Collect usage: lump-sum earlier usage + every vacation day actually used.
  const events: { date: ISODate; amount: number }[] = [];
  if (settings.vacationUsedBeforeTracking > 0) {
    const dayBefore = addDays(settings.trackingStart, -1);
    events.push({ date: dayBefore < entry ? entry : dayBefore, amount: settings.vacationUsedBeforeTracking });
  }
  const perAbsence: Record<string, number> = {};
  for (const a of absences) {
    if (a.type !== 'urlaub') continue;
    perAbsence[a.id] = 0;
    for (const d of eachDay(a.from, a.to)) {
      const day = getDay(ctx, d);
      if (day.absence?.id === a.id && day.vacationDays > 0) {
        events.push({ date: d, amount: day.vacationDays });
        perAbsence[a.id] += day.vacationDays;
      }
    }
  }
  events.sort((x, y) => x.date.localeCompare(y.date));

  // 2) Vacation years up to the reference date or up to the last vacation entered.
  const horizon = events.reduce((max, e) => (e.date > max ? e.date : max), asOf);
  const years: (VacationYear & { allocated: number })[] = [];
  for (let i = 0; i < 100; i++) {
    const start = addYears(entry, i);
    if (i > 0 && start > horizon) break;
    const nextStart = addYears(entry, i + 1);
    years.push({
      index: i,
      start,
      end: addDays(nextStart, -1),
      expires: addDays(addYears(nextStart, 2), -1),
      werktage: werktageForYear(settings, i),
      entitledDays: entitlementDays(settings, i),
      accruedDays: 0,
      usedDays: 0,
      plannedDays: 0,
      expiredDays: 0,
      remainingDays: 0,
      started: start <= asOf,
      aliquot: false,
      allocated: 0,
    });
  }

  // 3) Assign usage to the oldest entitlement that has not yet expired.
  const book = (year: (typeof years)[number], amount: number, date: ISODate) => {
    year.allocated += amount;
    if (date <= asOf) year.usedDays += amount;
    else year.plannedDays += amount;
  };
  for (const ev of events) {
    let rest = ev.amount;
    for (const year of years) {
      if (rest <= EPS) break;
      if (year.start > ev.date || ev.date > year.expires) continue;
      const available = year.entitledDays - year.allocated;
      if (available <= EPS) continue;
      const take = Math.min(available, rest);
      book(year, take, ev.date);
      rest -= take;
    }
    if (rest > EPS) {
      // No open entitlement left: draw in advance on the vacation year that contains the day.
      const current = [...years].reverse().find((y) => y.start <= ev.date) ?? years[0];
      book(current, rest, ev.date);
    }
  }

  // 4) Status as of the reference date.
  const sixMonths = addMonths(entry, 6);
  for (const year of years) {
    if (!year.started) continue;
    if (year.index === 0 && asOf < sixMonths) {
      const yearLength = diffDays(year.start, year.end) + 1;
      year.aliquot = true;
      year.accruedDays = (year.entitledDays * (diffDays(year.start, asOf) + 1)) / yearLength;
    } else {
      year.accruedDays = year.entitledDays;
    }
    if (asOf > year.expires) year.expiredDays = Math.max(0, year.entitledDays - year.usedDays);
    year.remainingDays = year.accruedDays - year.usedDays - year.expiredDays;
  }

  const started = years.filter((y) => y.started);
  const sum = (list: VacationYear[], pick: (y: VacationYear) => number) => list.reduce((s, y) => s + pick(y), 0);
  const remaining = sum(started, (y) => y.remainingDays);
  const plannedFromStarted = sum(started, (y) => y.plannedDays);

  const expiring = started.find((y) => y.expires >= asOf && y.remainingDays - y.plannedDays > EPS);
  const workdays = workdaysPerWeek(settings);
  const weeklyTotal = settings.weeklyMinutes.reduce((s, m) => s + m, 0);

  return {
    asOf,
    years: years.map(({ allocated: _allocated, ...year }) => year),
    dayMinutes: workdays > 0 ? weeklyTotal / workdays : 0,
    accruedTotal: sum(started, (y) => y.accruedDays),
    usedTotal: sum(years, (y) => y.usedDays),
    expiredTotal: sum(started, (y) => y.expiredDays),
    remaining,
    planned: sum(years, (y) => y.plannedDays),
    remainingAfterPlanned: remaining - plannedFromStarted,
    perAbsence,
    nextExpiry: expiring
      ? { date: expiring.expires, days: expiring.remainingDays - expiring.plannedDays, yearIndex: expiring.index }
      : undefined,
  };
}
