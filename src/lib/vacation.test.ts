import { describe, expect, it } from 'vitest';
import type { Absence, Settings } from '../types';
import { makeCtx } from './calc';
import { absence, makeData } from './testdata';
import { computeVacationAccount, entitlementDays } from './vacation';

function account(asOf: string, settings: Partial<Settings> = {}, absences: Absence[] = []) {
  return computeVacationAccount(makeCtx(makeData(settings, { absences })), asOf);
}

describe('Urlaubsanspruch', () => {
  it('rechnet 5 Wochen auf die Arbeitstage pro Woche um', () => {
    const twoDays = makeData().settings;
    expect(entitlementDays(twoDays, 0)).toBe(10);
    expect(entitlementDays({ ...twoDays, weeklyMinutes: [462, 462, 462, 462, 462, 0, 0] }, 0)).toBe(25);
    expect(entitlementDays({ ...twoDays, weeklyMinutes: [480, 480, 480, 0, 0, 0, 0] }, 0)).toBe(15);
  });

  it('gewährt die sechste Woche nach 25 Dienstjahren', () => {
    const settings = { ...makeData().settings, creditedServiceYears: 24 };
    expect(entitlementDays(settings, 0)).toBe(10);
    expect(entitlementDays(settings, 1)).toBe(12);
  });

  it('berücksichtigt den Zusatzurlaub nach IT-KV § 12', () => {
    expect(entitlementDays({ ...makeData().settings, disabilityExtraLeave: true }, 0)).toBe(11);
  });
});

describe('Urlaubskonto bei Eintritt 1.5.2025, Do + Fr', () => {
  it('hat am 13.11.2026 zwei volle Jahresansprüche', () => {
    const acc = account('2026-11-13');
    expect(acc.years).toHaveLength(2);
    expect(acc.years[0]).toMatchObject({ start: '2025-05-01', end: '2026-04-30', expires: '2028-04-30' });
    expect(acc.years[1]).toMatchObject({ start: '2026-05-01', end: '2027-04-30', expires: '2029-04-30' });
    expect(acc.accruedTotal).toBe(20);
    expect(acc.remaining).toBe(20);
    expect(acc.dayMinutes).toBe(480);
    expect(acc.nextExpiry).toEqual({ date: '2028-04-30', days: 10, yearIndex: 0 });
  });

  it('lässt den neuen Anspruch mit Beginn des zweiten Arbeitsjahres entstehen', () => {
    expect(account('2026-04-30').remaining).toBe(10);
    expect(account('2026-05-01').remaining).toBe(20);
  });

  it('aliquotiert in den ersten sechs Monaten', () => {
    const july = account('2025-07-31'); // 92 of 365 days
    expect(july.years[0].aliquot).toBe(true);
    expect(july.remaining).toBeCloseTo((10 * 92) / 365, 6);
    expect(account('2025-10-31').years[0].aliquot).toBe(true);
    const november = account('2025-11-01');
    expect(november.years[0].aliquot).toBe(false);
    expect(november.remaining).toBe(10);
  });

  it('zählt nur Arbeitstage, die keine Feiertage sind', () => {
    const himmelfahrt = absence('urlaub', '2026-05-11', '2026-05-17');
    const acc = account('2026-11-13', {}, [himmelfahrt]);
    expect(acc.perAbsence[himmelfahrt.id]).toBe(1);
    expect(acc.remaining).toBe(19);
  });

  it('behandelt die Weihnachtswoche je nach 24.12./31.12.-Regel', () => {
    const xmas = () => absence('urlaub', '2026-12-24', '2027-01-01');
    const kv = xmas();
    expect(account('2027-01-31', {}, [kv]).perAbsence[kv.id]).toBe(2); // 24 Dec + 31 Dec
    const half = xmas();
    expect(account('2027-01-31', { shortDayVacationHalf: true }, [half]).perAbsence[half.id]).toBe(1);
    const free = xmas();
    expect(account('2027-01-31', { dec2431: 'free' }, [free]).perAbsence[free.id]).toBe(0);
  });

  it('trennt verbrauchten und geplanten Urlaub', () => {
    const past = absence('urlaub', '2026-08-06', '2026-08-07');
    const future = absence('urlaub', '2026-12-03', '2026-12-04');
    const acc = account('2026-11-13', {}, [past, future]);
    expect(acc.usedTotal).toBe(2);
    expect(acc.planned).toBe(2);
    expect(acc.remaining).toBe(18);
    expect(acc.remainingAfterPlanned).toBe(16);
  });

  it('verbraucht den ältesten Anspruch zuerst', () => {
    const acc = account('2026-11-13', { trackingStart: '2026-11-13', vacationUsedBeforeTracking: 12 });
    expect(acc.years[0].usedDays).toBe(10);
    expect(acc.years[1].usedDays).toBe(2);
    expect(acc.remaining).toBe(8);
    expect(acc.nextExpiry).toEqual({ date: '2029-04-30', days: 8, yearIndex: 1 });
  });

  it('lässt nicht verbrauchten Urlaub zwei Jahre nach Ende des Urlaubsjahres verjähren', () => {
    expect(account('2028-04-30').years[0].expiredDays).toBe(0);
    const acc = account('2028-05-01');
    expect(acc.years).toHaveLength(4);
    expect(acc.years[0].expiredDays).toBe(10);
    expect(acc.expiredTotal).toBe(10);
    expect(acc.remaining).toBe(30);
  });

  it('bucht Urlaub nach der Verjährung nicht mehr auf das alte Jahr', () => {
    const late = absence('urlaub', '2028-05-04'); // Thursday after the first year's entitlement has expired
    const acc = account('2028-06-01', {}, [late]);
    expect(acc.years[0].usedDays).toBe(0);
    expect(acc.years[0].expiredDays).toBe(10);
    expect(acc.years[1].usedDays).toBe(1);
  });

  it('weist einen Vorgriff als negativen Rest aus', () => {
    const acc = account('2026-11-13', { trackingStart: '2026-11-13', vacationUsedBeforeTracking: 25 });
    expect(acc.remaining).toBe(-5);
    expect(acc.years[1].remainingDays).toBe(-5);
  });

  it('ordnet geplanten Urlaub im nächsten Urlaubsjahr zuerst dem Altbestand zu', () => {
    const next = absence('urlaub', '2027-06-03', '2027-06-04'); // Vacation year 3 starts on 1 May 2027
    const acc = account('2026-11-13', {}, [next]);
    expect(acc.years).toHaveLength(3);
    expect(acc.years[0].plannedDays).toBe(2);
    expect(acc.years[2].started).toBe(false);
    expect(acc.remainingAfterPlanned).toBe(18);
  });
});
