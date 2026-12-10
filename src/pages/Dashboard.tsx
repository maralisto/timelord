import { Plus, Thermometer, TreePalm } from 'lucide-react';
import { useMemo, useState } from 'react';
import { AbsenceModal, EntryModal } from '../forms';
import { ABSENCE_LABEL, balanceAt, balanceDate, getDay, getDays, isFreeWorkday, summarize } from '../lib/calc';
import { addDays, endOfMonth, isoWeek, parts, startOfMonth, startOfWeek } from '../lib/dates';
import { MONTHS, WD_LONG, WD_SHORT, dayWord, fmtDate, fmtDays, fmtHM, fmtSigned } from '../lib/format';
import { computeVacationAccount, vacationYearLabel } from '../lib/vacation';
import { useStore } from '../store';
import type { AbsenceType, ISODate, TimeEntry } from '../types';
import { PageHead, Progress, Stat } from '../ui';
import { DayRow, isRelevantDay } from './DayRow';

type ModalState =
  | { kind: 'entry'; entry?: TimeEntry; date?: ISODate }
  | { kind: 'absence'; type: AbsenceType }
  | null;

export function Dashboard() {
  const { ctx, data, today } = useStore();
  const [modal, setModal] = useState<ModalState>(null);

  const todayInfo = getDay(ctx, today);
  const monday = startOfWeek(today);
  const weekDays = useMemo(() => getDays(ctx, monday, addDays(monday, 6)), [ctx, monday]);
  const week = summarize(weekDays);
  const month = useMemo(() => summarize(getDays(ctx, startOfMonth(today), endOfMonth(today))), [ctx, today]);
  const asOf = balanceDate(ctx, today);
  const balance = useMemo(() => balanceAt(ctx, asOf), [ctx, asOf]);
  const vacation = useMemo(() => computeVacationAccount(ctx, today), [ctx, today]);
  const upcoming = useMemo(
    () =>
      getDays(ctx, today, addDays(today, 240))
        .filter((d) => d.holiday || d.companyFree || d.shortDay)
        .slice(0, 6),
    [ctx, today],
  );

  const p = parts(today);
  const dateLine = `${WD_LONG[todayInfo.weekday]}, ${p.d}. ${MONTHS[p.m - 1]} ${p.y} · KW ${isoWeek(today)}`;
  const todayStatus = isFreeWorkday(todayInfo)
    ? `Heute frei: ${todayInfo.holiday?.name ?? 'Betriebsfrei'}`
    : todayInfo.absence && todayInfo.plannedMin > 0
      ? `Heute: ${ABSENCE_LABEL[todayInfo.absence.type]}`
      : todayInfo.plannedMin > 0
        ? `Heute Arbeitstag · ${fmtHM(todayInfo.workedMin)} von ${fmtHM(todayInfo.plannedMin - todayInfo.kvCreditMin)} h gebucht`
        : 'Heute kein Arbeitstag laut Wochenplan';

  const expiry = vacation.nextExpiry;
  const expiryYear = expiry ? vacation.years[expiry.yearIndex] : undefined;

  return (
    <>
      <PageHead title={data.settings.employeeName ? `Hallo ${data.settings.employeeName.split(' ')[0]}` : 'Übersicht'} sub={`${dateLine} · ${todayStatus}`}>
        <button className="btn" onClick={() => setModal({ kind: 'absence', type: 'urlaub' })}>
          <TreePalm size={16} /> Urlaub
        </button>
        <button className="btn" onClick={() => setModal({ kind: 'absence', type: 'krank' })}>
          <Thermometer size={16} /> Krankenstand
        </button>
        <button className="btn btn-primary" onClick={() => setModal({ kind: 'entry', date: today })}>
          <Plus size={16} /> Zeit buchen
        </button>
      </PageHead>

      <div className="stats">
        <Stat
          label={`Diese Woche · KW ${isoWeek(today)}`}
          value={
            <>
              {fmtHM(week.istMin)} <span className="stat-of">/ {fmtHM(week.sollMin)} h</span>
            </>
          }
          sub={<Progress value={week.istMin} max={week.sollMin} />}
        />
        <Stat
          label={MONTHS[p.m - 1]}
          value={
            <>
              {fmtHM(month.istMin)} <span className="stat-of">/ {fmtHM(month.sollMin)} h</span>
            </>
          }
          sub={<Progress value={month.istMin} max={month.sollMin} />}
        />
        <Stat
          label="Zeitsaldo"
          value={`${fmtSigned(balance)} h`}
          tone={balance === 0 ? undefined : balance > 0 ? 'pos' : 'neg'}
          sub={`Stand ${fmtDate(asOf)}`}
        />
        <Stat
          label="Resturlaub"
          tone="accent"
          value={`${fmtDays(vacation.remaining)} ${dayWord(vacation.remaining)}`}
          sub={
            vacation.planned > 0
              ? `${fmtHM(vacation.remaining * vacation.dayMinutes)} h · ${fmtDays(vacation.planned)} geplant, ${fmtDays(vacation.remainingAfterPlanned)} frei`
              : `entspricht ${fmtHM(vacation.remaining * vacation.dayMinutes)} h`
          }
        />
      </div>

      <div className="columns">
        <section className="card week">
          <div className="week-head">
            <strong>Diese Woche</strong>
            <a href="#/zeiten" className="link">
              Zur Zeiterfassung
            </a>
          </div>
          {weekDays.filter(isRelevantDay).map((d) => (
            <DayRow
              key={d.date}
              day={d}
              onAdd={(date) => setModal({ kind: 'entry', date })}
              onEdit={(entry) => setModal({ kind: 'entry', entry })}
            />
          ))}
          {weekDays.filter(isRelevantDay).length === 0 ? (
            <p className="muted pad">In dieser Woche liegt kein Arbeitstag.</p>
          ) : null}
        </section>

        <div className="stack">
          <section className="card">
            <h3>Nächste Feiertage</h3>
            <ul className="plain-list">
              {upcoming.map((d) => (
                <li key={d.date}>
                  <span>
                    <strong>{d.holiday?.name ?? (d.shortDay ? 'Arbeitsende 12:00' : 'Betriebsfrei')}</strong>
                    <br />
                    <span className="muted small">
                      {WD_SHORT[d.weekday]}, {fmtDate(d.date)}
                    </span>
                  </span>
                  {d.shortDay ? (
                    <span className="badge badge-feiertag">{fmtHM(d.kvCreditMin)} h frei</span>
                  ) : d.plannedMin > 0 ? (
                    <span className="badge badge-feiertag">Arbeitstag frei</span>
                  ) : (
                    <span className="badge badge-muted">kein Arbeitstag</span>
                  )}
                </li>
              ))}
            </ul>
          </section>

          {expiry && expiryYear ? (
            <section className="card">
              <h3>Urlaub im Blick</h3>
              <p className="small">
                {fmtDays(expiry.days)} {dayWord(expiry.days)} aus dem Urlaubsjahr{' '}
                {vacationYearLabel(expiryYear.start, expiryYear.end)} verjähren mit Ablauf des{' '}
                <strong>{fmtDate(expiry.date)}</strong>, wenn sie bis dahin nicht verbraucht sind.
              </p>
              <a href="#/urlaub" className="link">
                Zum Urlaubskonto
              </a>
            </section>
          ) : null}
        </div>
      </div>

      {modal?.kind === 'entry' ? <EntryModal entry={modal.entry} date={modal.date} onClose={() => setModal(null)} /> : null}
      {modal?.kind === 'absence' ? <AbsenceModal type={modal.type} onClose={() => setModal(null)} /> : null}
    </>
  );
}
