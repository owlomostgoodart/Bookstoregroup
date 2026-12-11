const { createServer } = require('node:http');
const { randomBytes } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { openDatabase } = require('./database');
const { createManufacturerService, ApiError } = require('./manufacturer-service');
const { handleManufacturerRequest } = require('./manufacturer-endpoints');

const assets = { '/': ['index.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'], '/style.css': ['style.css', 'text/css'] };
function json(res, status, body, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(body));
}
async function readBody(req) {
  if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) throw new ApiError(415, 'Use application/json.');
  let length = 0;
  const chunks = [];
  for await (const chunk of req) {
    length += chunk.length;
    if (length > 16384) throw new ApiError(413, 'Request too large.');
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new ApiError(400, 'Malformed JSON.'); }
}

// Local-only test harness; production must use the existing Task 1 authentication.
function createDemoServer(db, tokens) {
  const service = createManufacturerService(db);
  const roles = new Map(Object.entries(tokens).map(([role, token]) => [token, role]));
  return createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; base-uri 'none'");
    try {
      const url = new URL(req.url, 'http://localhost');
      if (req.method === 'GET' && Object.hasOwn(assets, url.pathname)) {
        const [file, type] = assets[url.pathname];
        res.writeHead(200, { 'Content-Type': `${type}; charset=utf-8` });
        return res.end(readFileSync(join(__dirname, 'public', file)));
      }
      const token = /^Bearer (\S+)$/.exec(req.headers.authorization || '')?.[1];
      const role = roles.get(token);
      const body = role && ['POST', 'PATCH'].includes(req.method) ? await readBody(req) : undefined;
      const result = handleManufacturerRequest(service, { method: req.method, pathname: url.pathname, query: url.searchParams, role, body });
      json(res, result.status, result.body, result.headers);
    } catch (error) {
      json(res, error instanceof ApiError ? error.status : 500, { error: error instanceof ApiError ? error.message : 'Server error.' });
    }
  });
}
if (require.main === module) {
  const db = openDatabase(join(__dirname, 'wholesale.db'));
  const tokens = Object.fromEntries(['Admin', 'Manager', 'Staff', 'Customer'].map(role => [role, randomBytes(24).toString('hex')]));
  const server = createDemoServer(db, tokens);
  server.listen(3001, '127.0.0.1', () => {
    console.log('Bookstore wholesale local demo: http://127.0.0.1:3001');
    console.log('Temporary test tokens (not production credentials):');
    for (const [role, token] of Object.entries(tokens)) console.log(`${role}: ${token}`);
  });
  process.on('SIGINT', () => server.close(() => { db.close(); process.exit(0); }));
}
module.exports = { createDemoServer };
