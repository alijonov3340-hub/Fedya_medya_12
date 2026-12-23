import { defineConfig, type Plugin, type ViteDevServer } from 'vite';
import react from '@vitejs/plugin-react';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { readFileSync } from 'node:fs';

/** vercel.json dagi rewrite'lar (masalan /sitemap.xml → /api/app?r=sitemap, /p/:id → /api/app?r=page&p=:id) lokalda ham ishlasin */
const REWRITES: { source: string; destination: string }[] = JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf8')).rewrites || [];

function rewrite(url: string | undefined): string | undefined {
  const path = url?.split('?')[0] || '';
  for (const r of REWRITES) {
    const names: string[] = [];
    const re = new RegExp('^' + r.source.replace(/[.]/g, '\\.').replace(/:(\w+)/g, (_, n) => (names.push(n), '([^/]+)')) + '$');
    const m = re.exec(path);
    if (m) return names.reduce((d, n, i) => d.replace(`:${n}`, encodeURIComponent(decodeURIComponent(m[i + 1]))), r.destination);
  }
  return undefined;
}

/**
 * Lokal ishga tushirish (`npm run dev`): /api/* so'rovlarini Vercel funksiyalari kabi bajaradi.
 * DATABASE_URL bo'lmasa, xotiradagi Postgres (PGlite) ishlatiladi — hech narsa o'rnatish shart emas.
 */
function localApi(): Plugin {
  let dbReady: Promise<void> | null = null;
  const ensureDb = () =>
    (dbReady ??= (async () => {
      if (process.env.DATABASE_URL || (globalThis as any).__LOCAL_DB__) return;
      const { PGlite } = await import('@electric-sql/pglite');
      const pg = new PGlite(process.env.LOCAL_DB_DIR || undefined);
      await pg.waitReady;
      (globalThis as any).__LOCAL_DB__ = {
        query: async (text: string, params: unknown[] = []) => (await pg.query(text, params)).rows,
        tx: (qs: [string, unknown[]?][]) =>
          pg.transaction(async (t) => {
            const out: unknown[] = [];
            for (const [q, p] of qs) out.push((await t.query(q, p ?? [])).rows);
            return out;
          }),
      };
    })());

  const handler = (server: ViteDevServer) => async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const rw = rewrite(req.url);
    if (rw) req.url = rw;
    if (!req.url?.startsWith('/api/')) return next();
    const url = new URL(req.url, 'http://localhost');
    const name = url.pathname.replace(/^\/api\//, '').replace(/\/$/, '');
    if (!/^[a-z-]+$/.test(name)) {
      res.statusCode = 404;
      return res.end('not found');
    }
    try {
      await ensureDb();
      const mod = await server.ssrLoadModule(`/api/${name}.ts`);
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      const buf = Buffer.concat(chunks);
      // Vercel kabi: 4,5 MB dan katta so'rov JSON emas, oddiy matn bilan rad etiladi
      if (buf.length > 4.5 * 1024 * 1024) {
        res.statusCode = 413;
        return res.end('Request Entity Too Large (FUNCTION_PAYLOAD_TOO_LARGE)');
      }
      const raw = buf.toString('utf8');
      const vreq = req as any;
      vreq.query = Object.fromEntries(url.searchParams);
      vreq.body = raw && String(req.headers['content-type'] || '').includes('json') ? JSON.parse(raw) : raw || undefined;
      const vres = res as any;
      vres.status = (c: number) => ((res.statusCode = c), vres);
      vres.json = (o: unknown) => {
        if (!res.getHeader('Content-Type')) res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify(o));
        return vres;
      };
      vres.send = (b: unknown) => {
        if (b && typeof b === 'object' && !Buffer.isBuffer(b)) return vres.json(b);
        res.end(b as string);
        return vres;
      };
      await mod.default(vreq, vres);
    } catch (e) {
      console.error('[api]', e);
      if (!res.headersSent) {
        res.statusCode = 500;
        res.end('dev api error');
      }
    }
  };

  return {
    name: 'local-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(handler(server));
    },
  };
}

export default defineConfig({
  plugins: [react(), localApi()],
  server: { port: 5173, host: true },
  build: { target: 'es2020', cssTarget: 'safari14', chunkSizeWarningLimit: 700 },
});
