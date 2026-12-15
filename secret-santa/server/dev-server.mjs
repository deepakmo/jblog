// Local stand-in for the Netlify Function + Netlify Database, for development
// and browser tests: `npm run dev:api` (Vite forwards /api here).
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { NetlifyDB } from '@netlify/database-dev';
import pg from 'pg';
import { createApi } from './api.js';

const PORT = Number(process.env.API_PORT || 8787);
const db = new NetlifyDB({ directory: process.env.DB_DIR, logger: () => {} });
const url = await db.start();
await db.applyMigrations(fileURLToPath(new URL('../netlify/database/migrations', import.meta.url)));
const pool = new pg.Pool({ connectionString: url, max: 1 }); // the emulator is a single session
const handle = createApi(pool);

http
  .createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const request = new Request(`http://localhost:${PORT}${req.url}`, {
      method: req.method,
      headers: req.headers,
      body: ['GET', 'HEAD'].includes(req.method) ? undefined : body,
    });
    const response = await handle(request);
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  })
  .listen(PORT, () => console.log(`Local rooms API on http://localhost:${PORT} (database: ${process.env.DB_DIR || 'in memory'})`));
