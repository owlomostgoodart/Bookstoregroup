import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createCheckoutService, CheckoutError } from './services/checkout.js';

const root = fileURLToPath(new URL('./public/', import.meta.url));
const seed = JSON.parse(await readFile(new URL('./public/data/books.json', import.meta.url)));
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json' };
const headers = {
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  'Cache-Control': 'no-store'
};

function json(res, status, data, extra = {}) {
  res.writeHead(status, { ...headers, 'Content-Type': 'application/json; charset=utf-8', ...extra });
  res.end(JSON.stringify(data));
}

async function readJSON(req) {
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new CheckoutError(415, 'Send checkout information as JSON.');
  }
  const limit = 16 * 1024;
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size <= limit) chunks.push(chunk);

  }
  if (size > limit) throw new CheckoutError(413, 'Checkout request is too large.');
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new CheckoutError(400, 'Invalid JSON request.'); }
}

export function createServer() {
  const service = createCheckoutService(seed);
  return http.createServer(async (req, res) => {
    try {
      if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(req.headers.host || '')) {
        return json(res, 403, { error: 'Use the local bookstore address.' });
      }
      const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);

      if (pathname === '/api/books') {
        if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed.' }, { Allow: 'GET' });
        return json(res, 200, service.catalog());
      }

      if (pathname === '/api/checkout') {
        if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed.' }, { Allow: 'POST' });
        // Reject cross-origin browser submissions; the cart uses same-origin JSON.
        const origin = req.headers.origin;
        if (origin && origin !== `http://${req.headers.host}`) {
          return json(res, 403, { error: 'Cross-origin checkout is not allowed.' });
        }
        const submission = await readJSON(req);
        const { receipt, replayed } = service.checkout(submission);
        return json(res, replayed ? 200 : 201, receipt);
      }

      if (pathname.startsWith('/api/')) return json(res, 404, { error: 'Endpoint not found.' });
      if (!['GET', 'HEAD'].includes(req.method)) {
        res.writeHead(405, { ...headers, Allow: 'GET, HEAD' });
        return res.end();
      }
      const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
      const ext = path.extname(file);
      if (!file.startsWith(root) || !types[ext]) throw new Error('Not found');
      const body = await readFile(file);
      res.writeHead(200, { ...headers, 'Content-Type': `${types[ext]}; charset=utf-8` });
      res.end(req.method === 'HEAD' ? undefined : body);
    } catch (error) {
      if (res.destroyed || res.headersSent) return;
      if (error instanceof CheckoutError) return json(res, error.status, { error: error.message });
      res.writeHead(404, { ...headers, 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
    }
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 3000);
  createServer().listen(port, '127.0.0.1', () => console.log(`Storefront running at http://localhost:${port}`));
}
