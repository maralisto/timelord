/**
 * Hauptprozess der Desktop-App: zeigt die gebaute Oberfläche (dist/) in einem eigenen Fenster
 * und beantwortet deren Anfragen an /api/data direkt aus dem Datenordner – ohne lokalen Server
 * und ohne Terminal.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { BrowserWindow, Menu, app, dialog, net, protocol, shell, type MenuItemConstructorOptions } from 'electron';
import { createDataStore, type DataResponse } from '../server/dataStore.ts';

const SCHEME = 'timelord';
const APP_URL = `${SCHEME}://app/`;

app.setName('TimeLord');

// Wie http(s) behandeln, damit fetch(), localStorage und Modul-Skripte wie im Browser funktionieren.
protocol.registerSchemesAsPrivileged([
  { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

/** Was sich die App selbst merkt, in ~/Library/Application Support/TimeLord/config.json. */
interface AppConfig {
  dataDir?: string;
  window?: { width: number; height: number };
}

const configFile = () => path.join(app.getPath('userData'), 'config.json');

function readConfig(): AppConfig {
  try {
    return JSON.parse(fs.readFileSync(configFile(), 'utf8')) as AppConfig;
  } catch {
    return {};
  }
}

function updateConfig(patch: AppConfig) {
  fs.mkdirSync(path.dirname(configFile()), { recursive: true });
  fs.writeFileSync(configFile(), JSON.stringify({ ...readConfig(), ...patch }, null, 2), 'utf8');
}

let dataDir = '';
const store = createDataStore(() => dataDir);

/** Der Datenordner des Projekts, aus dem die App gebaut wurde (legt scripts/build-app.ts ab). */
function dataDirFromBuild(): string | undefined {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(app.getAppPath(), 'package.json'), 'utf8')) as {
      timelordDataDir?: unknown;
    };
    return typeof pkg.timelordDataDir === 'string' ? pkg.timelordDataDir : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Reihenfolge: TIMELORD_DATA_DIR, dann der in der App gewählte Ordner, dann data/ im Projekt,
 * sonst ein eigener Ordner neben config.json. `expected` heißt: In diesem Ordner liegen schon
 * Daten, er muss also vorhanden sein.
 */
function resolveDataDir(): { dir: string; expected: boolean } {
  if (process.env.TIMELORD_DATA_DIR) return { dir: path.resolve(process.env.TIMELORD_DATA_DIR), expected: false };
  const chosen = readConfig().dataDir;
  if (chosen) return { dir: chosen, expected: true };
  if (!app.isPackaged) return { dir: path.join(app.getAppPath(), 'data'), expected: false };
  const fromBuild = dataDirFromBuild();
  if (fromBuild) return { dir: fromBuild, expected: true };
  return { dir: path.join(app.getPath('userData'), 'data'), expected: false };
}

async function pickDataDir(): Promise<string | undefined> {
  const { filePaths } = await dialog.showOpenDialog({
    title: 'Datenordner wählen',
    message: 'Ordner mit timelord.json wählen – oder einen leeren Ordner für einen neuen Datenbestand.',
    buttonLabel: 'Verwenden',
    defaultPath: dataDir || undefined,
    properties: ['openDirectory', 'createDirectory'],
  });
  return filePaths[0];
}

/**
 * Legt den Datenordner fest. Fehlt ein Ordner, in dem schon Daten liegen müssten, fragt die App
 * nach, statt stillschweigend mit einem leeren Datenbestand neu anzufangen.
 */
async function initDataDir(): Promise<boolean> {
  const { dir, expected } = resolveDataDir();
  dataDir = dir;
  while (expected && !fs.existsSync(dataDir)) {
    const { response } = await dialog.showMessageBox({
      type: 'warning',
      message: 'Der Datenordner wurde nicht gefunden',
      detail: `${dataDir}\n\nTimeLord erwartet seine Daten in diesem Ordner. Wurde er verschoben, bitte den neuen Ort wählen.`,
      buttons: ['Ordner wählen …', 'Beenden'],
      defaultId: 0,
      cancelId: 1,
    });
    if (response === 1) return false;
    const picked = await pickDataDir();
    if (picked) {
      dataDir = picked;
      updateConfig({ dataDir: picked });
    }
  }
  return true;
}

async function changeDataDir() {
  const picked = await pickDataDir();
  if (!picked || picked === dataDir) return;
  dataDir = picked;
  updateConfig({ dataDir: picked });
  // Neu laden, damit die Oberfläche die Daten aus dem neuen Ordner holt.
  BrowserWindow.getAllWindows()[0]?.reload();
}

function json({ status, body, rev }: DataResponse): Response {
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  if (rev !== undefined) headers.set('X-Data-Rev', rev);
  return new Response(JSON.stringify(body), { status, headers });
}

async function handleRequest(request: Request): Promise<Response> {
  const { pathname } = new URL(request.url);

  if (pathname === '/api/data') {
    if (request.method === 'GET') return json(store.read());
    if (request.method === 'PUT') {
      return json(store.save(await request.text(), request.headers.get('X-Data-Rev') ?? undefined));
    }
    return json({ status: 405, body: { error: 'Methode nicht erlaubt' } });
  }

  // Alles andere ist die gebaute Oberfläche.
  const root = path.join(app.getAppPath(), 'dist');
  try {
    const file = path.join(root, pathname === '/' ? 'index.html' : decodeURIComponent(pathname));
    if (file.startsWith(root + path.sep)) return await net.fetch(pathToFileURL(file).toString());
  } catch {
    // Datei fehlt oder der Pfad ist ungültig.
  }
  return new Response('Nicht gefunden', { status: 404 });
}

function createWindow() {
  const size = readConfig().window;
  const win = new BrowserWindow({
    width: size?.width ?? 1280,
    height: size?.height ?? 860,
    minWidth: 480,
    minHeight: 480,
    show: false,
  });
  win.once('ready-to-show', () => win.show());
  win.on('close', () => {
    const { width, height } = win.getNormalBounds();
    updateConfig({ window: { width, height } });
  });

  // Das Fenster zeigt nur TimeLord selbst: keine weiteren Fenster, keine fremden Seiten.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(APP_URL)) event.preventDefault();
  });

  void win.loadURL(APP_URL);
}

function buildMenu(): Menu {
  const template: MenuItemConstructorOptions[] = [
    {
      label: 'TimeLord',
      submenu: [
        { role: 'about', label: 'Über TimeLord' },
        { type: 'separator' },
        { label: 'Datenordner im Finder zeigen', click: () => void shell.openPath(dataDir) },
        { label: 'Datenordner wählen …', click: () => void changeDataDir() },
        { type: 'separator' },
        { role: 'hide', label: 'TimeLord ausblenden' },
        { role: 'hideOthers', label: 'Andere ausblenden' },
        { role: 'unhide', label: 'Alle einblenden' },
        { type: 'separator' },
        { role: 'quit', label: 'TimeLord beenden' },
      ],
    },
    {
      label: 'Bearbeiten',
      submenu: [
        { role: 'undo', label: 'Widerrufen' },
        { role: 'redo', label: 'Wiederholen' },
        { type: 'separator' },
        { role: 'cut', label: 'Ausschneiden' },
        { role: 'copy', label: 'Kopieren' },
        { role: 'paste', label: 'Einsetzen' },
        { role: 'selectAll', label: 'Alles auswählen' },
      ],
    },
    {
      label: 'Darstellung',
      submenu: [
        { role: 'reload', label: 'Neu laden' },
        { type: 'separator' },
        { role: 'resetZoom', label: 'Originalgröße' },
        { role: 'zoomIn', label: 'Vergrößern' },
        { role: 'zoomOut', label: 'Verkleinern' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Vollbild' },
      ],
    },
    {
      label: 'Fenster',
      submenu: [
        { role: 'minimize', label: 'Im Dock ablegen' },
        { role: 'zoom', label: 'Zoomen' },
        { role: 'close', label: 'Fenster schließen' },
      ],
    },
  ];
  return Menu.buildFromTemplate(template);
}

// Ein-Fenster-App: Mit dem Fenster endet auch die App.
app.on('window-all-closed', () => app.quit());

void app.whenReady().then(async () => {
  protocol.handle(SCHEME, handleRequest);
  Menu.setApplicationMenu(buildMenu());
  if (await initDataDir()) createWindow();
  else app.quit();
});
