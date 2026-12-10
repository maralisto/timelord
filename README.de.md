# TimeLord

[![6/6 Pure Vibes | Vibescale](https://vibescale.github.io/badge-bar/6.svg)](https://vibescale.github.io/#6)

[English](README.md) | Deutsch

Zeiterfassung, Urlaub und Krankenstand für ein österreichisches Dienstverhältnis nach IT-KV.
Läuft lokal als Mac-App oder im Browser, die Daten bleiben auf dem eigenen Rechner.

## Screenshots

| Klassisch | Royal | Metro |
| :---: | :---: | :---: |
| ![TimeLord-Übersicht im klassischen Design](docs/screenshots/classic.png) | ![TimeLord-Übersicht im Royal-Design](docs/screenshots/royal.png) | ![TimeLord-Übersicht im Metro-Design](docs/screenshots/metro.png) |

Die Übersicht in jedem der drei Designs, mit Beispieldaten.

## Starten

### Als App (ohne Terminal)

```sh
npm install           # nur beim ersten Mal
npm run app:install   # baut TimeLord.app und kopiert sie nach /Applications
```

Danach TimeLord wie jede andere App öffnen und bei Bedarf im Dock behalten (Rechtsklick auf das Symbol → Optionen → Im Dock behalten). Nach Änderungen am Quelltext `npm run app:install` erneut ausführen, vorher TimeLord beenden.

`npm run app:build` baut die App nur nach `release/TimeLord-darwin-arm64/TimeLord.app`, ohne sie zu installieren.

### Im Browser

Doppelklick auf `TimeLord.command` im Finder, oder im Terminal:

```sh
npm start     # baut die Oberfläche und öffnet http://localhost:4780
```

Das Terminalfenster muss offen bleiben, solange TimeLord im Browser benutzt wird. App und Browser arbeiten auf derselben Datendatei.

## Funktionen

- **Zeiterfassung:** Buchungen mit Beginn, Ende, Pause und Projekt; Soll/Ist je Tag, Woche und Monat; laufender Zeitsaldo.
- **Urlaub:** Urlaubskonto je Urlaubsjahr mit Anspruch, Verbrauch, geplantem Urlaub, Rest und Verjährung.
- **Krankenstand** und weitere Abwesenheiten: Pflegefreistellung, Dienstverhinderung (IT-KV § 10), Zeitausgleich.
- **Berichte als PDF:** Arbeitszeitnachweis, Projektbericht, Urlaubskonto, Abwesenheiten.

## Drei Designs

TimeLord gibt es in drei Aufmachungen, die sich Seiten, Rechenlogik und Datendatei teilen:

- **Klassisch:** ruhig und sachlich, mit hellem und dunklem Modus.
- **Royal:** Rot, Schwarz und Weiß mit schräg geschnittenen Menüs, Schnipsel-Schrift und Animationen (Intro, Seitenwechsel, gleitende Menümarkierung, einfliegende Karten und Dialoge).
- **Metro:** Schwarz mit Magenta, angelehnt an den Zune HD und Microsofts Metro-Designsprache: große, dünne Schrift in Kleinbuchstaben, die am Fensterrand angeschnitten sein darf, Kacheln statt Karten, runde Symbol-Buttons, Schalter statt Kästchen und Animationen (Intro, Seitenwechsel als Drehtür um die linke Fensterkante, Laufschrift mit den Bereichsnamen, herunterklappende Dialoge).

Umschalten: im klassischen Design über „Royal-Design“ bzw. „Metro-Design“ unten in der Seitenleiste, im Royal- und im Metro-Design über die Umschalter unten im Menü, oder jeweils in den Einstellungen unter „Design“. Die Wahl merken sich App und Browser jeweils für sich. Wer im Betriebssystem „Bewegung reduzieren“ eingestellt hat, sieht Royal und Metro ohne Animationen.

## Daten

| Pfad | Inhalt |
| --- | --- |
| `data/timelord.json` | alle Buchungen, Abwesenheiten, Projekte und Einstellungen |
| `data/backups/` | automatische Tagessicherungen der letzten 30 Tage |

Der Ordner `data/` steht in `.gitignore`. Eine Sicherung lässt sich auch in den Einstellungen herunterladen und wieder einspielen.

Die App benutzt den Ordner `data/` des Projekts, aus dem sie gebaut wurde – die Daten liegen also nicht in der App selbst. Wird das Projekt verschoben, fragt die App beim nächsten Start nach dem neuen Ort. Im Menü „TimeLord“ gibt es dazu „Datenordner im Finder zeigen“ und „Datenordner wählen …“. Ihre eigenen Einstellungen (gewählter Datenordner, Fenstergröße) merkt sich die App in `~/Library/Application Support/TimeLord/config.json`.

## Wie gerechnet wird

Voreingestellt ist: Eintritt 1.5.2025, Teilzeit Donnerstag und Freitag je 8 Stunden. Alles davon lässt sich in den Einstellungen ändern.

| Thema | Regel | Grundlage |
| --- | --- | --- |
| Feiertage | 13 gesetzliche Feiertage; fällt einer auf einen Arbeitstag, werden die Soll-Stunden gutgeschrieben. Der Karfreitag ist kein Feiertag. | § 7 ARG |
| 24.12. und 31.12. | Normalarbeitszeit endet um 12:00; die Zeit danach wird gutgeschrieben. Alternativ einstellbar: ganztägig frei oder normaler Arbeitstag. | IT-KV § 4 I Abs 3 |
| Urlaubsausmaß | 30 Werktage je Arbeitsjahr, nach 25 Dienstjahren 36; umgerechnet auf die Arbeitstage pro Woche (2 Tage/Woche = 10 Arbeitstage). | § 2 Abs 1 UrlG |
| Entstehen | In den ersten 6 Monaten des ersten Arbeitsjahres anteilig, danach voll; ab dem zweiten Arbeitsjahr mit dessen Beginn. | § 2 Abs 2 UrlG |
| Urlaubsjahr | Arbeitsjahr ab dem Eintrittsdatum. | § 2 UrlG |
| Verbrauch | Nur Arbeitstage laut Wochenplan, Feiertage ausgenommen; ältester Anspruch zuerst. | |
| Verjährung | Zwei Jahre nach Ende des Urlaubsjahres, in dem der Anspruch entstanden ist. | § 4 Abs 5 UrlG |
| Krankheit im Urlaub | Dauert sie länger als drei Kalendertage, zählen die Krankheitstage nicht als Urlaub. | § 5 UrlG |
| Zusatzurlaub | +3 Werktage für begünstigte Behinderte (einstellbar). | IT-KV § 12 |
| Hinweise beim Buchen | Mehr als 6 Stunden ohne 30 Minuten Pause; mehr als 10 bzw. 12 Stunden pro Tag. | §§ 9, 11 AZG, IT-KV § 4 II |

Die IT-KV-Angaben stammen aus der Fassung mit Stand 1.1.2026. TimeLord rechnet keine Entgelte oder Zuschläge und ersetzt keine Auskunft von Lohnverrechnung, Arbeiterkammer oder Gewerkschaft.

Nicht abgebildet: Wechsel des Arbeitszeitmodells im laufenden Dienstverhältnis (der Wochenplan gilt für den gesamten Zeitraum) und die Umstellung des Urlaubsjahres auf das Kalenderjahr.

## Entwicklung

```sh
npm run dev         # Entwicklungsserver auf http://localhost:4781
npm run app         # App aus dem Quellstand starten, ohne sie zu paketieren
npm test            # Tests für Feiertage, Soll/Ist, Urlaubskonto und PDF-Erzeugung
npm run typecheck
```

Das Royal-Design liegt in `src/royal/` (`RoyalShell.tsx` für Menü, Intro und Seitenwechsel, `royal.css` für alles unter `:root[data-design='royal']`), das Metro-Design nach demselben Muster in `src/metro/` (`MetroShell.tsx`, `metro.css` für alles unter `:root[data-design='metro']`); welches Design gilt, verwaltet `src/design.tsx`.

Die Rechenlogik liegt in `src/lib/` (`calc.ts` für die Tagesbewertung, `vacation.ts` für das Urlaubskonto, `holidays.ts` für die Feiertage). Die Datendatei liest und schreibt `server/dataStore.ts`; im Browser hängt sie über ein kleines Vite-Plugin (`server/dataApi.ts`) an `/api/data`, in der App beantwortet der Electron-Hauptprozess (`electron/main.ts`) dieselben Anfragen direkt, ohne lokalen Server. `scripts/build-app.ts` paketiert die App samt Symbol (`electron/icon.svg`). Mit `TIMELORD_DATA_DIR=/anderer/pfad` lässt sich ein anderer Datenordner verwenden, etwa zum Ausprobieren.

Kommentare im Code sind englisch; Texte der Oberfläche und Testnamen sind deutsch.

## Lizenz

MIT, siehe [LICENSE](LICENSE).
