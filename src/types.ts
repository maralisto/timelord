/** Kalenderdatum als 'YYYY-MM-DD' (ohne Zeitzone). */
export type ISODate = string;

export type AbsenceType = 'urlaub' | 'krank' | 'pflege' | 'dienstverhinderung' | 'zeitausgleich';

export interface Project {
  id: string;
  name: string;
  client: string;
  color: string;
  archived: boolean;
}

export interface TimeEntry {
  id: string;
  date: ISODate;
  /** 'HH:MM' */
  start: string;
  /** 'HH:MM' */
  end: string;
  breakMin: number;
  projectId: string;
  note: string;
}

export interface Absence {
  id: string;
  type: AbsenceType;
  from: ISODate;
  to: ISODate;
  /** Nur bei Urlaub und nur für eintägige Einträge. */
  halfDay: boolean;
  note: string;
}

/**
 * Behandlung von 24.12. und 31.12.:
 * - 'kv-noon': Normalarbeitszeit endet um 12:00 (IT-KV § 4 I Abs 3)
 * - 'free':    ganztägig bezahlt frei (betriebliche Besserstellung)
 * - 'normal':  normale Arbeitstage
 */
export type Dec2431Mode = 'kv-noon' | 'free' | 'normal';

export interface Settings {
  employeeName: string;
  employer: string;
  /** Eintrittsdatum = Beginn des Arbeits- und Urlaubsjahres. */
  entryDate: ISODate;
  /** Soll-Minuten je Wochentag, Index 0 = Montag … 6 = Sonntag. */
  weeklyMinutes: number[];
  /** Üblicher Arbeitsbeginn 'HH:MM'. */
  regularStart: string;
  defaultBreakMin: number;
  /** Ab diesem Tag zählen Soll und Zeitsaldo. */
  trackingStart: ISODate;
  /** Übertrag des Zeitsaldos zum Erfassungsbeginn, in Minuten. */
  openingBalanceMin: number;
  /** Anrechenbare Vordienst-/Ausbildungszeiten in Jahren (§ 3 UrlG, IT-KV § 11). */
  creditedServiceYears: number;
  /** Zusatzurlaub für begünstigte Behinderte: +3 Werktage (IT-KV § 12). */
  disabilityExtraLeave: boolean;
  /** Vor Erfassungsbeginn verbrauchte, nicht einzeln eingetragene Urlaubstage. */
  vacationUsedBeforeTracking: number;
  dec2431: Dec2431Mode;
  /** Urlaub am 24.12./31.12. zählt nur als halber Urlaubstag (betriebliche Regelung). */
  shortDayVacationHalf: boolean;
}

export interface AppData {
  version: 1;
  settings: Settings;
  projects: Project[];
  entries: TimeEntry[];
  absences: Absence[];
}
