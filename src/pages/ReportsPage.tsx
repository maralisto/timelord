import { Download } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { addMonths, endOfMonth, isValidISO, iso, parts, startOfMonth } from '../lib/dates';
import { buildAbsenceReport, buildProjectReport, buildTimesheet, buildVacationReport, type Report } from '../lib/pdf';
import { workYearOf } from '../lib/vacation';
import { useStore } from '../store';
import type { ISODate } from '../types';
import { Field, PageHead } from '../ui';

type ReportType = 'timesheet' | 'project' | 'vacation' | 'absence';

const TYPES: { id: ReportType; label: string; desc: string }[] = [
  {
    id: 'timesheet',
    label: 'Arbeitszeitnachweis',
    desc: 'Alle Buchungen und Abwesenheiten mit Soll/Ist, Saldo und Projektsummen',
  },
  { id: 'project', label: 'Projektbericht', desc: 'Stunden je Projekt mit allen Einzelbuchungen' },
  { id: 'vacation', label: 'Urlaubskonto', desc: 'Anspruch, Verbrauch, Rest und Verjährung zum Stichtag' },
  { id: 'absence', label: 'Abwesenheiten', desc: 'Krankenstand, Urlaub und sonstige Abwesenheiten' },
];

export function ReportsPage() {
  const { ctx, data, today } = useStore();
  const [type, setType] = useState<ReportType>('timesheet');
  const [from, setFrom] = useState<ISODate>(() => startOfMonth(today));
  const [to, setTo] = useState<ISODate>(() => endOfMonth(today));
  const [asOf, setAsOf] = useState<ISODate>(today);
  const [projectId, setProjectId] = useState('all');

  const presets = useMemo(() => {
    const lastMonth = addMonths(startOfMonth(today), -1);
    const workYear = workYearOf(data.settings.entryDate, today);
    const year = parts(today).y;
    return [
      { label: 'Dieser Monat', from: startOfMonth(today), to: endOfMonth(today) },
      { label: 'Letzter Monat', from: lastMonth, to: endOfMonth(lastMonth) },
      { label: 'Laufendes Arbeitsjahr', from: workYear.start, to: workYear.end },
      { label: `Kalenderjahr ${year}`, from: iso(year, 1, 1), to: iso(year, 12, 31) },
    ];
  }, [today, data.settings.entryDate]);

  const usesRange = type !== 'vacation';
  const rangeValid = isValidISO(from) && isValidISO(to) && from <= to;
  const valid = usesRange ? rangeValid : isValidISO(asOf);

  const report = useMemo<Report | null>(() => {
    if (!valid) return null;
    switch (type) {
      case 'timesheet':
        return buildTimesheet(ctx, from, to);
      case 'project':
        return buildProjectReport(ctx, from, to, projectId);
      case 'vacation':
        return buildVacationReport(ctx, asOf);
      case 'absence':
        return buildAbsenceReport(ctx, from, to);
    }
  }, [ctx, type, from, to, asOf, projectId, valid]);

  // Vorschau: dasselbe PDF, das auch heruntergeladen wird.
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!report) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(report.doc.output('blob'));
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [report]);

  return (
    <>
      <PageHead title="Berichte" sub="Vorschau prüfen und als PDF speichern">
        <button className="btn btn-primary" disabled={!report} onClick={() => report?.doc.save(report.filename)}>
          <Download size={16} /> PDF herunterladen
        </button>
      </PageHead>

      <div className="report-layout">
        <section className="card report-controls">
          <div className="field">
            <span className="field-label">Bericht</span>
            <div className="choice-list">
              {TYPES.map((t) => (
                <label key={t.id} className={`choice${type === t.id ? ' selected' : ''}`}>
                  <input type="radio" name="report-type" checked={type === t.id} onChange={() => setType(t.id)} />
                  <span>
                    <strong>{t.label}</strong>
                    <span className="muted small">{t.desc}</span>
                  </span>
                </label>
              ))}
            </div>
          </div>

          {usesRange ? (
            <>
              <div className="field">
                <span className="field-label">Zeitraum</span>
                <div className="chips">
                  {presets.map((p) => (
                    <button
                      key={p.label}
                      className={`chip${from === p.from && to === p.to ? ' selected' : ''}`}
                      onClick={() => {
                        setFrom(p.from);
                        setTo(p.to);
                      }}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="form-grid">
                <Field label="Von">
                  <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
                </Field>
                <Field label="Bis" error={isValidISO(from) && isValidISO(to) && from > to ? 'Liegt vor dem Beginn.' : null}>
                  <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
                </Field>
              </div>
            </>
          ) : (
            <Field label="Stichtag" hint="Urlaub nach dem Stichtag gilt als geplant">
              <input type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} />
            </Field>
          )}

          {type === 'project' ? (
            <Field label="Projekt">
              <select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                <option value="all">Alle Projekte</option>
                {data.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.archived ? ' (archiviert)' : ''}
                  </option>
                ))}
              </select>
            </Field>
          ) : null}

          {report ? <p className="muted small">Dateiname: {report.filename}</p> : null}
          {!data.settings.employeeName ? (
            <p className="muted small">
              Tipp: Name und Arbeitgeber in den <a href="#/einstellungen">Einstellungen</a> eintragen – sie erscheinen
              dann im Kopf der Berichte.
            </p>
          ) : null}
        </section>

        <section className="card report-preview">
          {previewUrl ? (
            <iframe title="PDF-Vorschau" src={`${previewUrl}#toolbar=0&navpanes=0&view=FitH`} />
          ) : (
            <p className="muted pad">Bitte einen gültigen Zeitraum wählen.</p>
          )}
        </section>
      </div>
    </>
  );
}
