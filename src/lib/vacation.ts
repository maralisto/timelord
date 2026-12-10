import type { ISODate, Settings } from '../types';
import { getDay, type Ctx } from './calc';
import { addDays, addMonths, addYears, diffDays, eachDay, parts } from './dates';

/*
 * Urlaubskonto nach dem Urlaubsgesetz (UrlG) und dem IT-KV:
 *
 * - § 2 Abs 1 UrlG: 30 Werktage (5 Wochen) je Arbeitsjahr, 36 Werktage (6 Wochen) nach
 *   Vollendung von 25 Dienstjahren. Werktage sind Mo–Sa; bei weniger Arbeitstagen pro
 *   Woche wird aliquot umgerechnet (2-Tage-Woche: 30 × 2/6 = 10 Arbeitstage).
 * - § 2 Abs 2 UrlG: In den ersten sechs Monaten des ersten Arbeitsjahres entsteht der
 *   Anspruch aliquot zur Dienstzeit, danach in voller Höhe; ab dem zweiten Arbeitsjahr
 *   mit Beginn des Arbeitsjahres.
 * - § 2 UrlG: Urlaubsjahr = Arbeitsjahr (ab Eintrittsdatum), sofern nichts anderes vereinbart ist.
 * - § 4 Abs 5 UrlG: Verjährung zwei Jahre nach Ende des Urlaubsjahres, in dem der
 *   Anspruch entstanden ist. Verbraucht wird immer der älteste offene Anspruch zuerst.
 * - § 5 UrlG: Krankheit über drei Kalendertage unterbricht den Urlaub (siehe calc.ts).
 * - IT-KV § 12: +3 Werktage Zusatzurlaub für begünstigte Behinderte.
 */

export interface VacationYear {
  index: number;
  start: ISODate;
  end: ISODate;
  /** Letzter Tag, an dem der Anspruch noch verbraucht werden kann. */
  expires: ISODate;
  werktage: number;
  /** Voller Jahresanspruch in Arbeitstagen. */
  entitledDays: number;
  /** Zum Stichtag entstandener Anspruch (im ersten Halbjahr aliquot). */
  accruedDays: number;
  usedDays: number;
  plannedDays: number;
  expiredDays: number;
  remainingDays: number;
  /** Urlaubsjahr hat zum Stichtag begonnen. */
  started: boolean;
  /** Stichtag liegt in den ersten sechs Monaten des ersten Arbeitsjahres. */
  aliquot: boolean;
}

export interface VacationAccount {
  asOf: ISODate;
  years: VacationYear[];
  /** Durchschnittliche Minuten je Urlaubstag (für die Stundenanzeige). */
  dayMinutes: number;
  accruedTotal: number;
  usedTotal: number;
  expiredTotal: number;
  /** Resturlaub zum Stichtag. */
  remaining: number;
  /** Bereits eingetragener Urlaub nach dem Stichtag. */
  planned: number;
  /** Resturlaub abzüglich des geplanten Urlaubs aus bereits entstandenen Ansprüchen. */
  remainingAfterPlanned: number;
  /** Urlaubstage je Urlaubseintrag. */
  perAbsence: Record<string, number>;
  /** Nächster drohender Verfall. */
  nextExpiry?: { date: ISODate; days: number; yearIndex: number };
}

export function workdaysPerWeek(settings: Settings): number {
  return settings.weeklyMinutes.filter((m) => m > 0).length;
}

export function werktageForYear(settings: Settings, index: number): number {
  const base = index + settings.creditedServiceYears >= 25 ? 36 : 30;
  return base + (settings.disabilityExtraLeave ? 3 : 0);
}

/** Jahresanspruch in Arbeitstagen für das Urlaubsjahr mit dem gegebenen Index (0 = erstes). */
export function entitlementDays(settings: Settings, index: number): number {
  return (werktageForYear(settings, index) * workdaysPerWeek(settings)) / 6;
}

/** Arbeitsjahr (= Urlaubsjahr), in dem das Datum liegt. Vor dem Eintritt: das erste. */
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

  // 1) Verbrauch sammeln: pauschaler Altverbrauch + jeder tatsächlich verbrauchte Urlaubstag.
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

  // 2) Urlaubsjahre bis zum Stichtag bzw. bis zum letzten eingetragenen Urlaub.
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

  // 3) Verbrauch dem ältesten noch nicht verjährten Anspruch zuordnen.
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
      // Kein Anspruch mehr offen: Vorgriff auf das Urlaubsjahr, in dem der Tag liegt.
      const current = [...years].reverse().find((y) => y.start <= ev.date) ?? years[0];
      book(current, rest, ev.date);
    }
  }

  // 4) Stand zum Stichtag.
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
