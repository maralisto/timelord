import { Pencil, Plus, Trash2, TriangleAlert } from 'lucide-react';
import { ABSENCE_LABEL, entryMinutes, isFreeWorkday, type DayInfo } from '../lib/calc';
import { WD_SHORT, fmtDate, fmtDateShort, fmtHM } from '../lib/format';
import { useStore } from '../store';
import type { ISODate, TimeEntry } from '../types';
import { Badge, ProjectDot } from '../ui';

/** One day with public holiday/absence, entries, warnings and actual/target. */
export function DayRow({
  day,
  onAdd,
  onEdit,
}: {
  day: DayInfo;
  onAdd: (date: ISODate) => void;
  onEdit: (entry: TimeEntry) => void;
}) {
  const { data, today, update } = useStore();
  const free = isFreeWorkday(day);

  const remove = (e: TimeEntry) => {
    if (!window.confirm(`Buchung ${e.start}–${e.end} am ${fmtDate(e.date)} löschen?`)) return;
    update((d) => ({ ...d, entries: d.entries.filter((x) => x.id !== e.id) }));
  };

  const nothingBooked = day.tracked && day.plannedMin > 0 && !free && !day.absence && day.entries.length === 0;
  const untracked = !day.tracked && day.plannedMin > 0 && day.entries.length === 0;
  const classes = ['day', day.date === today ? 'day-today' : '', day.plannedMin === 0 ? 'day-off' : '']
    .filter(Boolean)
    .join(' ');

  return (
    <div className={classes}>
      <div className="day-date">
        <strong>{WD_SHORT[day.weekday]}</strong>
        <span>{fmtDateShort(day.date)}</span>
      </div>

      <div className="day-body">
        {day.holiday || day.companyFree || day.shortDay || day.absence || day.shadowed.length > 0 ? (
          <div className="day-badges">
            {day.holiday ? <Badge tone="feiertag">{day.holiday.name}</Badge> : null}
            {day.companyFree ? <Badge tone="feiertag">Betriebsfrei</Badge> : null}
            {day.shortDay ? <Badge tone="feiertag">Arbeitsende 12:00 (IT-KV § 4)</Badge> : null}
            {day.absence && !free ? (
              <Badge tone={day.absence.type}>
                {ABSENCE_LABEL[day.absence.type]}
                {day.absence.type === 'urlaub' && day.vacationDays === 0.5 ? ' (½ Tag)' : ''}
                {day.absence.note ? ` · ${day.absence.note}` : ''}
              </Badge>
            ) : null}
            {!free
              ? day.shadowed.map((a) => (
                  <Badge
                    key={a.id}
                    tone="muted"
                    title={
                      a.type === 'krank'
                        ? 'Krankenstand bis zu drei Kalendertagen: Der Urlaub wird weiter angerechnet (§ 5 UrlG).'
                        : a.type === 'urlaub'
                          ? 'Urlaub durch Krankenstand von mehr als drei Kalendertagen unterbrochen (§ 5 UrlG).'
                          : 'Wird von der anderen Abwesenheit überlagert.'
                    }
                  >
                    {ABSENCE_LABEL[a.type]} (zählt hier nicht)
                  </Badge>
                ))
              : null}
          </div>
        ) : null}

        {day.entries.map((e) => {
          const project = data.projects.find((p) => p.id === e.projectId);
          return (
            <div className="entry" key={e.id}>
              <span className="entry-time">
                {e.start}–{e.end}
              </span>
              <span className="entry-project">
                <ProjectDot color={project?.color ?? '#98a2b3'} />
                {project?.name ?? '(gelöschtes Projekt)'}
              </span>
              <span className="entry-note">
                {e.breakMin ? `${e.breakMin} min Pause` : ''}
                {e.breakMin && e.note ? ' · ' : ''}
                {e.note}
              </span>
              <span className="entry-dur">{fmtHM(entryMinutes(e))}</span>
              <span className="entry-actions">
                <button className="icon-btn" onClick={() => onEdit(e)} title="Bearbeiten" aria-label="Buchung bearbeiten">
                  <Pencil size={15} />
                </button>
                <button className="icon-btn danger" onClick={() => remove(e)} title="Löschen" aria-label="Buchung löschen">
                  <Trash2 size={15} />
                </button>
              </span>
            </div>
          );
        })}

        {nothingBooked ? <span className="muted small">Noch nichts gebucht</span> : null}
        {untracked ? <span className="muted small">Vor Erfassungsbeginn – zählt nicht zum Zeitsaldo</span> : null}

        {day.warnings.map((w) => (
          <div className="day-warning" key={w}>
            <TriangleAlert size={14} /> {w}
          </div>
        ))}
      </div>

      <div className="day-sum">
        <strong>{fmtHM(day.istMin)}</strong>
        <span className="muted"> / {day.tracked ? fmtHM(day.sollMin) : '–'}</span>
      </div>
      <button className="icon-btn add" onClick={() => onAdd(day.date)} title="Zeit buchen" aria-label={`Zeit buchen am ${fmtDate(day.date)}`}>
        <Plus size={18} />
      </button>
    </div>
  );
}

/** Days of the compact view: working days per the weekly schedule and days with entries. */
export function isRelevantDay(day: DayInfo): boolean {
  return day.plannedMin > 0 || day.entries.length > 0;
}
