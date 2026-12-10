import type { Absence, AbsenceType, AppData, ISODate, Settings, TimeEntry } from '../types';
import { defaultSettings } from './defaults';

// Test helpers: standard case with entry date 1 May 2025, Thu + Fri at 8 hours each.

let counter = 0;
const nextId = () => `t${++counter}`;

export function makeData(settings: Partial<Settings> = {}, parts: Partial<AppData> = {}): AppData {
  return {
    version: 1,
    settings: { ...defaultSettings('2025-05-01'), ...settings },
    projects: [{ id: 'p1', name: 'Projekt A', client: 'Kunde A', color: '#4f46e5', archived: false }],
    entries: [],
    absences: [],
    ...parts,
  };
}

export function entry(date: ISODate, start: string, end: string, breakMin = 0, projectId = 'p1'): TimeEntry {
  return { id: nextId(), date, start, end, breakMin, projectId, note: '' };
}

export function absence(type: AbsenceType, from: ISODate, to: ISODate = from, halfDay = false): Absence {
  return { id: nextId(), type, from, to, halfDay, note: '' };
}
