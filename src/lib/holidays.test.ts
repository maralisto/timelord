import { describe, expect, it } from 'vitest';
import { isoWeek, weekdayIdx } from './dates';
import { easterSunday, getHoliday, holidaysOfYear, isDec2431 } from './holidays';

describe('Österreichische Feiertage', () => {
  it('berechnet den Ostersonntag', () => {
    expect(easterSunday(2024)).toBe('2024-03-31');
    expect(easterSunday(2025)).toBe('2025-04-20');
    expect(easterSunday(2026)).toBe('2026-04-05');
    expect(easterSunday(2027)).toBe('2027-03-28');
  });

  it('liefert die 13 gesetzlichen Feiertage für 2026', () => {
    expect(holidaysOfYear(2026).map((h) => `${h.date} ${h.name}`)).toEqual([
      '2026-01-01 Neujahr',
      '2026-01-06 Heilige Drei Könige',
      '2026-04-06 Ostermontag',
      '2026-05-01 Staatsfeiertag',
      '2026-05-14 Christi Himmelfahrt',
      '2026-05-25 Pfingstmontag',
      '2026-06-04 Fronleichnam',
      '2026-08-15 Mariä Himmelfahrt',
      '2026-10-26 Nationalfeiertag',
      '2026-11-01 Allerheiligen',
      '2026-12-08 Mariä Empfängnis',
      '2026-12-25 Christtag',
      '2026-12-26 Stefanitag',
    ]);
  });

  it('kennt den Karfreitag nicht als Feiertag', () => {
    expect(getHoliday('2026-04-03')).toBeUndefined();
  });

  it('legt Christi Himmelfahrt und Fronleichnam immer auf einen Donnerstag', () => {
    for (let year = 2025; year <= 2040; year++) {
      const byName = new Map(holidaysOfYear(year).map((h) => [h.name, h.date]));
      expect(weekdayIdx(byName.get('Christi Himmelfahrt')!)).toBe(3);
      expect(weekdayIdx(byName.get('Fronleichnam')!)).toBe(3);
      expect(weekdayIdx(byName.get('Ostermontag')!)).toBe(0);
      expect(weekdayIdx(byName.get('Pfingstmontag')!)).toBe(0);
    }
  });

  it('erkennt 24.12. und 31.12.', () => {
    expect(isDec2431('2026-12-24')).toBe(true);
    expect(isDec2431('2026-12-31')).toBe(true);
    expect(isDec2431('2026-12-25')).toBe(false);
  });
});

describe('Datumshilfen', () => {
  it('bestimmt Wochentag und Kalenderwoche', () => {
    expect(weekdayIdx('2026-11-13')).toBe(4); // Freitag
    expect(weekdayIdx('2025-05-01')).toBe(3); // Donnerstag
    expect(isoWeek('2026-11-13')).toBe(46);
    expect(isoWeek('2026-01-01')).toBe(1);
    expect(isoWeek('2027-01-01')).toBe(53);
    expect(isoWeek('2025-12-29')).toBe(1);
  });
});
