'use strict';

class InputError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

// Normalize plain text without removing legitimate apostrophes or punctuation.
function plainText(value, max = 100) {
  if (typeof value !== 'string') throw new InputError('Expected text.');
  const text = value.normalize('NFC').trim();
  if (!text || text.length > max || /[<>\p{Cc}\p{Cf}]/u.test(value)) {
    throw new InputError('Text is empty, too long, or contains unsupported characters.');
  }
  return text;
}

function positiveId(value) {
  if (typeof value !== 'string' || !/^[1-9][0-9]{0,9}$/.test(value) ||
      Number(value) > 2147483647) {
    throw new InputError('Expected a positive book ID.');
  }
  return Number(value);
}

// Accept only the fields defined for this route. Never merge untrusted objects.
function validateFields(entries, schema) {
  const result = Object.create(null);
  for (const [name, value] of entries) {
    if (!Object.hasOwn(schema, name) || Object.hasOwn(result, name)) {
      throw new InputError('Unexpected or duplicate input field.');
    }
    result[name] = schema[name](value);
  }
  for (const name of Object.keys(schema)) {
    if (!Object.hasOwn(result, name)) throw new InputError(`Missing field: ${name}.`);
  }
  return result;
}

async function readJson(req, limit = 8192) {
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    req.resume();
    throw new InputError('Content-Type must be application/json.', 415);
  }
  if (req.headers['content-encoding'] && req.headers['content-encoding'] !== 'identity') {
    req.resume();
    throw new InputError('Unsupported content encoding.', 415);
  }
  // Stop buffering after the limit and close the connection on a 413.
  const chunks = await new Promise((resolve, reject) => {
    let size = 0;
    let tooLarge = false;
    const buffers = [];
    req.on('data', chunk => {
      if (tooLarge) return;
      size += chunk.length;
      if (size > limit) {
        tooLarge = true;
        buffers.length = 0;
        reject(new InputError('Request body is too large.', 413));
      } else buffers.push(chunk);
    });
    req.on('end', () => { if (!tooLarge) resolve(buffers); });
    req.on('error', reject);
    req.on('aborted', () => reject(new InputError('Request aborted.')));
  });
  try {
    const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
    if (!data || Array.isArray(data) || typeof data !== 'object') throw new Error();
    return data;
  } catch {
    throw new InputError('Expected a valid JSON object.');
  }
}

// Run before the route handler for query, path, and JSON body inputs.
function inputSecurity(schema, source = 'query') {
  return async (req, url, params = {}) => {
    let entries;
    if (source === 'body') entries = Object.entries(await readJson(req));
    else if (source === 'params') entries = Object.entries(params);
    else entries = [...url.searchParams.entries()];
    return validateFields(entries, schema);
  };
}

module.exports = { InputError, plainText, positiveId, inputSecurity };
