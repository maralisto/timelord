# TimeLord

[![6/6 Pure Vibes | Vibescale](https://vibescale.github.io/badge-bar/6.svg)](https://vibescale.github.io/#6)

English | [Deutsch](README.de.md)

Time tracking, vacation and sick leave for an Austrian employment contract under the IT-KV, the collective agreement for the IT sector.
Runs locally as a Mac app or in the browser; the data stays on your own machine. The user interface is in German.

## Screenshots

| Classic | Royal | Metro |
| :---: | :---: | :---: |
| ![TimeLord overview in the Classic design](docs/screenshots/classic.png) | ![TimeLord overview in the Royal design](docs/screenshots/royal.png) | ![TimeLord overview in the Metro design](docs/screenshots/metro.png) |

The overview page in each of the three designs, with sample data.

## Getting started

### As an app (no terminal)

```sh
npm install           # first time only
npm run app:install   # builds TimeLord.app and copies it to /Applications
```

Then open TimeLord like any other app and keep it in the Dock if you like (right-click the icon → Options → Keep in Dock). After changing the source code, quit TimeLord and run `npm run app:install` again.

`npm run app:build` only builds the app into `release/TimeLord-darwin-arm64/TimeLord.app` without installing it.

### In the browser

Double-click `TimeLord.command` in Finder, or in the terminal:

```sh
npm start     # builds the UI and opens http://localhost:4780
```

The terminal window has to stay open for as long as TimeLord is used in the browser. App and browser work on the same data file.

## Features

- **Time tracking:** entries with start, end, break and project; target and actual hours per day, week and month; running time balance.
- **Vacation:** vacation account per vacation year with entitlement, days used, planned vacation, remainder and expiry.
- **Sick leave** and other absences: care leave (Pflegefreistellung), paid leave for personal reasons (Dienstverhinderung, IT-KV § 10), time off in lieu (Zeitausgleich).
- **PDF reports:** timesheet, project report, vacation account, absences.

## Three designs

TimeLord comes in three looks that share pages, calculation logic and data file:

- **Classic:** calm and plain, with a light and a dark mode.
- **Royal:** red, black and white with slanted menus, ransom-note lettering and animations (intro, page transitions, a gliding menu highlight, cards and dialogs that fly in).
- **Metro:** black with magenta, modeled on the Zune HD and Microsoft's Metro design language: large, thin lowercase type that may be cut off at the window edge, tiles instead of cards, round icon buttons, switches instead of checkboxes, and animations (intro, page transitions as a revolving door around the left window edge, a marquee with the section names, dialogs that fold down).

Switching: in the classic design via "Royal-Design" or "Metro-Design" at the bottom of the sidebar, in the Royal and Metro designs via the switchers at the bottom of the menu, or in any design in the settings under "Design". App and browser each remember the choice separately. If "Reduce motion" is turned on in the operating system, Royal and Metro appear without animations.

## Data

| Path | Contents |
| --- | --- |
| `data/timelord.json` | all entries, absences, projects and settings |
| `data/backups/` | automatic daily backups of the last 30 days |

The `data/` folder is listed in `.gitignore`. A backup can also be downloaded and restored in the settings.

The app uses the `data/` folder of the project it was built from, so the data does not live inside the app itself. If the project is moved, the app asks for the new location on its next start. The "TimeLord" menu offers "Datenordner im Finder zeigen" (show data folder in Finder) and "Datenordner wählen …" (choose data folder) for this. The app keeps its own settings (chosen data folder, window size) in `~/Library/Application Support/TimeLord/config.json`.

## How things are calculated

The defaults are: entry date 1 May 2025, part-time Thursday and Friday at 8 hours each. All of this can be changed in the settings.

| Topic | Rule | Basis |
| --- | --- | --- |
| Public holidays | 13 statutory public holidays; if one falls on a working day, the target hours are credited. Good Friday is not a public holiday. | § 7 ARG |
| 24 Dec and 31 Dec | Normal working time ends at 12:00; the time after that is credited. Alternatively configurable: off all day or a regular working day. | IT-KV § 4 I para. 3 |
| Vacation entitlement | 30 Werktage per year of service, 36 after 25 years of service; converted to the working days per week (2 days/week = 10 working days). | § 2 para. 1 UrlG |
| Accrual | Pro rata during the first 6 months of the first year of service, in full after that; from the second year of service on, at the start of that year. | § 2 para. 2 UrlG |
| Vacation year | Year of service, counted from the entry date. | § 2 UrlG |
| Usage | Only working days per the weekly schedule, public holidays excluded; oldest entitlement first. | |
| Expiry | Two years after the end of the vacation year in which the entitlement arose. | § 4 para. 5 UrlG |
| Illness during vacation | If it lasts longer than three calendar days, the sick days do not count as vacation. | § 5 UrlG |
| Additional vacation | +3 Werktage for registered disabled employees (begünstigte Behinderte), configurable. | IT-KV § 12 |
| Warnings when booking | More than 6 hours without a 30-minute break; more than 10 or 12 hours per day. | §§ 9, 11 AZG, IT-KV § 4 II |

Terms and abbreviations:

- **Werktage:** the days Monday to Saturday, which is how Austrian law counts vacation (30 Werktage = 5 weeks).
- **ARG:** Arbeitsruhegesetz, the Austrian act on rest periods and public holidays.
- **UrlG:** Urlaubsgesetz, the Austrian act on annual leave.
- **AZG:** Arbeitszeitgesetz, the Austrian act on working time.
- **IT-KV:** the Austrian collective agreement for employees of IT service companies.

The IT-KV details are taken from the version in force on 1 January 2026. TimeLord does not calculate pay or supplements and is no substitute for advice from payroll, the Chamber of Labour (Arbeiterkammer) or a trade union.

Not covered: a change of working-time model during the employment (the weekly schedule applies to the entire period) and switching the vacation year to the calendar year.

## Development

```sh
npm run dev         # development server on http://localhost:4781
npm run app         # run the app from source without packaging it
npm test            # tests for public holidays, target/actual, vacation account and PDF generation
npm run typecheck
```

The Royal design lives in `src/royal/` (`RoyalShell.tsx` for menu, intro and page transitions, `royal.css` for everything under `:root[data-design='royal']`), the Metro design follows the same pattern in `src/metro/` (`MetroShell.tsx`, `metro.css` for everything under `:root[data-design='metro']`); `src/design.tsx` manages which design is active.

The calculation logic lives in `src/lib/` (`calc.ts` for evaluating a day, `vacation.ts` for the vacation account, `holidays.ts` for the public holidays). `server/dataStore.ts` reads and writes the data file; in the browser it is attached to `/api/data` through a small Vite plugin (`server/dataApi.ts`), in the app the Electron main process (`electron/main.ts`) answers the same requests directly, without a local server. `scripts/build-app.ts` packages the app including its icon (`electron/icon.svg`). `TIMELORD_DATA_DIR=/some/other/path` selects a different data folder, for example for trying things out.

Code comments are in English; UI text and test names are in German.

## License

MIT, see [LICENSE](LICENSE).
