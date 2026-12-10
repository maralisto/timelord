import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { AbsenceModal } from '../forms';
import { absenceLength } from '../lib/calc';
import { parts } from '../lib/dates';
import { MONTHS, dayWord, fmtDate, fmtDays, fmtHM, fmtRange } from '../lib/format';
import { computeVacationAccount, vacationYearLabel, workdaysPerWeek } from '../lib/vacation';
import { useStore } from '../store';
import type { Absence } from '../types';
import { Badge, PageHead, Stat } from '../ui';

export function VacationPage() {
  const { ctx, data, today, update } = useStore();
  const [modal, setModal] = useState<{ absence?: Absence } | null>(null);
  const acc = useMemo(() => computeVacationAccount(ctx, today), [ctx, today]);
  const { settings } = data;

  const vacations = data.absences.filter((a) => a.type === 'urlaub').sort((a, b) => b.from.localeCompare(a.from));
  const hours = (days: number) => `${fmtHM(days * acc.dayMinutes)} h`;
  const entry = parts(settings.entryDate);
  const workdays = workdaysPerWeek(settings);
  const currentYear = [...acc.years].reverse().find((y) => y.started);
  const expiryYear = acc.nextExpiry ? acc.years[acc.nextExpiry.yearIndex] : undefined;

  const remove = (a: Absence) => {
    if (!window.confirm(`Urlaub ${fmtRange(a.from, a.to)} löschen?`)) return;
    update((d) => ({ ...d, absences: d.absences.filter((x) => x.id !== a.id) }));
  };

  return (
    <>
      <PageHead
        title="Urlaub"
        sub={`Urlaubsjahr = Arbeitsjahr, beginnt jeweils am ${entry.d}. ${MONTHS[entry.m - 1]} (Eintritt ${fmtDate(settings.entryDate)})`}
      >
        <button className="btn btn-primary" onClick={() => setModal({})}>
          <Plus size={16} /> Urlaub eintragen
        </button>
      </PageHead>

      <div className="stats">
        <Stat
          label="Resturlaub heute"
          tone="accent"
          value={`${fmtDays(acc.remaining)} ${dayWord(acc.remaining)}`}
          sub={`entspricht ${hours(acc.remaining)}`}
        />
        <Stat
          label="Bereits geplant"
          value={`${fmtDays(acc.planned)} ${dayWord(acc.planned)}`}
          sub="eingetragener Urlaub ab morgen"
        />
        <Stat
          label="Frei verfügbar"
          value={`${fmtDays(acc.remainingAfterPlanned)} ${dayWord(acc.remainingAfterPlanned)}`}
          tone={acc.remainingAfterPlanned < 0 ? 'neg' : undefined}
          sub={`entspricht ${hours(acc.remainingAfterPlanned)}`}
        />
        <Stat
          label="Anspruch pro Jahr"
          value={`${fmtDays(currentYear?.entitledDays ?? 0)} ${dayWord(currentYear?.entitledDays ?? 0)}`}
          sub={`${currentYear?.werktage ?? 30} Werktage × ${workdays}/6 Arbeitstage`}
        />
      </div>

      {acc.nextExpiry && expiryYear ? (
        <p className="notice">
          {fmtDays(acc.nextExpiry.days)} {dayWord(acc.nextExpiry.days)} aus dem Urlaubsjahr{' '}
          {vacationYearLabel(expiryYear.start, expiryYear.end)} verjähren mit Ablauf des{' '}
          <strong>{fmtDate(acc.nextExpiry.date)}</strong>, wenn sie bis dahin nicht verbraucht werden.
        </p>
      ) : null}
      {acc.remaining < 0 ? (
        <p className="notice notice-warn">
          Es ist mehr Urlaub eingetragen, als bisher entstanden ist (Urlaubsvorgriff). Das geht nur mit Zustimmung
          des Arbeitgebers.
        </p>
      ) : null}

      <section className="card">
        <h3>Urlaubskonto nach Urlaubsjahren</h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Urlaubsjahr</th>
                <th>Zeitraum</th>
                <th className="num">Anspruch</th>
                <th className="num">Verbraucht</th>
                <th className="num">Geplant</th>
                <th className="num">Verjährt</th>
                <th className="num">Rest</th>
                <th>Verjährt mit</th>
              </tr>
            </thead>
            <tbody>
              {acc.years.map((y) => (
                <tr key={y.index} className={y.started ? '' : 'row-muted'}>
                  <td>
                    <strong>{vacationYearLabel(y.start, y.end)}</strong>
                    {!y.started ? ' (künftig)' : y.start <= today && today <= y.end ? ' (laufend)' : ''}
                  </td>
                  <td>{fmtRange(y.start, y.end)}</td>
                  <td className="num">
                    {fmtDays(y.started ? y.accruedDays : y.entitledDays)}
                    {y.aliquot ? <span className="muted"> von {fmtDays(y.entitledDays)}</span> : null}
                  </td>
                  <td className="num">{fmtDays(y.usedDays)}</td>
                  <td className="num">{fmtDays(y.plannedDays)}</td>
                  <td className="num">{fmtDays(y.expiredDays)}</td>
                  <td className="num">
                    <strong>{y.started ? fmtDays(y.remainingDays) : '–'}</strong>
                  </td>
                  <td>{fmtDate(y.expires)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={2}>Summe</td>
                <td className="num">{fmtDays(acc.accruedTotal)}</td>
                <td className="num">{fmtDays(acc.usedTotal)}</td>
                <td className="num">{fmtDays(acc.planned)}</td>
                <td className="num">{fmtDays(acc.expiredTotal)}</td>
                <td className="num">{fmtDays(acc.remaining)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
        {acc.years.some((y) => y.aliquot) ? (
          <p className="muted small">
            In den ersten sechs Monaten des ersten Arbeitsjahres entsteht der Anspruch anteilig zur Dienstzeit (§ 2
            Abs 2 UrlG).
          </p>
        ) : null}
      </section>

      <section className="card">
        <h3>Urlaubseinträge</h3>
        {vacations.length === 0 && settings.vacationUsedBeforeTracking === 0 ? (
          <p className="muted">
            Noch kein Urlaub eingetragen. Bereits konsumierten Urlaub kannst du rückwirkend eintragen oder in den
            Einstellungen pauschal als „vor Erfassungsbeginn verbraucht“ angeben.
          </p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Zeitraum</th>
                  <th className="num">Kalendertage</th>
                  <th className="num">Urlaubstage</th>
                  <th className="num">Stunden</th>
                  <th>Status</th>
                  <th>Anmerkung</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {vacations.map((a) => {
                  const days = acc.perAbsence[a.id] ?? 0;
                  return (
                    <tr key={a.id}>
                      <td>
                        {fmtRange(a.from, a.to)}
                        {a.halfDay ? ' (½ Tag)' : ''}
                      </td>
                      <td className="num">{absenceLength(a)}</td>
                      <td className="num">
                        <strong>{fmtDays(days)}</strong>
                      </td>
                      <td className="num">{hours(days)}</td>
                      <td>
                        {a.to <= today ? (
                          <Badge tone="muted">verbraucht</Badge>
                        ) : a.from > today ? (
                          <Badge tone="urlaub">geplant</Badge>
                        ) : (
                          <Badge tone="urlaub">läuft</Badge>
                        )}
                      </td>
                      <td>{a.note}</td>
                      <td className="actions">
                        <button className="icon-btn" onClick={() => setModal({ absence: a })} title="Bearbeiten" aria-label="Urlaub bearbeiten">
                          <Pencil size={15} />
                        </button>
                        <button className="icon-btn danger" onClick={() => remove(a)} title="Löschen" aria-label="Urlaub löschen">
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {settings.vacationUsedBeforeTracking > 0 ? (
                  <tr className="row-muted">
                    <td>vor {fmtDate(settings.trackingStart)}</td>
                    <td className="num">–</td>
                    <td className="num">
                      <strong>{fmtDays(settings.vacationUsedBeforeTracking)}</strong>
                    </td>
                    <td className="num">{hours(settings.vacationUsedBeforeTracking)}</td>
                    <td>
                      <Badge tone="muted">verbraucht</Badge>
                    </td>
                    <td>Pauschal laut Einstellungen</td>
                    <td />
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <details className="card rules">
        <summary>So rechnet TimeLord den Urlaub</summary>
        <ul>
          <li>
            <strong>Ausmaß:</strong> 30 Werktage (5 Wochen) pro Arbeitsjahr, nach 25 Dienstjahren 36 Werktage (§ 2 UrlG).
            Bei {workdays} {workdays === 1 ? 'Arbeitstag' : 'Arbeitstagen'} pro Woche sind das{' '}
            {fmtDays(currentYear?.entitledDays ?? 0)} Arbeitstage – gleich viele Wochen wie bei Vollzeit.
          </li>
          <li>
            <strong>Entstehen:</strong> Im ersten Arbeitsjahr in den ersten sechs Monaten anteilig, danach voll. Ab dem
            zweiten Arbeitsjahr entsteht der gesamte Anspruch am ersten Tag des Arbeitsjahres.
          </li>
          <li>
            <strong>Verbrauch:</strong> Nur Arbeitstage laut Wochenplan zählen. Gesetzliche Feiertage kosten keinen
            Urlaub. Der älteste Anspruch wird zuerst verbraucht.
          </li>
          <li>
            <strong>Krankheit im Urlaub:</strong> Dauert sie länger als drei Kalendertage, zählen die Krankheitstage
            nicht als Urlaub (§ 5 UrlG). Dazu den Krankenstand einfach zusätzlich eintragen.
          </li>
          <li>
            <strong>Verjährung:</strong> Zwei Jahre nach Ende des Urlaubsjahres, in dem der Anspruch entstanden ist (§ 4
            Abs 5 UrlG).
          </li>
          <li>
            <strong>24.12. und 31.12.:</strong> Laut IT-KV endet die Normalarbeitszeit um 12:00. Ein Urlaubstag an
            diesen Tagen zählt als {settings.shortDayVacationHalf ? 'halber' : 'ganzer'} Tag (Einstellungen).
          </li>
        </ul>
      </details>

      {modal ? <AbsenceModal type="urlaub" absence={modal.absence} onClose={() => setModal(null)} /> : null}
    </>
  );
}
