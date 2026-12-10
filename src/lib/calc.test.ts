import { describe, expect, it } from 'vitest';
import { absenceStats, balanceAt, balanceDate, getDay, getDays, makeCtx, summarize } from './calc';
import { absence, entry, makeData } from './testdata';

describe('Tagesbewertung', () => {
  it('schreibt einen Feiertag am Arbeitstag voll gut', () => {
    const day = getDay(makeCtx(makeData()), '2025-05-01'); // Staatsfeiertag (public holiday), Thursday
    expect(day.plannedMin).toBe(480);
    expect(day.holiday?.name).toBe('Staatsfeiertag');
    expect(day.holidayCreditMin).toBe(480);
    expect(day.istMin - day.sollMin).toBe(0);
  });

  it('hat an Nicht-Arbeitstagen kein Soll', () => {
    const day = getDay(makeCtx(makeData()), '2026-11-11'); // Wednesday
    expect(day.plannedMin).toBe(0);
    expect(day.sollMin).toBe(0);
  });

  it('rechnet einen normalen 8-Stunden-Tag mit Pause', () => {
    const ctx = makeCtx(makeData({}, { entries: [entry('2026-11-12', '08:00', '16:30', 30)] }));
    const day = getDay(ctx, '2026-11-12');
    expect(day.workedMin).toBe(480);
    expect(day.istMin).toBe(480);
    expect(day.warnings).toEqual([]);
  });

  it('warnt bei mehr als 6 Stunden ohne Pause, nicht aber bei einer Lücke zwischen Buchungen', () => {
    const noBreak = makeCtx(makeData({}, { entries: [entry('2026-11-12', '08:00', '15:00')] }));
    expect(getDay(noBreak, '2026-11-12').warnings.join(' ')).toContain('Ruhepause');

    const gap = makeCtx(
      makeData({}, { entries: [entry('2026-11-12', '08:00', '12:00'), entry('2026-11-12', '12:30', '16:30')] }),
    );
    expect(getDay(gap, '2026-11-12').workedMin).toBe(480);
    expect(getDay(gap, '2026-11-12').warnings).toEqual([]);
  });

  it('schreibt Urlaub gut und zählt ganze bzw. halbe Urlaubstage', () => {
    const full = makeCtx(makeData({}, { absences: [absence('urlaub', '2026-11-09', '2026-11-15')] }));
    const week = summarize(getDays(full, '2026-11-09', '2026-11-15'));
    expect(week.vacationDays).toBe(2); // Thu + Fri only
    expect(week.vacationMin).toBe(960);
    expect(week.saldoMin).toBe(0);

    const half = makeCtx(makeData({}, { absences: [absence('urlaub', '2026-11-12', '2026-11-12', true)] }));
    const day = getDay(half, '2026-11-12');
    expect(day.vacationDays).toBe(0.5);
    expect(day.absenceCreditMin).toBe(240);
  });

  it('verbraucht an Feiertagen keinen Urlaub', () => {
    const ctx = makeCtx(makeData({}, { absences: [absence('urlaub', '2026-05-14', '2026-05-15')] }));
    expect(getDay(ctx, '2026-05-14').vacationDays).toBe(0); // Ascension Day
    expect(getDay(ctx, '2026-05-15').vacationDays).toBe(1);
  });

  it('füllt bei Krankenstand den Tag auf das Soll auf', () => {
    const sickAllDay = makeCtx(makeData({}, { absences: [absence('krank', '2026-11-12')] }));
    expect(getDay(sickAllDay, '2026-11-12').absenceCreditMin).toBe(480);

    const wentHome = makeCtx(
      makeData({}, { absences: [absence('krank', '2026-11-12')], entries: [entry('2026-11-12', '08:00', '12:00')] }),
    );
    const day = getDay(wentHome, '2026-11-12');
    expect(day.workedMin).toBe(240);
    expect(day.absenceCreditMin).toBe(240);
    expect(day.istMin).toBe(480);
  });

  it('gibt bei Zeitausgleich keine Gutschrift', () => {
    const ctx = makeCtx(makeData({}, { absences: [absence('zeitausgleich', '2026-11-12')] }));
    const day = getDay(ctx, '2026-11-12');
    expect(day.istMin).toBe(0);
    expect(day.sollMin).toBe(480);
  });
});

describe('24.12. und 31.12. (IT-KV § 4 I Abs 3)', () => {
  it('beendet die Normalarbeitszeit um 12:00 und schreibt den Rest gut', () => {
    const day = getDay(makeCtx(makeData()), '2026-12-24'); // Thursday
    expect(day.shortDay).toBe(true);
    expect(day.sollMin).toBe(480);
    expect(day.kvCreditMin).toBe(240); // 08:00–12:00 to be worked, 4 h credited

    const lateStart = getDay(makeCtx(makeData({ regularStart: '09:00' })), '2026-12-31');
    expect(lateStart.kvCreditMin).toBe(300);
  });

  it('unterstützt ganztägig frei und normale Arbeitstage', () => {
    const free = getDay(makeCtx(makeData({ dec2431: 'free' })), '2026-12-24');
    expect(free.companyFree).toBe(true);
    expect(free.holidayCreditMin).toBe(480);

    const normal = getDay(makeCtx(makeData({ dec2431: 'normal' })), '2026-12-24');
    expect(normal.shortDay).toBe(false);
    expect(normal.istMin).toBe(0);
  });

  it('zählt Urlaub am 24.12. als ganzen Tag, auf Wunsch als halben', () => {
    const absences = [absence('urlaub', '2026-12-24')];
    const full = getDay(makeCtx(makeData({}, { absences })), '2026-12-24');
    expect(full.vacationDays).toBe(1);
    expect(full.istMin).toBe(480);

    const half = getDay(makeCtx(makeData({ shortDayVacationHalf: true }, { absences })), '2026-12-24');
    expect(half.vacationDays).toBe(0.5);
    expect(half.istMin).toBe(480);
  });
});

describe('Krankheit im Urlaub (§ 5 UrlG)', () => {
  const vacation = absence('urlaub', '2026-07-02', '2026-07-17'); // 3 weeks = 6 working days

  it('unterbricht den Urlaub bei mehr als drei Kalendertagen', () => {
    const sick = absence('krank', '2026-07-08', '2026-07-12'); // 5 calendar days, covers Thu + Fri
    const ctx = makeCtx(makeData({}, { absences: [vacation, sick] }));
    expect(getDay(ctx, '2026-07-09').absence?.type).toBe('krank');
    expect(getDay(ctx, '2026-07-09').vacationDays).toBe(0);
    expect(absenceStats(ctx, vacation).workdays).toBe(4);
    expect(absenceStats(ctx, sick).workdays).toBe(2);
  });

  it('lässt den Urlaub bei bis zu drei Kalendertagen weiterlaufen', () => {
    const sick = absence('krank', '2026-07-09', '2026-07-10');
    const ctx = makeCtx(makeData({}, { absences: [vacation, sick] }));
    expect(getDay(ctx, '2026-07-09').absence?.type).toBe('urlaub');
    expect(absenceStats(ctx, vacation).workdays).toBe(6);
  });
});

describe('Zeitsaldo', () => {
  const entries = [entry('2026-11-05', '08:00', '16:30', 30), entry('2026-11-06', '08:00', '17:30', 30)];

  it('summiert ab Erfassungsbeginn inklusive Übertrag', () => {
    const ctx = makeCtx(makeData({ trackingStart: '2026-11-01', openingBalanceMin: 120 }, { entries }));
    expect(balanceAt(ctx, '2026-11-08')).toBe(180); // +1 h on Friday, +2 h opening balance
    expect(balanceAt(ctx, '2026-11-12')).toBe(180 - 480); // Thursday without an entry
  });

  it('ignoriert das Soll vor Erfassungsbeginn', () => {
    const ctx = makeCtx(makeData({ trackingStart: '2026-11-06' }, { entries }));
    expect(getDay(ctx, '2026-11-05').sollMin).toBe(0);
    expect(balanceAt(ctx, '2026-11-08')).toBe(60);
  });

  it('zählt einen noch ungebuchten heutigen Arbeitstag nicht als Minus', () => {
    const ctx = makeCtx(makeData({ trackingStart: '2026-11-01' }, { entries }));
    expect(balanceDate(ctx, '2026-11-12')).toBe('2026-11-11');
    expect(balanceDate(ctx, '2026-11-06')).toBe('2026-11-06');
    expect(balanceDate(ctx, '2026-11-07')).toBe('2026-11-07');
  });
});
