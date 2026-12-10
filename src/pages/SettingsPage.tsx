import { Download, Upload } from 'lucide-react';
import { useEffect, useRef, useState, type InputHTMLAttributes } from 'react';
import { DESIGNS, useDesign } from '../design';
import { isValidISO } from '../lib/dates';
import { normalize } from '../lib/defaults';
import { WD_SHORT, fmtDays, fmtHM, parseHours } from '../lib/format';
import { entitlementDays, werktageForYear, workdaysPerWeek } from '../lib/vacation';
import { useStore } from '../store';
import type { Dec2431Mode, Settings } from '../types';
import { Field, PageHead } from '../ui';

/** Textfeld, das erst beim Verlassen übernimmt; onCommit meldet, ob die Eingabe gültig war. */
function CommitInput({
  value,
  onCommit,
  ...rest
}: { value: string; onCommit: (text: string) => boolean } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'onBlur'>) {
  const [text, setText] = useState(value);
  const [invalid, setInvalid] = useState(false);
  useEffect(() => {
    setText(value);
    setInvalid(false);
  }, [value]);
  return (
    <input
      {...rest}
      value={text}
      className={invalid ? 'invalid' : undefined}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => setInvalid(!onCommit(text))}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  );
}

const hoursText = (min: number) => String(Math.round((min / 60) * 100) / 100).replace('.', ',');

const DEC_OPTIONS: { id: Dec2431Mode; label: string; desc: string }[] = [
  {
    id: 'kv-noon',
    label: 'Arbeitsende 12:00 (IT-KV § 4 I Abs 3)',
    desc: 'Die Normalarbeitszeit endet um 12:00. Die Zeit danach wird gutgeschrieben, das Soll bleibt gleich.',
  },
  {
    id: 'free',
    label: 'Ganztägig frei',
    desc: 'Betriebliche Besserstellung: beide Tage werden wie Feiertage behandelt.',
  },
  { id: 'normal', label: 'Normale Arbeitstage', desc: 'Keine Sonderregel, etwa bei Schichtbetrieb.' },
];

export function SettingsPage() {
  const { data, today, update, replaceAll } = useStore();
  const { design, setDesign } = useDesign();
  const { settings } = data;
  const fileInput = useRef<HTMLInputElement>(null);
  const [importMessage, setImportMessage] = useState<string | null>(null);

  const set = (patch: Partial<Settings>) => update((d) => ({ ...d, settings: { ...d.settings, ...patch } }));

  const weeklyTotal = settings.weeklyMinutes.reduce((s, m) => s + m, 0);
  const workdays = workdaysPerWeek(settings);
  const share = Math.round((weeklyTotal / (38.5 * 60)) * 1000) / 10;

  const exportData = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `TimeLord_Sicherung_${today}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const importData = async (file: File) => {
    try {
      const imported = normalize(JSON.parse(await file.text()), today);
      const summary = `${imported.entries.length} Buchungen, ${imported.absences.length} Abwesenheiten, ${imported.projects.length} Projekte`;
      if (!window.confirm(`Sicherung einspielen (${summary})? Die aktuellen Daten werden vollständig ersetzt.`)) return;
      replaceAll(imported);
      setImportMessage(`Sicherung eingespielt: ${summary}.`);
    } catch (err) {
      setImportMessage(`Import fehlgeschlagen: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  return (
    <>
      <PageHead title="Einstellungen" sub="Änderungen werden sofort gespeichert" />

      <section className="card">
        <h3>Dienstverhältnis</h3>
        <div className="form-grid three">
          <Field label="Name" hint="Erscheint im Kopf der Berichte">
            <CommitInput
              type="text"
              value={settings.employeeName}
              onCommit={(t) => (set({ employeeName: t.trim() }), true)}
            />
          </Field>
          <Field label="Arbeitgeber">
            <CommitInput type="text" value={settings.employer} onCommit={(t) => (set({ employer: t.trim() }), true)} />
          </Field>
          <Field label="Eintrittsdatum" hint="Beginn des Arbeits- und Urlaubsjahres">
            <input
              type="date"
              value={settings.entryDate}
              onChange={(e) => isValidISO(e.target.value) && set({ entryDate: e.target.value })}
            />
          </Field>
        </div>
      </section>

      <section className="card">
        <h3>Arbeitszeit</h3>
        <div className="field">
          <span className="field-label">Stunden je Wochentag</span>
          <div className="weekplan">
            {WD_SHORT.map((wd, i) => (
              <label key={wd} className={settings.weeklyMinutes[i] > 0 ? 'active' : ''}>
                <span>{wd}</span>
                <CommitInput
                  type="text"
                  inputMode="decimal"
                  aria-label={`Stunden am ${wd}`}
                  value={hoursText(settings.weeklyMinutes[i])}
                  onCommit={(t) => {
                    const min = parseHours(t);
                    if (min === null || min < 0 || min > 12 * 60) return false;
                    set({ weeklyMinutes: settings.weeklyMinutes.map((m, j) => (j === i ? min : m)) });
                    return true;
                  }}
                />
              </label>
            ))}
          </div>
          <span className="field-hint">
            {fmtHM(weeklyTotal)} h pro Woche an {workdays} {workdays === 1 ? 'Tag' : 'Tagen'} · {String(share).replace('.', ',')} %
            der IT-KV-Normalarbeitszeit von 38,5 h. Eine Änderung wirkt auch auf bereits vergangene Wochen.
          </span>
        </div>
        <div className="form-grid three">
          <Field label="Üblicher Arbeitsbeginn" hint="Vorschlag beim Buchen; bestimmt die Stunden bis 12:00 am 24.12./31.12.">
            <input
              type="time"
              value={settings.regularStart}
              onChange={(e) => e.target.value && set({ regularStart: e.target.value })}
            />
          </Field>
          <Field label="Standardpause (Minuten)" hint="Vorschlag bei Buchungen über 6 Stunden">
            <CommitInput
              type="text"
              inputMode="numeric"
              value={String(settings.defaultBreakMin)}
              onCommit={(t) => {
                const n = Number(t);
                if (!Number.isInteger(n) || n < 0 || n > 240) return false;
                set({ defaultBreakMin: n });
                return true;
              }}
            />
          </Field>
        </div>
      </section>

      <section className="card">
        <h3>Zeitsaldo</h3>
        <div className="form-grid three">
          <Field label="Erfassungsbeginn" hint="Ab diesem Tag zählen Soll und Zeitsaldo">
            <input
              type="date"
              value={settings.trackingStart}
              onChange={(e) => isValidISO(e.target.value) && set({ trackingStart: e.target.value })}
            />
          </Field>
          <Field label="Übertrag zum Erfassungsbeginn (Stunden)" hint="z. B. 4,5 oder -2:30">
            <CommitInput
              type="text"
              value={hoursText(settings.openingBalanceMin)}
              onCommit={(t) => {
                const min = parseHours(t);
                if (min === null) return false;
                set({ openingBalanceMin: min });
                return true;
              }}
            />
          </Field>
        </div>
      </section>

      <section className="card">
        <h3>Urlaub</h3>
        <p className="small">
          Aktueller Jahresanspruch: <strong>{fmtDays(entitlementDays(settings, 0))} Arbeitstage</strong> (
          {werktageForYear(settings, 0)} Werktage × {workdays}/6). Das Urlaubsjahr ist das Arbeitsjahr ab dem
          Eintrittsdatum.
        </p>
        <div className="form-grid three">
          <Field label="Vor Erfassungsbeginn verbrauchter Urlaub (Tage)" hint="Pauschal, wenn du alte Urlaube nicht einzeln einträgst">
            <CommitInput
              type="text"
              inputMode="decimal"
              value={fmtDays(settings.vacationUsedBeforeTracking)}
              onCommit={(t) => {
                const n = Number(t.replace(',', '.'));
                if (t.trim() === '' || !Number.isFinite(n) || n < 0) return false;
                set({ vacationUsedBeforeTracking: n });
                return true;
              }}
            />
          </Field>
          <Field label="Anrechenbare Vordienstzeiten (Jahre)" hint="Für die 6. Urlaubswoche ab 25 Dienstjahren (§ 3 UrlG, IT-KV § 11)">
            <CommitInput
              type="text"
              inputMode="numeric"
              value={String(settings.creditedServiceYears)}
              onCommit={(t) => {
                const n = Number(t);
                if (t.trim() === '' || !Number.isInteger(n) || n < 0 || n > 50) return false;
                set({ creditedServiceYears: n });
                return true;
              }}
            />
          </Field>
        </div>
        <label className="check">
          <input
            type="checkbox"
            checked={settings.disabilityExtraLeave}
            onChange={(e) => set({ disabilityExtraLeave: e.target.checked })}
          />
          <span>Zusatzurlaub für begünstigte Behinderte: +3 Werktage pro Jahr (IT-KV § 12)</span>
        </label>
      </section>

      <section className="card">
        <h3>24. und 31. Dezember</h3>
        <div className="choice-list">
          {DEC_OPTIONS.map((o) => (
            <label key={o.id} className={`choice${settings.dec2431 === o.id ? ' selected' : ''}`}>
              <input type="radio" name="dec2431" checked={settings.dec2431 === o.id} onChange={() => set({ dec2431: o.id })} />
              <span>
                <strong>{o.label}</strong>
                <span className="muted small">{o.desc}</span>
              </span>
            </label>
          ))}
        </div>
        {settings.dec2431 === 'kv-noon' ? (
          <label className="check">
            <input
              type="checkbox"
              checked={settings.shortDayVacationHalf}
              onChange={(e) => set({ shortDayVacationHalf: e.target.checked })}
            />
            <span>Urlaub an diesen Tagen zählt nur als halber Urlaubstag (betriebliche Regelung)</span>
          </label>
        ) : null}
      </section>

      <section className="card">
        <h3>Design</h3>
        <div className="choice-list">
          {DESIGNS.map((o) => (
            <label key={o.id} className={`choice${design === o.id ? ' selected' : ''}`}>
              <input type="radio" name="design" checked={design === o.id} onChange={() => setDesign(o.id)} />
              <span>
                <strong>{o.label}</strong>
                <span className="muted small">{o.desc}</span>
              </span>
            </label>
          ))}
        </div>
        <p className="muted small">Gilt für diesen Browser. Daten und Berechnungen sind in allen Designs dieselben.</p>
      </section>

      <section className="card">
        <h3>Daten</h3>
        <p className="small">
          Alle Daten liegen lokal in <code>data/timelord.json</code> im TimeLord-Ordner. Vor der ersten Änderung eines
          Tages wird dort automatisch eine Sicherung unter <code>data/backups/</code> angelegt (die letzten 30 Tage).
        </p>
        <div className="button-row">
          <button className="btn" onClick={exportData}>
            <Download size={16} /> Sicherung herunterladen
          </button>
          <button className="btn" onClick={() => fileInput.current?.click()}>
            <Upload size={16} /> Sicherung einspielen
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void importData(file);
            }}
          />
        </div>
        {importMessage ? <p className="small">{importMessage}</p> : null}
      </section>
    </>
  );
}
