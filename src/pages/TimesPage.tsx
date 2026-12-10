import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { EntryModal } from '../forms';
import { balanceAt, balanceDate, getDays, summarize, type DayInfo } from '../lib/calc';
import { addDays, endOfMonth, iso, isoWeek, parts, startOfWeek } from '../lib/dates';
import { fmtDate, fmtDateShort, fmtHM, fmtSigned } from '../lib/format';
import { useStore } from '../store';
import type { ISODate, TimeEntry } from '../types';
import { MonthNav, PageHead, Stat } from '../ui';
import { DayRow, isRelevantDay } from './DayRow';

export function TimesPage() {
  const { ctx, data, today } = useStore();
  const [ym, setYm] = useState(() => {
    const p = parts(today);
    return { y: p.y, m: p.m };
  });
  const [showAll, setShowAll] = useState(false);
  const [modal, setModal] = useState<{ entry?: TimeEntry; date?: ISODate } | null>(null);

  const first = iso(ym.y, ym.m, 1);
  const last = endOfMonth(first);
  const isCurrent = first <= today && today <= last;
  const isFuture = first > today;
  const asOf = balanceDate(ctx, today);

  const days = useMemo(() => getDays(ctx, first, last), [ctx, first, last]);
  // In the current month, sum only up to the reference date so that future target days create no deficit.
  const sum = useMemo(
    () => summarize(isCurrent ? days.filter((d) => d.date <= asOf) : days),
    [days, isCurrent, asOf],
  );
  const monthSoll = useMemo(() => days.reduce((s, d) => s + d.sollMin, 0), [days]);
  const balance = useMemo(() => balanceAt(ctx, asOf), [ctx, asOf]);

  const weeks = useMemo(() => {
    const map = new Map<ISODate, DayInfo[]>();
    for (const d of days) {
      const monday = startOfWeek(d.date);
      const list = map.get(monday);
      if (list) list.push(d);
      else map.set(monday, [d]);
    }
    return [...map.entries()].map(([monday, list]) => ({
      monday,
      days: list,
      total: summarize(getDays(ctx, monday, addDays(monday, 6))),
    }));
  }, [ctx, days]);

  const credited = sum.istMin - sum.workedMin;
  const beforeTracking = last < data.settings.trackingStart;

  return (
    <>
      <PageHead title="Zeiterfassung" sub="Arbeitszeit buchen und einem Projekt zuordnen">
        <button className="btn btn-primary" onClick={() => setModal({ date: isCurrent ? today : first })}>
          <Plus size={16} /> Zeit buchen
        </button>
      </PageHead>

      <div className="toolbar">
        <MonthNav
          year={ym.y}
          month={ym.m}
          onChange={(y, m) => setYm({ y, m })}
          onToday={() => {
            const p = parts(today);
            setYm({ y: p.y, m: p.m });
          }}
        />
        <label className="check">
          <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
          <span>Alle Kalendertage zeigen</span>
        </label>
      </div>

      <div className="stats">
        <Stat
          label="Soll"
          value={`${fmtHM(sum.sollMin)} h`}
          sub={
            isCurrent
              ? `bis ${fmtDateShort(asOf)} · ganzer Monat ${fmtHM(monthSoll)} h`
              : isFuture
                ? 'Vorschau auf den Monat'
                : 'ganzer Monat'
          }
        />
        <Stat label="Gearbeitet" value={`${fmtHM(sum.workedMin)} h`} sub={`${sum.byProject.size} ${sum.byProject.size === 1 ? 'Projekt' : 'Projekte'}`} />
        <Stat
          label="Abwesenheit & Feiertage"
          value={`${fmtHM(credited)} h`}
          sub={
            [
              sum.holidayMin + sum.kvMin > 0 ? `Feiertag ${fmtHM(sum.holidayMin + sum.kvMin)}` : '',
              sum.vacationMin > 0 ? `Urlaub ${fmtHM(sum.vacationMin)}` : '',
              sum.sickMin > 0 ? `Krank ${fmtHM(sum.sickMin)}` : '',
              sum.otherMin > 0 ? `Sonstige ${fmtHM(sum.otherMin)}` : '',
            ]
              .filter(Boolean)
              .join(' · ') || 'keine'
          }
        />
        <Stat
          label="Saldo im Monat"
          value={isFuture ? '–' : `${fmtSigned(sum.saldoMin)} h`}
          tone={isFuture || sum.saldoMin === 0 ? undefined : sum.saldoMin > 0 ? 'pos' : 'neg'}
          sub={isFuture ? 'Monat liegt in der Zukunft' : 'Ist minus Soll'}
        />
        <Stat
          label="Zeitsaldo gesamt"
          value={`${fmtSigned(balance)} h`}
          tone={balance === 0 ? undefined : balance > 0 ? 'pos' : 'neg'}
          sub={`Stand ${fmtDate(asOf)}`}
        />
      </div>

      {beforeTracking ? (
        <p className="notice">
          Dieser Monat liegt vor dem Erfassungsbeginn ({fmtDate(data.settings.trackingStart)}). Buchungen werden
          angezeigt, zählen aber nicht zum Zeitsaldo.
        </p>
      ) : null}

      {weeks.map((week) => {
        const visible = week.days.filter((d) => showAll || isRelevantDay(d));
        if (visible.length === 0) return null;
        return (
          <section className="card week" key={week.monday}>
            <div className="week-head">
              <span>
                <strong>KW {isoWeek(week.monday)}</strong>
                <span className="muted">
                  {' '}
                  · {fmtDateShort(week.monday)}–{fmtDateShort(addDays(week.monday, 6))}
                </span>
              </span>
              <span>
                <strong>{fmtHM(week.total.istMin)}</strong>
                <span className="muted"> / {fmtHM(week.total.sollMin)} h</span>
              </span>
            </div>
            {visible.map((d) => (
              <DayRow key={d.date} day={d} onAdd={(date) => setModal({ date })} onEdit={(entry) => setModal({ entry })} />
            ))}
          </section>
        );
      })}

      {modal ? <EntryModal entry={modal.entry} date={modal.date} onClose={() => setModal(null)} /> : null}
    </>
  );
}
