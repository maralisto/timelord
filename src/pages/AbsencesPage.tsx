import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { AbsenceModal } from '../forms';
import { ABSENCE_LABEL, absenceLength, absenceStats, getDays, summarize } from '../lib/calc';
import { iso, parts } from '../lib/dates';
import { fmtDays, fmtHM, fmtRange } from '../lib/format';
import { vacationYearLabel, workYearOf } from '../lib/vacation';
import { useStore } from '../store';
import type { Absence, AbsenceType, ISODate } from '../types';
import { Badge, PageHead, Stat } from '../ui';

export function AbsencesPage() {
  const { ctx, data, today, update } = useStore();
  const [modal, setModal] = useState<{ absence?: Absence; type?: AbsenceType } | null>(null);

  const others = data.absences.filter((a) => a.type !== 'urlaub').sort((a, b) => b.from.localeCompare(a.from));
  const sick = others.filter((a) => a.type === 'krank');

  const workYear = workYearOf(data.settings.entryDate, today);
  const calendarYear = { start: iso(parts(today).y, 1, 1), end: iso(parts(today).y, 12, 31) };

  // Krankenstand in einem Zeitraum: betroffene Arbeitstage und Kalendertage.
  const sickIn = (from: ISODate, to: ISODate) => {
    const calendarDays = sick.reduce((sum, a) => {
      const start = a.from < from ? from : a.from;
      const end = a.to > to ? to : a.to;
      return start <= end ? sum + absenceLength({ from: start, to: end }) : sum;
    }, 0);
    return { workdays: summarize(getDays(ctx, from, to)).sickWorkdays, calendarDays };
  };
  const inWorkYear = useMemo(() => sickIn(workYear.start, workYear.end), [ctx, workYear.start, workYear.end]);
  const inCalendarYear = useMemo(() => sickIn(calendarYear.start, calendarYear.end), [ctx, calendarYear.start, calendarYear.end]);

  const remove = (a: Absence) => {
    if (!window.confirm(`${ABSENCE_LABEL[a.type]} ${fmtRange(a.from, a.to)} löschen?`)) return;
    update((d) => ({ ...d, absences: d.absences.filter((x) => x.id !== a.id) }));
  };

  return (
    <>
      <PageHead title="Krankenstand" sub="Krankenstände und sonstige Abwesenheiten (Pflegefreistellung, Dienstverhinderung, Zeitausgleich)">
        <button className="btn" onClick={() => setModal({ type: 'dienstverhinderung' })}>
          <Plus size={16} /> Andere Abwesenheit
        </button>
        <button className="btn btn-primary" onClick={() => setModal({ type: 'krank' })}>
          <Plus size={16} /> Krankenstand eintragen
        </button>
      </PageHead>

      <div className="stats">
        <Stat
          label={`Krank im Arbeitsjahr ${vacationYearLabel(workYear.start, workYear.end)}`}
          value={`${inWorkYear.workdays} ${inWorkYear.workdays === 1 ? 'Arbeitstag' : 'Arbeitstage'}`}
          sub={`${inWorkYear.calendarDays} Kalendertage · ${fmtRange(workYear.start, workYear.end)}`}
        />
        <Stat
          label={`Krank im Kalenderjahr ${parts(today).y}`}
          value={`${inCalendarYear.workdays} ${inCalendarYear.workdays === 1 ? 'Arbeitstag' : 'Arbeitstage'}`}
          sub={`${inCalendarYear.calendarDays} Kalendertage`}
        />
        <Stat label="Krankenstände gesamt" value={String(sick.length)} sub="eingetragene Krankenstände" />
      </div>

      <section className="card">
        <h3>Einträge</h3>
        {others.length === 0 ? (
          <p className="muted">Noch nichts eingetragen.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Art</th>
                  <th>Zeitraum</th>
                  <th className="num">Kalendertage</th>
                  <th className="num">Arbeitstage</th>
                  <th className="num">Gutschrift</th>
                  <th>Anmerkung</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {others.map((a) => {
                  const stats = absenceStats(ctx, a);
                  return (
                    <tr key={a.id}>
                      <td>
                        <Badge tone={a.type}>{ABSENCE_LABEL[a.type]}</Badge>
                      </td>
                      <td>{fmtRange(a.from, a.to)}</td>
                      <td className="num">{absenceLength(a)}</td>
                      <td className="num">
                        <strong>{fmtDays(stats.workdays)}</strong>
                      </td>
                      <td className="num">{a.type === 'zeitausgleich' ? '–' : `${fmtHM(stats.creditMin)} h`}</td>
                      <td>{a.note}</td>
                      <td className="actions">
                        <button className="icon-btn" onClick={() => setModal({ absence: a })} title="Bearbeiten" aria-label="Eintrag bearbeiten">
                          <Pencil size={15} />
                        </button>
                        <button className="icon-btn danger" onClick={() => remove(a)} title="Löschen" aria-label="Eintrag löschen">
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="muted small">
          Als Arbeitstage zählen nur Tage laut Wochenplan, die kein Feiertag sind. Krankenstand, Pflegefreistellung
          und Dienstverhinderung füllen den Tag auf das Soll auf; wurde an dem Tag schon gearbeitet, wird nur der Rest
          gutgeschrieben. Fällt ein Krankenstand von mehr als drei Kalendertagen in einen Urlaub, werden diese Tage
          nicht als Urlaub gezählt (§ 5 UrlG).
        </p>
      </section>

      {modal ? <AbsenceModal absence={modal.absence} type={modal.type} onClose={() => setModal(null)} /> : null}
    </>
  );
}
