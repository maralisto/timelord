import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { makeCtx, type Ctx } from './lib/calc';
import { todayISO } from './lib/dates';
import { defaultData, normalize } from './lib/defaults';
import type { AppData, ISODate } from './types';

/** 'conflict': Ein anderes Fenster hat inzwischen neuere Daten gespeichert. */
export type SaveState = 'saved' | 'saving' | 'error' | 'conflict';

interface Store {
  data: AppData;
  /** Berechnungskontext zu den aktuellen Daten (mit Tages-Cache). */
  ctx: Ctx;
  today: ISODate;
  saveState: SaveState;
  update: (fn: (data: AppData) => AppData) => void;
  replaceAll: (data: AppData) => void;
  retrySave: () => void;
}

const StoreContext = createContext<Store | null>(null);

export function useStore(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error('StoreProvider fehlt');
  return store;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [today, setToday] = useState(todayISO);

  const current = useRef<AppData | null>(null);
  const pending = useRef<AppData | null>(null);
  const saving = useRef(false);
  const revision = useRef('0');

  // Speichert immer den jeweils neuesten Stand; parallele Änderungen werden zusammengefasst.
  const flush = useCallback(async () => {
    if (saving.current) return;
    saving.current = true;
    while (pending.current) {
      const snapshot = pending.current;
      pending.current = null;
      setSaveState('saving');
      try {
        const res = await fetch('/api/data', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', 'X-Data-Rev': revision.current },
          body: JSON.stringify(snapshot),
        });
        if (res.status === 409) {
          setSaveState('conflict');
          break;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        revision.current = ((await res.json()) as { rev: string }).rev;
        setSaveState('saved');
      } catch {
        setSaveState('error');
        break;
      }
    }
    saving.current = false;
  }, []);

  const commit = useCallback(
    (next: AppData) => {
      current.current = next;
      pending.current = next;
      setData(next);
      void flush();
    },
    [flush],
  );

  useEffect(() => {
    let cancelled = false;
    fetch('/api/data')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        if (!cancelled) revision.current = res.headers.get('X-Data-Rev') ?? '0';
        return res.json() as Promise<unknown>;
      })
      .then((raw) => {
        if (cancelled) return;
        if (raw === null) {
          // Erster Start: Voreinstellung gleich speichern, damit der Erfassungsbeginn feststeht.
          commit(defaultData(todayISO()));
        } else {
          const loaded = normalize(raw, todayISO());
          current.current = loaded;
          setData(loaded);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      cancelled = true;
    };
  }, [commit]);

  // Datumswechsel über Mitternacht mitbekommen.
  useEffect(() => {
    const timer = setInterval(() => setToday(todayISO()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const update = useCallback(
    (fn: (data: AppData) => AppData) => {
      if (current.current) commit(fn(current.current));
    },
    [commit],
  );

  const retrySave = useCallback(() => {
    if (current.current) commit(current.current);
  }, [commit]);

  const ctx = useMemo(() => (data ? makeCtx(data) : null), [data]);

  if (loadError) {
    return (
      <div className="boot">
        <h1>TimeLord</h1>
        <p>Die Daten konnten nicht geladen werden ({loadError}).</p>
        <p className="muted">
          TimeLord muss als App oder über <code>npm start</code> laufen, damit die Datendatei gelesen werden kann.
        </p>
      </div>
    );
  }
  if (!data || !ctx) return <div className="boot muted">TimeLord lädt …</div>;

  return (
    <StoreContext.Provider value={{ data, ctx, today, saveState, update, replaceAll: commit, retrySave }}>
      {children}
    </StoreContext.Provider>
  );
}
