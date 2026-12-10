/** Calendar date as 'YYYY-MM-DD' (no time zone). */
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
  /** Only for vacation and only for single-day entries. */
  halfDay: boolean;
  note: string;
}

/**
 * Handling of 24 Dec and 31 Dec:
 * - 'kv-noon': normal working time ends at 12:00 (IT-KV § 4 I para. 3)
 * - 'free':    paid day off all day (more favorable company arrangement)
 * - 'normal':  regular working days
 */
export type Dec2431Mode = 'kv-noon' | 'free' | 'normal';

export interface Settings {
  employeeName: string;
  employer: string;
  /** Entry date = start of the year of service and of the vacation year. */
  entryDate: ISODate;
  /** Target minutes per weekday, index 0 = Monday … 6 = Sunday. */
  weeklyMinutes: number[];
  /** Usual start of work 'HH:MM'. */
  regularStart: string;
  defaultBreakMin: number;
  /** Target and time balance count from this day on. */
  trackingStart: ISODate;
  /** Time balance carried over at the tracking start, in minutes. */
  openingBalanceMin: number;
  /** Creditable prior service/training periods in years (§ 3 UrlG, IT-KV § 11). */
  creditedServiceYears: number;
  /** Additional vacation for registered disabled employees: +3 Werktage (IT-KV § 12). */
  disabilityExtraLeave: boolean;
  /** Vacation days used before the tracking start that are not entered individually. */
  vacationUsedBeforeTracking: number;
  dec2431: Dec2431Mode;
  /** Vacation on 24 Dec / 31 Dec counts as only half a vacation day (company arrangement). */
  shortDayVacationHalf: boolean;
}

export interface AppData {
  version: 1;
  settings: Settings;
  projects: Project[];
  entries: TimeEntry[];
  absences: Absence[];
}
