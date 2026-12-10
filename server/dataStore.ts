import fs from 'node:fs';
import path from 'node:path';

const KEEP_BACKUPS = 30;

/** Antwort auf eine Datenanfrage, unabhängig davon, ob sie über HTTP oder in der App ankommt. */
export interface DataResponse {
  status: number;
  body: unknown;
  /** Stand der Datendatei; wird als `X-Data-Rev` mitgeschickt. */
  rev?: string;
}

/**
 * Liest und schreibt die App-Daten als JSON-Datei (timelord.json) im Datenordner.
 * Der Ordner wird bei jedem Zugriff neu erfragt, weil er sich zur Laufzeit ändern kann.
 */
export function createDataStore(dataDir: () => string) {
  const dataFile = () => path.join(dataDir(), 'timelord.json');
  /** Stand der Datendatei; damit fallen Schreibversuche aus einem veralteten Fenster auf. */
  const revision = () => (fs.existsSync(dataFile()) ? String(fs.statSync(dataFile()).mtimeMs) : '0');

  /** Vor dem ersten Schreiben eines Tages den Vortagesstand sichern. */
  function backupOncePerDay() {
    if (!fs.existsSync(dataFile())) return;
    const now = new Date();
    const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const backupDir = path.join(dataDir(), 'backups');
    const target = path.join(backupDir, `timelord-${stamp}.json`);
    if (fs.existsSync(target)) return;
    fs.mkdirSync(backupDir, { recursive: true });
    fs.copyFileSync(dataFile(), target);
    const old = fs
      .readdirSync(backupDir)
      .filter((f) => /^timelord-\d{4}-\d{2}-\d{2}\.json$/.test(f))
      .sort()
      .slice(0, -KEEP_BACKUPS);
    for (const f of old) fs.unlinkSync(path.join(backupDir, f));
  }

  function write(json: string) {
    fs.mkdirSync(dataDir(), { recursive: true });
    backupOncePerDay();
    const tmp = `${dataFile()}.tmp`;
    fs.writeFileSync(tmp, json, 'utf8');
    fs.renameSync(tmp, dataFile());
  }

  function looksLikeAppData(value: unknown): boolean {
    if (!value || typeof value !== 'object') return false;
    const v = value as Record<string, unknown>;
    return (
      typeof v.settings === 'object' &&
      v.settings !== null &&
      Array.isArray(v.projects) &&
      Array.isArray(v.entries) &&
      Array.isArray(v.absences)
    );
  }

  return {
    /** Liefert die gespeicherten Daten, oder `null`, solange es noch keine Datendatei gibt. */
    read(): DataResponse {
      try {
        const rev = revision();
        if (!fs.existsSync(dataFile())) return { status: 200, body: null, rev };
        return { status: 200, body: JSON.parse(fs.readFileSync(dataFile(), 'utf8')), rev };
      } catch (err) {
        return { status: 500, body: { error: `Datendatei nicht lesbar: ${String(err)}` } };
      }
    },

    /** Speichert `json`, sofern `rev` noch dem Stand der Datendatei entspricht. */
    save(json: string, rev: string | undefined): DataResponse {
      try {
        const parsed: unknown = JSON.parse(json);
        if (!looksLikeAppData(parsed)) return { status: 400, body: { error: 'Unerwartetes Datenformat' } };
        if (rev !== revision()) {
          return { status: 409, body: { error: 'Die Daten wurden inzwischen an anderer Stelle geändert' } };
        }
        write(JSON.stringify(parsed, null, 2));
        return { status: 200, body: { ok: true, rev: revision() } };
      } catch (err) {
        return { status: 400, body: { error: `Speichern fehlgeschlagen: ${String(err)}` } };
      }
    },
  };
}
