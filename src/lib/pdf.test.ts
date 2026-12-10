import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { makeCtx } from './calc';
import { buildAbsenceReport, buildProjectReport, buildTimesheet, buildVacationReport, type Report } from './pdf';
import { absence, entry, makeData } from './testdata';

function sampleCtx() {
  const data = makeData(
    { employeeName: 'Max Mustermann', employer: 'Beispiel GmbH', trackingStart: '2026-10-01' },
    {
      projects: [
        { id: 'p1', name: 'Kundenportal', client: 'Kunde A', color: '#4f46e5', archived: false },
        { id: 'p2', name: 'Interne Wartung', client: '', color: '#0e9f6e', archived: false },
      ],
      entries: [
        entry('2026-10-01', '08:00', '12:00', 0, 'p1'),
        entry('2026-10-01', '12:30', '16:30', 0, 'p2'),
        entry('2026-10-02', '08:00', '17:00', 30, 'p1'),
        entry('2026-10-08', '08:00', '16:30', 30, 'p1'),
        entry('2026-10-22', '08:00', '12:00', 0, 'p2'),
        entry('2026-12-24', '08:00', '12:00', 0, 'p1'),
      ],
      absences: [
        absence('urlaub', '2026-10-15', '2026-10-16'),
        absence('krank', '2026-10-22', '2026-10-23'),
        absence('urlaub', '2026-12-28', '2027-01-01'),
        absence('dienstverhinderung', '2026-10-29'),
      ],
    },
  );
  data.entries[0].note = 'Übergabe, Größenänderung der Kacheln geprüft';
  return makeCtx(data);
}

function bytes(report: Report): Uint8Array {
  return new Uint8Array(report.doc.output('arraybuffer'));
}

describe('PDF-Berichte', () => {
  const ctx = sampleCtx();
  const reports: [string, () => Report][] = [
    ['Arbeitszeitnachweis', () => buildTimesheet(ctx, '2026-10-01', '2026-10-31')],
    ['Arbeitszeitnachweis Dezember', () => buildTimesheet(ctx, '2026-12-01', '2026-12-31')],
    ['Projektbericht', () => buildProjectReport(ctx, '2026-10-01', '2026-12-31', 'all')],
    ['Projektbericht einzeln', () => buildProjectReport(ctx, '2026-10-01', '2026-12-31', 'p2')],
    ['Urlaubskonto', () => buildVacationReport(ctx, '2026-11-13')],
    ['Abwesenheiten', () => buildAbsenceReport(ctx, '2026-10-01', '2026-12-31')],
    ['Leerer Zeitraum', () => buildTimesheet(ctx, '2026-11-09', '2026-11-11')],
    ['Leere Abwesenheiten', () => buildAbsenceReport(ctx, '2026-11-09', '2026-11-11')],
  ];

  for (const [name, build] of reports) {
    it(`erzeugt ${name}`, () => {
      const report = build();
      const data = bytes(report);
      expect(new TextDecoder('latin1').decode(data.slice(0, 5))).toBe('%PDF-');
      expect(data.length).toBeGreaterThan(3000);
      expect(report.filename).toMatch(/^TimeLord_.+\.pdf$/);
      // For visual inspection: TIMELORD_PDF_OUT=/path npx vitest run
      const out = process.env.TIMELORD_PDF_OUT;
      if (out) {
        mkdirSync(out, { recursive: true });
        writeFileSync(join(out, `${name.replace(/\s+/g, '_')}.pdf`), data);
      }
    });
  }
});
