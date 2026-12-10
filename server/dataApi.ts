import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { createDataStore, type DataResponse } from './dataStore.ts';

const MAX_BODY_BYTES = 20 * 1024 * 1024;

/**
 * Stores the app data as a JSON file on disk (data/timelord.json) so that it does not depend
 * on browser storage. Runs in the dev and the preview server; the desktop app
 * (electron/main.ts) uses the same data store without HTTP.
 */
export function dataApi(): Plugin {
  let dataDir = path.resolve('data');
  const store = createDataStore(() => dataDir);

  function send(res: ServerResponse, { status, body, rev }: DataResponse) {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    if (rev !== undefined) res.setHeader('X-Data-Rev', rev);
    res.end(JSON.stringify(body));
  }

  function handle(req: IncomingMessage, res: ServerResponse, next: () => void) {
    if ((req.url ?? '').split('?')[0] !== '/api/data') return next();

    // Only the app itself may read/write, not some other website in the same browser.
    const origin = req.headers.origin;
    if (origin) {
      let sameHost = false;
      try {
        sameHost = new URL(origin).host === req.headers.host;
      } catch {
        sameHost = false;
      }
      if (!sameHost) return send(res, { status: 403, body: { error: 'Fremde Herkunft abgelehnt' } });
    }

    if (req.method === 'GET') return send(res, store.read());

    if (req.method === 'PUT') {
      if (!String(req.headers['content-type'] ?? '').startsWith('application/json')) {
        return send(res, { status: 415, body: { error: 'application/json erwartet' } });
      }
      const chunks: Buffer[] = [];
      let size = 0;
      let aborted = false;
      req.on('data', (chunk: Buffer) => {
        if (aborted) return;
        size += chunk.length;
        if (size > MAX_BODY_BYTES) {
          aborted = true;
          send(res, { status: 413, body: { error: 'Daten zu groß' } });
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => {
        if (aborted) return;
        const rev = req.headers['x-data-rev'];
        send(res, store.save(Buffer.concat(chunks).toString('utf8'), typeof rev === 'string' ? rev : undefined));
      });
      return;
    }

    send(res, { status: 405, body: { error: 'Methode nicht erlaubt' } });
  }

  return {
    name: 'timelord-data-api',
    configResolved(config) {
      dataDir = process.env.TIMELORD_DATA_DIR
        ? path.resolve(process.env.TIMELORD_DATA_DIR)
        : path.join(config.root, 'data');
    },
    configureServer(server) {
      server.middlewares.use(handle);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handle);
    },
  };
}
