import { jsPDF } from 'jspdf';
import autoTable, { type CellDef, type RowInput } from 'jspdf-autotable';
import type { Absence, ISODate, Project } from '../types';
import {
  ABSENCE_LABEL,
  absenceLength,
  absenceStats,
  balanceAt,
  entryMinutes,
  getDays,
  isFreeWorkday,
  summarize,
  type Ctx,
} from './calc';
import { todayISO } from './dates';
import {
  WD_SHORT,
  dayWord,
  fmtDate,
  fmtDays,
  fmtDec,
  fmtHM,
  fmtRange,
  fmtSigned,
} from './format';
import { computeVacationAccount, vacationYearLabel, workdaysPerWeek } from './vacation';

// Die PDF-Standardschrift (Helvetica, WinAnsi) kennt Umlaute, ß, § und ±, aber z. B. keinen
// Gedankenstrich. Texte in dieser Datei verwenden deshalb nur den einfachen Bindestrich.

type RGB = [number, number, number];
const MARGIN = 14;
const PAGE_W = 210;
const PAGE_H = 297;
const BRAND: RGB = [49, 46, 129];
const MUTED: RGB = [105, 112, 130];
const SOFT: RGB = [244, 245, 250];
const TONE: Record<string, RGB> = {
  feiertag: [180, 83, 9],
  urlaub: [4, 120, 87],
  krank: [190, 18, 60],
  sonst: [67, 56, 202],
  leer: [150, 156, 170],
};

export interface Report {
  doc: jsPDF;
  filename: string;
}

function newDoc(): jsPDF {
  return new jsPDF({ unit: 'mm', format: 'a4' });
}

function lastY(doc: jsPDF): number {
  return (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
}

function header(doc: jsPDF, ctx: Ctx, title: string, subtitle: string): number {
  const { settings } = ctx.data;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(25, 28, 40);
  doc.text(title, MARGIN, 18);
  doc.setFontSize(11);
  doc.setTextColor(...BRAND);
  doc.text('TimeLord', PAGE_W - MARGIN, 18, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  const people = [
    settings.employeeName && `Arbeitnehmer:in: ${settings.employeeName}`,
    settings.employer && `Arbeitgeber:in: ${settings.employer}`,
  ]
    .filter(Boolean)
    .join('   |   ');
  const lines = [
    subtitle,
    people,
    `Kollektivvertrag: IT-KV   |   Eintritt: ${fmtDate(settings.entryDate)}   |   Erstellt am ${fmtDate(todayISO())}`,
  ].filter(Boolean);
  lines.forEach((line, i) => doc.text(line, MARGIN, 24.5 + i * 4.6));
  const y = 24.5 + lines.length * 4.6 - 1.5;
  doc.setDrawColor(215, 218, 228);
  doc.line(MARGIN, y, PAGE_W - MARGIN, y);
  return y + 5;
}

/** Zwischenüberschrift; beginnt eine neue Seite, wenn darunter kein Platz mehr für Inhalt ist. */
function section(doc: jsPDF, text: string, y: number, need = 30): number {
  if (y + need > PAGE_H - 18) {
    doc.addPage();
    y = 20;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(25, 28, 40);
  doc.text(text, MARGIN, y);
  return y + 3;
}

function note(doc: jsPDF, lines: string[], y: number): number {
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  for (const line of lines) {
    const wrapped = doc.splitTextToSize(line, PAGE_W - 2 * MARGIN) as string[];
    if (y + wrapped.length * 3.6 > PAGE_H - 16) {
      doc.addPage();
      y = 20;
    }
    doc.text(wrapped, MARGIN, y);
    y += wrapped.length * 3.6 + 1;
  }
  return y;
}

function footer(doc: jsPDF) {
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text('Erstellt mit TimeLord', MARGIN, PAGE_H - 9);
    doc.text(`Seite ${i} von ${pages}`, PAGE_W - MARGIN, PAGE_H - 9, { align: 'right' });
  }
}

function table(doc: jsPDF, startY: number, head: string[], body: RowInput[], columnStyles: Record<number, object> = {}, foot?: RowInput[]) {
  // Kopf- und Fußzeilen übernehmen die Ausrichtung ihrer Spalte (autoTable macht das nur im Rumpf).
  const aligned = (row: RowInput): RowInput => {
    if (!Array.isArray(row)) return row;
    return row.map((value, i) => {
      const halign = (columnStyles[i] as { halign?: 'right' } | undefined)?.halign;
      if (!halign) return value;
      const def: CellDef = typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as CellDef) : { content: String(value ?? '') };
      return { ...def, styles: { ...def.styles, halign } };
    });
  };
  autoTable(doc, {
    startY,
    head: [aligned(head)],
    body,
    foot: foot?.map(aligned),
    showFoot: 'lastPage',
    margin: { left: MARGIN, right: MARGIN, bottom: 16 },
    styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 1.7, textColor: [35, 38, 50], lineColor: [226, 229, 238], lineWidth: 0.1 },
    headStyles: { fillColor: BRAND, textColor: 255, fontStyle: 'bold' },
    footStyles: { fillColor: SOFT, textColor: [25, 28, 40], fontStyle: 'bold' },
    columnStyles,
  });
}

const right = { halign: 'right' as const };

function cell(content: string, color?: RGB, extra: object = {}): CellDef {
  return { content, styles: { ...(color ? { textColor: color } : {}), ...extra } };
}

function projectName(projects: Project[], id: string): string {
  return projects.find((p) => p.id === id)?.name ?? '(gelöschtes Projekt)';
}

function absenceTitle(a: Absence): string {
  return ABSENCE_LABEL[a.type] + (a.type === 'urlaub' && a.halfDay ? ' (halber Tag)' : '');
}

function signatures(doc: jsPDF, y: number) {
  if (y + 30 > PAGE_H - 16) {
    doc.addPage();
    y = 20;
  }
  const lineY = y + 20;
  const half = (PAGE_W - 2 * MARGIN - 16) / 2;
  doc.setDrawColor(120, 126, 140);
  doc.line(MARGIN, lineY, MARGIN + half, lineY);
  doc.line(PAGE_W - MARGIN - half, lineY, PAGE_W - MARGIN, lineY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  doc.text('Datum, Unterschrift Arbeitnehmer:in', MARGIN, lineY + 4);
  doc.text('Datum, Unterschrift Arbeitgeber:in', PAGE_W - MARGIN - half, lineY + 4);
}

/** Arbeitszeitnachweis: jede Buchung und jede Abwesenheit, Soll/Ist, Projektsummen. */
export function buildTimesheet(ctx: Ctx, from: ISODate, to: ISODate): Report {
  const { projects, settings } = ctx.data;
  const doc = newDoc();
  let y = header(doc, ctx, 'Arbeitszeitnachweis', `Zeitraum: ${fmtRange(from, to)}`);

  const days = getDays(ctx, from, to);
  const body: RowInput[] = [];
  for (const d of days) {
    if (d.plannedMin === 0 && d.entries.length === 0) continue;
    if (!d.tracked && d.entries.length === 0 && (!d.absence || isFreeWorkday(d))) continue;
    const rows: CellDef[][] = [];
    const special = (label: string, creditMin: number, tone: RGB, remark = '') => {
      rows.push([
        cell(''),
        cell(''),
        cell(''),
        cell(d.tracked && creditMin > 0 ? fmtHM(creditMin) : '', tone, right),
        cell(label, tone, { fontStyle: 'bold' }),
        cell(remark, tone),
      ]);
    };
    for (const e of d.entries) {
      rows.push([
        cell(e.start),
        cell(e.end),
        cell(e.breakMin ? `${e.breakMin} min` : '', undefined, right),
        cell(fmtHM(entryMinutes(e)), undefined, right),
        cell(projectName(projects, e.projectId)),
        cell(e.note),
      ]);
    }
    if (d.plannedMin > 0) {
      if (d.holiday) special(`Feiertag: ${d.holiday.name}`, d.holidayCreditMin, TONE.feiertag);
      else if (d.companyFree) special('Betriebsfrei', d.holidayCreditMin, TONE.feiertag);
      else {
        if (d.shortDay) special('Arbeitsende 12:00 (IT-KV § 4)', d.kvCreditMin, TONE.feiertag);
        if (d.absence) {
          const tone = d.absence.type === 'urlaub' ? TONE.urlaub : d.absence.type === 'krank' ? TONE.krank : TONE.sonst;
          special(absenceTitle(d.absence), d.absenceCreditMin, tone, d.absence.note);
        }
      }
    }
    if (rows.length === 0) special('keine Buchung', 0, TONE.leer);
    rows.forEach((r, i) => {
      const dayTotal = d.tracked ? `${fmtHM(d.istMin)} / ${fmtHM(d.sollMin)}` : fmtHM(d.workedMin);
      body.push([
        cell(i === 0 ? fmtDate(d.date) : ''),
        cell(i === 0 ? WD_SHORT[d.weekday] : ''),
        ...r,
        cell(i === 0 ? dayTotal : '', undefined, right),
      ]);
    });
  }
  if (body.length === 0) {
    body.push([{ content: 'Keine Arbeitstage oder Buchungen im Zeitraum.', colSpan: 9, styles: { textColor: MUTED } }]);
  }

  table(doc, y, ['Datum', 'Tag', 'Beginn', 'Ende', 'Pause', 'Dauer', 'Projekt / Art', 'Anmerkung', 'Ist / Soll'], body, {
    0: { cellWidth: 18 },
    1: { cellWidth: 9 },
    2: { cellWidth: 15 },
    3: { cellWidth: 13 },
    4: { cellWidth: 14, ...right },
    5: { cellWidth: 13, ...right },
    6: { cellWidth: 47 },
    8: { cellWidth: 22, ...right },
  });
  y = lastY(doc) + 9;
  if (from < settings.trackingStart) {
    y = note(doc, [`Soll, Gutschriften und Saldo zählen ab dem Erfassungsbeginn am ${fmtDate(settings.trackingStart)}.`], y - 4) + 5;
  }

  const s = summarize(days);
  y = section(doc, 'Zusammenfassung', y, 40);
  const summaryRows: RowInput[] = [
    ['Soll-Arbeitszeit', fmtHM(s.sollMin), fmtDec(s.sollMin)],
    ['Geleistete Arbeitszeit', fmtHM(s.workedMin), fmtDec(s.workedMin)],
    ['Feiertage', fmtHM(s.holidayMin), fmtDec(s.holidayMin)],
  ];
  if (s.kvMin > 0) summaryRows.push(['24.12./31.12. ab 12:00 (IT-KV § 4)', fmtHM(s.kvMin), fmtDec(s.kvMin)]);
  summaryRows.push(
    [`Urlaub (${fmtDays(s.vacationDays)} ${dayWord(s.vacationDays)})`, fmtHM(s.vacationMin), fmtDec(s.vacationMin)],
    [`Krankenstand (${s.sickWorkdays} ${dayWord(s.sickWorkdays)})`, fmtHM(s.sickMin), fmtDec(s.sickMin)],
  );
  if (s.otherMin > 0) summaryRows.push(['Sonstige bezahlte Abwesenheit', fmtHM(s.otherMin), fmtDec(s.otherMin)]);
  summaryRows.push(['Ist gesamt', fmtHM(s.istMin), fmtDec(s.istMin)]);
  const foot: RowInput[] = [['Saldo im Zeitraum', fmtSigned(s.saldoMin), '']];
  if (to >= settings.trackingStart) foot.push([`Zeitsaldo kumuliert per ${fmtDate(to)}`, fmtSigned(balanceAt(ctx, to)), '']);
  table(doc, y, ['', 'Stunden (h:mm)', 'Stunden (dezimal)'], summaryRows, { 1: right, 2: right }, foot);
  y = lastY(doc) + 9;

  if (s.byProject.size > 0) {
    y = section(doc, 'Arbeitszeit nach Projekt', y, 30);
    const rows = [...s.byProject.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([id, min]): RowInput => {
        const p = projects.find((x) => x.id === id);
        return [
          p?.name ?? '(gelöschtes Projekt)',
          p?.client ?? '',
          fmtHM(min),
          fmtDec(min),
          `${Math.round((min / s.workedMin) * 100)} %`,
        ];
      });
    table(doc, y, ['Projekt', 'Kunde', 'Stunden (h:mm)', 'Stunden (dezimal)', 'Anteil'], rows, { 2: right, 3: right, 4: right }, [
      ['Summe', '', fmtHM(s.workedMin), fmtDec(s.workedMin), '100 %'],
    ]);
    y = lastY(doc) + 6;
  }

  signatures(doc, y);
  footer(doc);
  return { doc, filename: `TimeLord_Arbeitszeitnachweis_${from}_${to}.pdf` };
}

/** Projektbericht: Buchungen je Projekt mit Zwischensummen. */
export function buildProjectReport(ctx: Ctx, from: ISODate, to: ISODate, projectId: string | 'all'): Report {
  const { projects, entries } = ctx.data;
  const doc = newDoc();
  const scope = projectId === 'all' ? 'alle Projekte' : `Projekt: ${projectName(projects, projectId)}`;
  let y = header(doc, ctx, 'Projektbericht', `Zeitraum: ${fmtRange(from, to)}   |   ${scope}`);

  const relevant = entries
    .filter((e) => e.date >= from && e.date <= to && (projectId === 'all' || e.projectId === projectId))
    .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
  const byProject = new Map<string, typeof relevant>();
  for (const e of relevant) {
    const list = byProject.get(e.projectId);
    if (list) list.push(e);
    else byProject.set(e.projectId, [e]);
  }
  const totals = [...byProject.entries()]
    .map(([id, list]) => ({ id, list, min: list.reduce((sum, e) => sum + entryMinutes(e), 0) }))
    .sort((a, b) => b.min - a.min);
  const grand = totals.reduce((sum, t) => sum + t.min, 0);

  y = section(doc, 'Übersicht', y);
  if (totals.length === 0) {
    y = note(doc, ['Keine Buchungen im gewählten Zeitraum.'], y + 3);
  } else {
    table(
      doc,
      y,
      ['Projekt', 'Kunde', 'Buchungen', 'Stunden (h:mm)', 'Stunden (dezimal)', 'Anteil'],
      totals.map((t): RowInput => {
        const p = projects.find((x) => x.id === t.id);
        return [
          p?.name ?? '(gelöschtes Projekt)',
          p?.client ?? '',
          String(t.list.length),
          fmtHM(t.min),
          fmtDec(t.min),
          `${Math.round((t.min / grand) * 100)} %`,
        ];
      }),
      { 2: right, 3: right, 4: right, 5: right },
      [['Summe', '', String(relevant.length), fmtHM(grand), fmtDec(grand), '100 %']],
    );
    y = lastY(doc) + 9;

    for (const t of totals) {
      const p = projects.find((x) => x.id === t.id);
      y = section(doc, `${p?.name ?? '(gelöschtes Projekt)'}${p?.client ? ` - ${p.client}` : ''}`, y, 28);
      table(
        doc,
        y,
        ['Datum', 'Tag', 'Beginn', 'Ende', 'Pause', 'Dauer', 'Dezimal', 'Tätigkeit / Anmerkung'],
        t.list.map((e): RowInput => [
          fmtDate(e.date),
          WD_SHORT[getDays(ctx, e.date, e.date)[0].weekday],
          e.start,
          e.end,
          e.breakMin ? `${e.breakMin} min` : '',
          fmtHM(entryMinutes(e)),
          fmtDec(entryMinutes(e)),
          e.note,
        ]),
        { 0: { cellWidth: 20 }, 1: { cellWidth: 9 }, 2: { cellWidth: 14 }, 3: { cellWidth: 13 }, 4: { cellWidth: 14, ...right }, 5: { cellWidth: 14, ...right }, 6: { cellWidth: 16, ...right } },
        [['Summe', '', '', '', '', fmtHM(t.min), fmtDec(t.min), '']],
      );
      y = lastY(doc) + 9;
    }
  }

  footer(doc);
  const suffix = projectId === 'all' ? '' : `_${projectName(projects, projectId).replace(/[^\wäöüÄÖÜß-]+/g, '-')}`;
  return { doc, filename: `TimeLord_Projektbericht${suffix}_${from}_${to}.pdf` };
}

/** Urlaubskonto zum Stichtag mit allen Urlaubseinträgen. */
export function buildVacationReport(ctx: Ctx, asOf: ISODate): Report {
  const { settings, absences } = ctx.data;
  const doc = newDoc();
  const acc = computeVacationAccount(ctx, asOf);
  const hours = (days: number) => fmtHM(days * acc.dayMinutes);
  let y = header(doc, ctx, 'Urlaubskonto', `Stichtag: ${fmtDate(asOf)}   |   Urlaubsjahr = Arbeitsjahr (Beginn ${fmtDate(settings.entryDate).slice(0, 6)})`);

  y = section(doc, 'Stand', y);
  table(
    doc,
    y,
    ['', 'Arbeitstage', 'Stunden'],
    [
      ['Entstandener Anspruch', fmtDays(acc.accruedTotal), hours(acc.accruedTotal)],
      ['Verbraucht', fmtDays(acc.usedTotal), hours(acc.usedTotal)],
      ['Verjährt', fmtDays(acc.expiredTotal), hours(acc.expiredTotal)],
    ],
    { 1: right, 2: right },
    [
      [`Resturlaub per ${fmtDate(asOf)}`, fmtDays(acc.remaining), hours(acc.remaining)],
      ['Bereits geplant (nach dem Stichtag)', fmtDays(acc.planned), hours(acc.planned)],
      ['Noch frei verfügbar', fmtDays(acc.remainingAfterPlanned), hours(acc.remainingAfterPlanned)],
    ],
  );
  y = lastY(doc) + 9;

  y = section(doc, 'Urlaubsjahre', y);
  table(
    doc,
    y,
    ['Urlaubsjahr', 'Zeitraum', 'Anspruch', 'Verbraucht', 'Geplant', 'Verjährt', 'Rest', 'Verjährt mit'],
    acc.years.map((yr): RowInput => [
      vacationYearLabel(yr.start, yr.end) + (yr.started ? '' : ' (künftig)'),
      fmtRange(yr.start, yr.end),
      fmtDays(yr.started ? yr.accruedDays : yr.entitledDays) + (yr.aliquot ? ' (aliquot)' : ''),
      fmtDays(yr.usedDays),
      fmtDays(yr.plannedDays),
      fmtDays(yr.expiredDays),
      yr.started ? fmtDays(yr.remainingDays) : '-',
      fmtDate(yr.expires),
    ]),
    { 2: right, 3: right, 4: right, 5: right, 6: right },
  );
  y = lastY(doc) + 9;

  const vacations = absences.filter((a) => a.type === 'urlaub').sort((a, b) => a.from.localeCompare(b.from));
  y = section(doc, 'Urlaubseinträge', y);
  const rows: RowInput[] = vacations.map((a) => {
    const days = acc.perAbsence[a.id] ?? 0;
    const status = a.to <= asOf ? 'verbraucht' : a.from > asOf ? 'geplant' : 'laufend';
    return [fmtDate(a.from), fmtDate(a.to), String(absenceLength(a)), fmtDays(days), hours(days), status, a.note];
  });
  if (settings.vacationUsedBeforeTracking > 0) {
    const d = settings.vacationUsedBeforeTracking;
    rows.unshift(['', '', '', fmtDays(d), hours(d), 'verbraucht', `Pauschal vor Erfassungsbeginn (${fmtDate(settings.trackingStart)})`]);
  }
  if (rows.length === 0) {
    y = note(doc, ['Noch kein Urlaub eingetragen.'], y + 3) + 4;
  } else {
    table(doc, y, ['Von', 'Bis', 'Kalendertage', 'Urlaubstage', 'Stunden', 'Status', 'Anmerkung'], rows, {
      2: right,
      3: right,
      4: right,
    });
    y = lastY(doc) + 9;
  }

  const wd = workdaysPerWeek(settings);
  note(
    doc,
    [
      `Berechnungsgrundlage: ${acc.years[0]?.werktage ?? 30} Werktage Urlaub je Arbeitsjahr (§ 2 UrlG), umgerechnet auf ${wd} ${wd === 1 ? 'Arbeitstag' : 'Arbeitstage'} pro Woche. ` +
        'In den ersten sechs Monaten des ersten Arbeitsjahres entsteht der Anspruch aliquot, danach voll; ab dem zweiten Arbeitsjahr mit dessen Beginn.',
      'Urlaubstage sind nur Arbeitstage laut Wochenplan; gesetzliche Feiertage zählen nicht. Krankheit von mehr als drei Kalendertagen unterbricht den Urlaub (§ 5 UrlG).',
      'Der älteste Anspruch wird zuerst verbraucht. Urlaub verjährt zwei Jahre nach Ende des Urlaubsjahres, in dem er entstanden ist (§ 4 Abs 5 UrlG).',
    ],
    y,
  );

  footer(doc);
  return { doc, filename: `TimeLord_Urlaubskonto_${asOf}.pdf` };
}

/** Abwesenheiten (Krankenstand, Urlaub, sonstige) im Zeitraum. */
export function buildAbsenceReport(ctx: Ctx, from: ISODate, to: ISODate): Report {
  const { absences } = ctx.data;
  const doc = newDoc();
  let y = header(doc, ctx, 'Abwesenheiten', `Zeitraum: ${fmtRange(from, to)}`);

  const clip = (a: Absence): Absence => ({ ...a, from: a.from < from ? from : a.from, to: a.to > to ? to : a.to });
  const inRange = absences
    .filter((a) => a.from <= to && a.to >= from)
    .sort((a, b) => a.from.localeCompare(b.from));

  const totals = new Map<string, { count: number; calendar: number; workdays: number; min: number }>();
  const rows: RowInput[] = inRange.map((a) => {
    // Auswertung nur für den Teil der Abwesenheit, der im Zeitraum liegt.
    const part = clip(a);
    const stats = absenceStats(ctx, part);
    const t = totals.get(a.type) ?? { count: 0, calendar: 0, workdays: 0, min: 0 };
    t.count += 1;
    t.calendar += absenceLength(part);
    t.workdays += stats.workdays;
    t.min += stats.creditMin;
    totals.set(a.type, t);
    return [
      absenceTitle(a),
      fmtDate(a.from),
      fmtDate(a.to),
      String(absenceLength(part)),
      fmtDays(stats.workdays),
      fmtHM(stats.creditMin),
      a.note,
    ];
  });

  y = section(doc, 'Übersicht', y);
  if (totals.size === 0) {
    y = note(doc, ['Keine Abwesenheiten im gewählten Zeitraum.'], y + 3) + 4;
  } else {
    table(
      doc,
      y,
      ['Art', 'Anzahl', 'Kalendertage', 'Arbeitstage', 'Stunden'],
      [...totals.entries()].map(([type, t]): RowInput => [
        ABSENCE_LABEL[type as Absence['type']],
        String(t.count),
        String(t.calendar),
        fmtDays(t.workdays),
        fmtHM(t.min),
      ]),
      { 1: right, 2: right, 3: right, 4: right },
    );
    y = lastY(doc) + 9;

    y = section(doc, 'Einzelnachweis', y);
    table(doc, y, ['Art', 'Von', 'Bis', 'Kalendertage', 'Arbeitstage', 'Stunden', 'Anmerkung'], rows, {
      3: right,
      4: right,
      5: right,
    });
    y = lastY(doc) + 9;
  }

  const holidays = getDays(ctx, from, to).filter(isFreeWorkday);
  if (holidays.length > 0) {
    y = section(doc, 'Feiertage an Arbeitstagen', y);
    table(
      doc,
      y,
      ['Datum', 'Tag', 'Feiertag', 'Stunden'],
      holidays.map((d): RowInput => [
        fmtDate(d.date),
        WD_SHORT[d.weekday],
        d.holiday?.name ?? 'Betriebsfrei',
        d.tracked ? fmtHM(d.holidayCreditMin) : '',
      ]),
      { 3: right },
    );
    y = lastY(doc) + 6;
  }

  note(
    doc,
    [
      'Kalendertage und Arbeitstage beziehen sich auf den Teil der Abwesenheit im gewählten Zeitraum. Stunden werden ab dem Erfassungsbeginn gutgeschrieben.',
    ],
    y + 2,
  );
  footer(doc);
  return { doc, filename: `TimeLord_Abwesenheiten_${from}_${to}.pdf` };
}
