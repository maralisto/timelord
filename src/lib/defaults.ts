import type { Absence, AppData, ISODate, Project, Settings, TimeEntry } from '../types';
import { isValidISO } from './dates';

export const PROJECT_COLORS = ['#4f46e5', '#0e9f6e', '#d97706', '#e11d48', '#0891b2', '#7c3aed', '#65a30d', '#db2777'];

export function uid(): string {
  return crypto.randomUUID();
}

/** Voreinstellung: Eintritt 1.5.2025, Teilzeit Do + Fr je 8 Stunden, IT-KV. */
export function defaultSettings(today: ISODate): Settings {
  return {
    employeeName: '',
    employer: '',
    entryDate: '2025-05-01',
    weeklyMinutes: [0, 0, 0, 480, 480, 0, 0],
    regularStart: '08:00',
    defaultBreakMin: 30,
    trackingStart: today,
    openingBalanceMin: 0,
    creditedServiceYears: 0,
    disabilityExtraLeave: false,
    vacationUsedBeforeTracking: 0,
    dec2431: 'kv-noon',
    shortDayVacationHalf: false,
  };
}

export function defaultData(today: ISODate): AppData {
  return {
    version: 1,
    settings: defaultSettings(today),
    projects: [{ id: uid(), name: 'Allgemein', client: '', color: PROJECT_COLORS[0], archived: false }],
    entries: [],
    absences: [],
  };
}

/** Geladene oder importierte Daten auf das aktuelle Format bringen; wirft bei unbrauchbarem Inhalt. */
export function normalize(raw: unknown, today: ISODate): AppData {
  if (!raw || typeof raw !== 'object') throw new Error('Keine gültigen TimeLord-Daten.');
  const r = raw as Partial<AppData>;
  if (!Array.isArray(r.projects) || !Array.isArray(r.entries) || !Array.isArray(r.absences)) {
    throw new Error('Keine gültigen TimeLord-Daten.');
  }
  const base = defaultSettings(today);
  const settings: Settings = { ...base, ...(r.settings ?? {}) };
  if (!Array.isArray(settings.weeklyMinutes) || settings.weeklyMinutes.length !== 7) {
    settings.weeklyMinutes = base.weeklyMinutes;
  }
  if (!isValidISO(settings.entryDate)) settings.entryDate = base.entryDate;
  if (!isValidISO(settings.trackingStart)) settings.trackingStart = base.trackingStart;
  return {
    version: 1,
    settings,
    projects: r.projects as Project[],
    entries: (r.entries as TimeEntry[]).filter((e) => isValidISO(e.date)),
    absences: (r.absences as Absence[]).filter((a) => isValidISO(a.from) && isValidISO(a.to)),
  };
}
