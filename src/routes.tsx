import { Clock, FileText, FolderKanban, LayoutDashboard, Settings, Thermometer, TreePalm } from 'lucide-react';
import { lazy, useEffect, useState, type ComponentType, type KeyboardEvent } from 'react';
import { AbsencesPage } from './pages/AbsencesPage';
import { Dashboard } from './pages/Dashboard';
import { ProjectsPage } from './pages/ProjectsPage';
import { SettingsPage } from './pages/SettingsPage';
import { TimesPage } from './pages/TimesPage';
import { VacationPage } from './pages/VacationPage';
import { useStore, type SaveState } from './store';

// Die PDF-Bibliothek ist groß und wird erst mit der Berichte-Seite geladen.
const ReportsPage = lazy(() => import('./pages/ReportsPage').then((m) => ({ default: m.ReportsPage })));

export const ROUTES: { id: string; label: string; icon: ComponentType<{ size?: number }>; page: ComponentType }[] = [
  { id: 'uebersicht', label: 'Übersicht', icon: LayoutDashboard, page: Dashboard },
  { id: 'zeiten', label: 'Zeiterfassung', icon: Clock, page: TimesPage },
  { id: 'urlaub', label: 'Urlaub', icon: TreePalm, page: VacationPage },
  { id: 'krankenstand', label: 'Krankenstand', icon: Thermometer, page: AbsencesPage },
  { id: 'projekte', label: 'Projekte', icon: FolderKanban, page: ProjectsPage },
  { id: 'berichte', label: 'Berichte', icon: FileText, page: ReportsPage },
  { id: 'einstellungen', label: 'Einstellungen', icon: Settings, page: SettingsPage },
];

export function useRoute(): string {
  const read = () => window.location.hash.replace(/^#\/?/, '');
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const onChange = () => setRoute(read());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return ROUTES.some((r) => r.id === route) ? route : 'uebersicht';
}

/** Pfeiltasten wandern durchs Menü wie mit einem Steuerkreuz (Royal- und Metro-Design). */
export function onMenuKey(e: KeyboardEvent<HTMLElement>): void {
  const step = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
  if (step === 0) return;
  const links = [...e.currentTarget.querySelectorAll<HTMLAnchorElement>('a')];
  const at = links.indexOf(document.activeElement as HTMLAnchorElement);
  if (at < 0) return;
  e.preventDefault();
  links[(at + step + links.length) % links.length].focus();
}

export const SAVE_LABEL: Record<SaveState, string> = {
  saved: 'Gespeichert',
  saving: 'Speichert …',
  error: 'Nicht gespeichert',
  conflict: 'Nicht gespeichert',
};

/** Hinweise, wenn die letzte Änderung nicht auf der Platte angekommen ist. */
export function SaveNotices() {
  const { saveState, retrySave } = useStore();
  if (saveState === 'conflict') {
    return (
      <div className="notice notice-warn save-error">
        TimeLord ist in einem anderen Fenster offen und hat dort neuere Daten gespeichert. Änderungen in diesem
        Fenster werden nicht mehr gespeichert.
        <button className="btn btn-sm" onClick={() => window.location.reload()}>
          Neu laden
        </button>
      </div>
    );
  }
  if (saveState === 'error') {
    return (
      <div className="notice notice-warn save-error">
        Die letzte Änderung konnte nicht gespeichert werden. Läuft TimeLord noch im Terminal?
        <button className="btn btn-sm" onClick={retrySave}>
          Erneut speichern
        </button>
      </div>
    );
  }
  return null;
}
