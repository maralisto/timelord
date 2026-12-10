import { useMemo, useState } from 'react';
import { ABSENCE_LABEL, absenceStats, getDay, isFreeWorkday, makeCtx, type Ctx } from './lib/calc';
import { eachDay, hmToMin, isValidISO, minToHM } from './lib/dates';
import { uid } from './lib/defaults';
import { dayWord, fmtDate, fmtDateWd, fmtDays, fmtHM, fmtRange } from './lib/format';
import { computeVacationAccount } from './lib/vacation';
import { useStore } from './store';
import type { Absence, AbsenceType, ISODate, TimeEntry } from './types';
import { Field, Modal } from './ui';

// ---------------------------------------------------------------- Zeitbuchung

interface EntryForm {
  date: ISODate;
  start: string;
  end: string;
  breakMin: string;
  projectId: string;
  note: string;
}

/** Vorschlag für eine neue Buchung: schließt an die letzte an und füllt den Tag auf das Soll auf. */
function suggestEntry(ctx: Ctx, date: ISODate): EntryForm {
  const { settings, projects, entries } = ctx.data;
  const day = getDay(ctx, date);
  const last = day.entries[day.entries.length - 1];
  const startMin = last ? hmToMin(last.end) : hmToMin(settings.regularStart);
  const open = isFreeWorkday(day)
    ? 0
    : Math.max(0, day.plannedMin - day.kvCreditMin - day.absenceCreditMin - day.workedMin);
  const workMin = open > 0 ? open : 60;
  const breakMin = !last && workMin > 360 ? settings.defaultBreakMin : 0;

  const active = projects.filter((p) => !p.archived);
  const latest = entries.reduce<TimeEntry | undefined>(
    (best, e) => (!best || e.date + e.start > best.date + best.start ? e : best),
    undefined,
  );
  const projectId =
    latest && active.some((p) => p.id === latest.projectId) ? latest.projectId : (active[0]?.id ?? '');

  return {
    date,
    start: minToHM(startMin),
    end: minToHM(startMin + workMin + breakMin),
    breakMin: String(breakMin),
    projectId,
    note: '',
  };
}

export function EntryModal({ entry, date, onClose }: { entry?: TimeEntry; date?: ISODate; onClose: () => void }) {
  const { data, ctx, today, update } = useStore();
  const [form, setForm] = useState<EntryForm>(() =>
    entry
      ? {
          date: entry.date,
          start: entry.start,
          end: entry.end,
          breakMin: String(entry.breakMin),
          projectId: entry.projectId,
          note: entry.note,
        }
      : suggestEntry(ctx, date ?? today),
  );
  const [submitted, setSubmitted] = useState(false);
  const set = <K extends keyof EntryForm>(key: K, value: EntryForm[K]) => setForm((f) => ({ ...f, [key]: value }));

  const projects = data.projects.filter((p) => !p.archived || p.id === form.projectId);
  const breakMin = Number(form.breakMin || 0);
  const span = hmToMin(form.end) - hmToMin(form.start);
  const duration = form.start && form.end ? Math.max(0, span - (Number.isFinite(breakMin) ? breakMin : 0)) : 0;

  let error: string | null = null;
  if (!isValidISO(form.date)) error = 'Bitte ein gültiges Datum wählen.';
  else if (!form.start || !form.end) error = 'Bitte Beginn und Ende angeben.';
  else if (span <= 0) error = 'Das Ende muss nach dem Beginn liegen.';
  else if (!Number.isInteger(breakMin) || breakMin < 0) error = 'Die Pause muss eine ganze Zahl an Minuten sein.';
  else if (breakMin >= span) error = 'Die Pause ist länger als die Buchung.';
  else if (!form.projectId) error = 'Bitte ein Projekt wählen.';
  else {
    const clash = data.entries.find(
      (e) => e.id !== entry?.id && e.date === form.date && form.start < e.end && form.end > e.start,
    );
    if (clash) error = `Überschneidet sich mit der Buchung ${clash.start}-${clash.end}.`;
  }

  const day = isValidISO(form.date) ? getDay(ctx, form.date) : undefined;
  const dayHint = !day
    ? null
    : day.holiday
      ? `Feiertag: ${day.holiday.name}`
      : day.companyFree
        ? 'Betriebsfreier Tag'
        : day.absence
          ? `${ABSENCE_LABEL[day.absence.type]} eingetragen`
          : day.shortDay
            ? 'Normalarbeitszeit endet um 12:00 (IT-KV § 4)'
            : day.plannedMin === 0
              ? 'Kein Arbeitstag laut Wochenplan'
              : `Soll ${fmtHM(day.plannedMin)} h`;

  const save = () => {
    setSubmitted(true);
    if (error) return;
    const saved: TimeEntry = {
      id: entry?.id ?? uid(),
      date: form.date,
      start: form.start,
      end: form.end,
      breakMin,
      projectId: form.projectId,
      note: form.note.trim(),
    };
    update((d) => ({ ...d, entries: [...d.entries.filter((e) => e.id !== saved.id), saved] }));
    onClose();
  };

  return (
    <Modal
      title={entry ? 'Buchung bearbeiten' : 'Arbeitszeit buchen'}
      onClose={onClose}
      footer={
        <>
          <span className="modal-info">
            Dauer: <strong>{fmtHM(duration)} h</strong>
          </span>
          <button className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button className="btn btn-primary" onClick={save}>
            Speichern
          </button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Datum" hint={dayHint}>
          <input type="date" value={form.date} onChange={(e) => set('date', e.target.value)} />
        </Field>
        <Field label="Projekt" hint={projects.length === 0 ? 'Lege zuerst unter „Projekte“ ein Projekt an.' : undefined}>
          <select value={form.projectId} onChange={(e) => set('projectId', e.target.value)}>
            {form.projectId === '' ? <option value="">– wählen –</option> : null}
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.client ? ` (${p.client})` : ''}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Beginn">
          <input type="time" value={form.start} onChange={(e) => set('start', e.target.value)} />
        </Field>
        <Field label="Ende">
          <input type="time" value={form.end} onChange={(e) => set('end', e.target.value)} />
        </Field>
        <Field label="Pause (Minuten)" hint="Unbezahlte Pause innerhalb der Buchung">
          <input
            type="number"
            min={0}
            step={5}
            value={form.breakMin}
            onChange={(e) => set('breakMin', e.target.value)}
          />
        </Field>
        <Field label="Tätigkeit / Anmerkung">
          <input
            type="text"
            value={form.note}
            onChange={(e) => set('note', e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && save()}
            placeholder="optional"
          />
        </Field>
      </div>
      {submitted && error ? <p className="form-error">{error}</p> : null}
    </Modal>
  );
}

// ---------------------------------------------------------------- Abwesenheit

/** Bezahlte Freizeit laut IT-KV § 10 Abs 2 (Stand 1.1.2026). */
const KV_REASONS: { label: string; days: number }[] = [
  { label: 'Tod des Ehegatten / der Ehegattin bzw. eingetragenen Partners / Partnerin', days: 3 },
  { label: 'Tod des Lebensgefährten / der Lebensgefährtin (gemeinsamer Haushalt)', days: 3 },
  { label: 'Tod eines Elternteils', days: 3 },
  { label: 'Tod eines Kindes', days: 3 },
  { label: 'Tod von Geschwistern, Schwiegereltern oder Großeltern', days: 1 },
  { label: 'Eigene Eheschließung oder Verpartnerung', days: 3 },
  { label: 'Wohnungswechsel (eigener Haushalt)', days: 2 },
  { label: 'Eheschließung / Verpartnerung von Geschwistern, Kindern oder Elternteilen', days: 1 },
  { label: 'Niederkunft der Ehefrau, Lebensgefährtin oder eingetragenen Partnerin', days: 1 },
  { label: 'Arzt- oder Zahnarztbesuch (notwendige Zeit, mit Bestätigung)', days: 0 },
];

const OTHER_TYPES: AbsenceType[] = ['krank', 'pflege', 'dienstverhinderung', 'zeitausgleich'];

export function AbsenceModal({
  absence,
  type = 'krank',
  date,
  onClose,
}: {
  absence?: Absence;
  type?: AbsenceType;
  date?: ISODate;
  onClose: () => void;
}) {
  const { data, today, update } = useStore();
  const [form, setForm] = useState(() => ({
    type: absence?.type ?? type,
    from: absence?.from ?? date ?? today,
    to: absence?.to ?? date ?? today,
    halfDay: absence?.halfDay ?? false,
    note: absence?.note ?? '',
  }));
  const [submitted, setSubmitted] = useState(false);
  const isVacation = (absence?.type ?? type) === 'urlaub';
  const id = absence?.id ?? 'entwurf';
  const singleDay = form.from === form.to;
  const halfDay = isVacation && singleDay && form.halfDay;

  let error: string | null = null;
  if (!isValidISO(form.from) || !isValidISO(form.to)) error = 'Bitte Beginn und Ende wählen.';
  else if (form.to < form.from) error = 'Das Ende liegt vor dem Beginn.';
  else {
    const clash = data.absences.find(
      (a) => a.id !== absence?.id && a.type === form.type && a.from <= form.to && a.to >= form.from,
    );
    if (clash) {
      error = `Überschneidet sich mit ${ABSENCE_LABEL[clash.type]} ${fmtRange(clash.from, clash.to)}.`;
    }
  }

  // Vorschau: Entwurf in eine Kopie der Daten einsetzen und normal durchrechnen.
  const preview = useMemo(() => {
    if (!isValidISO(form.from) || !isValidISO(form.to) || form.to < form.from) return null;
    const draft: Absence = { id, type: form.type, from: form.from, to: form.to, halfDay, note: '' };
    const ctx = makeCtx({ ...data, absences: [...data.absences.filter((a) => a.id !== id), draft] });
    const stats = absenceStats(ctx, draft);
    const days = eachDay(form.from, form.to).map((d) => getDay(ctx, d));
    return {
      stats,
      account: form.type === 'urlaub' ? computeVacationAccount(ctx, today) : null,
      holidays: days.filter(isFreeWorkday),
      shortDays: days.filter((d) => d.shortDay),
      sickOverride: days.some((d) => d.absence?.type === 'krank' && d.shadowed.some((s) => s.id === id)),
    };
  }, [data, form.from, form.to, form.type, halfDay, id, today]);

  const save = () => {
    setSubmitted(true);
    if (error) return;
    const saved: Absence = {
      id: absence?.id ?? uid(),
      type: form.type,
      from: form.from,
      to: form.to,
      halfDay,
      note: form.note.trim(),
    };
    update((d) => ({ ...d, absences: [...d.absences.filter((a) => a.id !== saved.id), saved] }));
    onClose();
  };

  const kvReason = KV_REASONS.find((r) => r.label === form.note);
  const title = `${ABSENCE_LABEL[form.type]} ${absence ? 'bearbeiten' : 'eintragen'}`;

  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button className="btn btn-primary" onClick={save}>
            Speichern
          </button>
        </>
      }
    >
      <div className="form-grid">
        {!isVacation ? (
          <Field label="Art">
            <select
              value={form.type}
              onChange={(e) => setForm((f) => ({ ...f, type: e.target.value as AbsenceType }))}
            >
              {OTHER_TYPES.map((t) => (
                <option key={t} value={t}>
                  {ABSENCE_LABEL[t]}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
        {form.type === 'dienstverhinderung' ? (
          <Field
            label="Anlass laut IT-KV § 10"
            hint={
              kvReason
                ? kvReason.days > 0
                  ? `Anspruch: ${kvReason.days} ${kvReason.days === 1 ? 'Arbeitstag' : 'Arbeitstage'} bezahlte Freizeit`
                  : 'Anspruch: die notwendige Zeit'
                : 'Optional – übernimmt den Anlass als Anmerkung'
            }
          >
            <select value={kvReason?.label ?? ''} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}>
              <option value="">– anderer Anlass –</option>
              {KV_REASONS.map((r) => (
                <option key={r.label} value={r.label}>
                  {r.label}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
        <Field label="Von">
          <input
            type="date"
            value={form.from}
            onChange={(e) =>
              setForm((f) => ({ ...f, from: e.target.value, to: f.to < e.target.value ? e.target.value : f.to }))
            }
          />
        </Field>
        <Field label="Bis (einschließlich)">
          <input
            type="date"
            value={form.to}
            min={form.from}
            onChange={(e) => setForm((f) => ({ ...f, to: e.target.value }))}
          />
        </Field>
        <Field label="Anmerkung">
          <input
            type="text"
            value={form.note}
            onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
            placeholder="optional"
          />
        </Field>
      </div>
      {isVacation ? (
        <label className={`check${singleDay ? '' : ' disabled'}`}>
          <input
            type="checkbox"
            checked={halfDay}
            disabled={!singleDay}
            onChange={(e) => setForm((f) => ({ ...f, halfDay: e.target.checked }))}
          />
          <span>Halber Urlaubstag {singleDay ? '' : '(nur bei einem einzelnen Tag möglich)'}</span>
        </label>
      ) : null}

      {preview ? (
        <div className="preview">
          {form.type === 'urlaub' && preview.account ? (
            <>
              <p>
                Verbraucht{' '}
                <strong>
                  {fmtDays(preview.stats.workdays)} {preview.stats.workdays === 1 ? 'Urlaubstag' : 'Urlaubstage'}
                </strong>{' '}
                ({fmtHM(preview.stats.workdays * preview.account.dayMinutes)} h). Danach noch verfügbar:{' '}
                <strong>
                  {fmtDays(preview.account.remainingAfterPlanned)} {dayWord(preview.account.remainingAfterPlanned)}
                </strong>
                .
              </p>
              {preview.stats.workdays === 0 ? (
                <p className="muted">Im Zeitraum liegt kein Arbeitstag – es wird kein Urlaub verbraucht.</p>
              ) : null}
              {preview.account.remainingAfterPlanned < 0 ? (
                <p className="warn-text">Das übersteigt den entstandenen Anspruch (Urlaubsvorgriff).</p>
              ) : null}
            </>
          ) : (
            <p>
              Betrifft{' '}
              <strong>
                {preview.stats.workdays} {preview.stats.workdays === 1 ? 'Arbeitstag' : 'Arbeitstage'}
              </strong>{' '}
              laut Wochenplan
              {form.type === 'zeitausgleich'
                ? ' – ohne Gutschrift, der Zeitsaldo sinkt entsprechend.'
                : ' – die Stunden werden auf das Soll gutgeschrieben.'}
            </p>
          )}
          {preview.holidays.length > 0 ? (
            <p className="muted">
              Zählt nicht mit: {preview.holidays.map((d) => `${d.holiday?.name ?? 'Betriebsfrei'} (${fmtDateWd(d.date)})`).join(', ')}
            </p>
          ) : null}
          {form.type === 'urlaub' && preview.shortDays.length > 0 ? (
            <p className="muted">
              {preview.shortDays.map((d) => fmtDate(d.date)).join(' und ')}: Arbeitsende 12:00 laut IT-KV – zählt als{' '}
              {data.settings.shortDayVacationHalf ? 'halber' : 'ganzer'} Urlaubstag (änderbar in den Einstellungen).
            </p>
          ) : null}
          {form.type === 'krank' && preview.sickOverride ? (
            <p className="muted">
              Dauert länger als drei Kalendertage und fällt in einen Urlaub: Diese Tage werden nicht als Urlaub
              gezählt (§ 5 UrlG).
            </p>
          ) : null}
          {form.from < data.settings.entryDate ? (
            <p className="warn-text">Der Zeitraum beginnt vor dem Eintrittsdatum.</p>
          ) : null}
        </div>
      ) : null}
      {submitted && error ? <p className="form-error">{error}</p> : null}
    </Modal>
  );
}
