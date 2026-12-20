'use strict';

const http = require('node:http');
const https = require('node:https');
const fs = require('node:fs');
const path = require('node:path');
const { InputError, plainText, positiveId, inputSecurity } = require('./middleware/inputSecurity');
const { createBookRepository, createDemoDatabase } = require('./repositories/bookRepository');

function loadTlsOptions(env = process.env) {
  if (env.BOOKSTORE_TLS_PFX) {
    return { pfx: fs.readFileSync(env.BOOKSTORE_TLS_PFX), passphrase: env.BOOKSTORE_TLS_PASSPHRASE };
  }
  if (env.BOOKSTORE_TLS_KEY && env.BOOKSTORE_TLS_CERT) {
    return { key: fs.readFileSync(env.BOOKSTORE_TLS_KEY), cert: fs.readFileSync(env.BOOKSTORE_TLS_CERT), passphrase: env.BOOKSTORE_TLS_PASSPHRASE };
  }
  if (env.NODE_ENV === 'production') throw new Error('Configure a trusted TLS certificate for production.');
  const pfx = path.join(__dirname, 'certs', 'localhost.pfx');
  if (fs.existsSync(pfx)) return { pfx: fs.readFileSync(pfx), passphrase: env.BOOKSTORE_TLS_PASSPHRASE };
  return { key: fs.readFileSync(path.join(__dirname, 'certs', 'localhost-key.pem')), cert: fs.readFileSync(path.join(__dirname, 'certs', 'localhost-cert.pem')) };
}

const searchInput = inputSecurity({ q: value => plainText(value, 100) });
const idInput = inputSecurity({ id: positiveId }, 'params');
const messageInput = inputSecurity({ message: value => plainText(value, 250) }, 'body');
const noQuery = inputSecurity({});
const staticFiles = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8']
};

function securityHeaders(res, hsts) {
  res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'");
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'no-store');
  if (hsts) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
}

function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function createApp({ repository, hsts = false }) {
  return async (req, res) => {
    securityHeaders(res, hsts);
    try {
      const url = new URL(req.url, 'https://localhost');
      if (req.method === 'GET' && Object.hasOwn(staticFiles, url.pathname)) {
        await noQuery(req, url);
        const [file, type] = staticFiles[url.pathname];
        res.writeHead(200, { 'Content-Type': type });
        return res.end(fs.readFileSync(path.join(__dirname, 'public', file)));
      }
      if (req.method === 'GET' && url.pathname === '/api/security') {
        await noQuery(req, url);
        return json(res, 200, { protocol: req.socket.getProtocol(), encrypted: req.socket.encrypted === true });
      }
      if (req.method === 'GET' && url.pathname === '/api/books/search') {
        const input = await searchInput(req, url);
        return json(res, 200, { books: await repository.search(input.q) });
      }
      if (req.method === 'GET' && url.pathname.startsWith('/api/books/')) {
        await noQuery(req, url);
        let id;
        try { id = decodeURIComponent(url.pathname.slice('/api/books/'.length)); }
        catch { throw new InputError('Invalid book ID.'); }
        const input = await idInput(req, url, { id });
        const book = await repository.find(input.id);
        return json(res, book ? 200 : 404, book || { error: 'Book not found.' });
      }
      if (req.method === 'POST' && url.pathname === '/api/validate') {
        await noQuery(req, url);
        const input = await messageInput(req, url);
        return json(res, 200, { message: input.message });
      }
      return json(res, 404, { error: 'Route not found.' });
    } catch (error) {
      if (error instanceof InputError) {
        if (error.status === 413) res.setHeader('Connection', 'close');
        return json(res, error.status, { error: error.message });
      }
      if (!res.headersSent) return json(res, 500, { error: 'Unable to process request.' });
      res.end();
    }
  };
}

function createServers({ tlsOptions, httpsOrigin, repository, hsts = false }) {
  const origin = new URL(httpsOrigin);
  if (origin.protocol !== 'https:' || origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) {
    throw new Error('HTTPS origin must be a fixed HTTPS origin.');
  }
  const secure = https.createServer({ ...tlsOptions, minVersion: 'TLSv1.3', maxVersion: 'TLSv1.3', requestTimeout: 15000, headersTimeout: 10000 }, createApp({ repository, hsts }));
  const insecure = http.createServer({ requestTimeout: 15000, headersTimeout: 10000 }, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.setHeader('Connection', 'close');
      return json(res, 426, { error: 'HTTPS required. Do not send sensitive data over HTTP.' });
    }
    // Do not trust Host or an absolute request target for redirect destinations.
    let target;
    try { target = new URL(req.url, origin); }
    catch { return json(res, 400, { error: 'Invalid URL.' }); }
    res.writeHead(308, { Location: origin.origin + target.pathname + target.search });
    res.end();
  });
  return { secure, insecure };
}

if (require.main === module) {
  try {
    const production = process.env.NODE_ENV === 'production';
    if (production) throw new Error('Standalone demo only. Integrate createServers with the real repository for production.');
    const httpsPort = Number(process.env.HTTPS_PORT || 8443);
    const httpPort = Number(process.env.HTTP_PORT || 8080);
    const host = '127.0.0.1';
    const httpsOrigin = process.env.BOOKSTORE_HTTPS_ORIGIN || `https://localhost:${httpsPort}`;
    const repository = createBookRepository(createDemoDatabase());
    const { secure, insecure } = createServers({ tlsOptions: loadTlsOptions(), httpsOrigin, repository });
    secure.listen(httpsPort, host, () => console.log(`HTTPS (TLS 1.3): ${httpsOrigin}`));
    insecure.listen(httpPort, host, () => console.log(`HTTP redirect: http://localhost:${httpPort}`));
  } catch (error) {
    console.error('Unable to start:', error.message);
    process.exitCode = 1;
  }
}

module.exports = { createServers, loadTlsOptions };
