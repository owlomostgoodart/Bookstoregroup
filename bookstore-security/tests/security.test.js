'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const https = require('node:https');
const http = require('node:http');
const { createServers, loadTlsOptions } = require('../server');
const { createBookRepository, createDemoDatabase, SEARCH_SQL, FIND_SQL } = require('../repositories/bookRepository');

let secure, insecure;
const calls = [];
const demo = createDemoDatabase();
const repository = createBookRepository({ query(sql, values) { calls.push({ sql, values }); return demo.query(sql, values); } });
const listen = server => new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const close = server => new Promise(resolve => server.close(resolve));
before(async () => {
  ({ secure, insecure } = createServers({ tlsOptions: loadTlsOptions(), httpsOrigin: 'https://localhost:8443', repository, hsts: true }));
  await Promise.all([listen(secure), listen(insecure)]);
});
after(async () => { await Promise.all([secure, insecure].filter(Boolean).map(close)); });

// Certificate verification is disabled ONLY for the local self-signed test certificate.
function send(path, options = {}) {
  const { plain = false, body, ...rest } = options;
  const server = plain ? insecure : secure;
  const client = plain ? http : https;
  return new Promise((resolve, reject) => {
    const req = client.request({ hostname: '127.0.0.1', port: server.address().port, path, agent: false,
      ...(plain ? {} : { rejectUnauthorized: false, minVersion: 'TLSv1.3', maxVersion: 'TLSv1.3' }), ...rest }, res => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: data }));
    });
    req.on('error', reject);
    req.end(body);
  });
}
const search = q => send('/api/books/search?' + new URLSearchParams({ q }));
const submit = message => send('/api/validate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message }) });

test('HTTPS negotiates TLS 1.3', async () => {
  const response = await send('/api/security');
  assert.equal(response.status, 200);
  assert.deepEqual(JSON.parse(response.body), { protocol: 'TLSv1.3', encrypted: true });
});
test('TLS 1.2 is rejected during the handshake', async () => {
  await assert.rejects(send('/api/security', { minVersion: 'TLSv1.2', maxVersion: 'TLSv1.2' }), /protocol version|unsupported protocol|handshake failure/i);
});
test('HTTP redirects to the fixed HTTPS origin, not the supplied Host', async () => {
  const response = await send('/api/books/1', { plain: true, headers: { Host: 'untrusted.invalid' } });
  assert.equal(response.status, 308);
  assert.equal(response.headers.location, 'https://localhost:8443/api/books/1');
});
test('HTTP POST is rejected without processing the input', async () => {
  assert.equal((await send('/api/validate', { plain: true, method: 'POST', body: 'test' })).status, 426);
});
test('HTTPS includes security headers and production HSTS when enabled', async () => {
  const response = await send('/');
  assert.equal(response.status, 200);
  assert.match(response.headers['content-security-policy'], /script-src 'self'/);
  assert.equal(response.headers['x-content-type-options'], 'nosniff');
  assert.equal(response.headers['strict-transport-security'], 'max-age=31536000');
});
test('Valid book search returns a matching book', async () => {
  const response = await search('The Hobbit');
  assert.equal(response.status, 200);
  assert.equal(JSON.parse(response.body).books[0].title, 'The Hobbit');
});
test('Apostrophes in valid book titles are preserved', async () => {
  const response = await search("A Reader's Guide");
  assert.equal(JSON.parse(response.body).books.length, 1);
  assert.deepEqual(calls.at(-1), { sql: SEARCH_SQL, values: ["A Reader's Guide"] });
});
test('SQL injection-like search is passed only as a bound parameter', async () => {
  const term = "' OR '1'='1";
  const response = await search(term);
  assert.equal(response.status, 200);
  assert.deepEqual(JSON.parse(response.body).books, []);
  assert.deepEqual(calls.at(-1), { sql: SEARCH_SQL, values: [term] });
});
test('SQL injection-like book ID is rejected before database access', async () => {
  const count = calls.length;
  assert.equal((await send('/api/books/' + encodeURIComponent('1 OR 1=1'))).status, 400);
  assert.equal(calls.length, count);
});
test('Valid book ID uses a numeric bound parameter', async () => {
  assert.equal((await send('/api/books/1')).status, 200);
  assert.deepEqual(calls.at(-1), { sql: FIND_SQL, values: [1] });
});
test('XSS markup is rejected in query input before database access', async () => {
  const count = calls.length;
  assert.equal((await search('<script>alert(1)</script>')).status, 400);
  assert.equal(calls.length, count);
});
test('XSS markup is rejected in JSON body input', async () => {
  assert.equal((await submit('<img src=x onerror=alert(1)>')).status, 400);
});
test('Normal JSON text is normalized and accepted', async () => {
  const response = await submit('  A normal message  ');
  assert.equal(response.status, 200);
  assert.deepEqual(JSON.parse(response.body), { message: 'A normal message' });
});
test('Duplicate query fields and unexpected fields are rejected', async () => {
  assert.equal((await send('/api/books/search?q=a&q=b')).status, 400);
  assert.equal((await send('/api/books/search?q=a&extra=b')).status, 400);
});
test('Unexpected JSON keys, including prototype keys, are rejected', async () => {
  assert.equal((await send('/api/validate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"message":"hello","__proto__":{}}' })).status, 400);
});
test('Malformed JSON and incorrect field types are rejected', async () => {
  assert.equal((await send('/api/validate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' })).status, 400);
  assert.equal((await submit({ value: 'hello' })).status, 400);
});
test('Oversized request body receives 413', async () => {
  assert.equal((await submit('a'.repeat(9000))).status, 413);
});
test('Unsupported content type receives 415', async () => {
  assert.equal((await send('/api/validate', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: 'hello' })).status, 415);
});
test('Overlong and control-character input is rejected', async () => {
  assert.equal((await search('a'.repeat(101))).status, 400);
  assert.equal((await submit('hello\u0000world')).status, 400);
});
