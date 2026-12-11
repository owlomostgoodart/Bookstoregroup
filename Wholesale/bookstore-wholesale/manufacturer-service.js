const limits = {
  name: 150, contact_name: 120, email: 254, phone: 40,
  address: 300, payment_terms: 120
};
const fields = [...Object.keys(limits), 'active'];
const now = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function validate(body, partial = false) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiError(400, 'A JSON object is required.');
  }
  const keys = Object.keys(body);
  if (keys.some(key => !fields.includes(key)) || (partial && !keys.length)) {
    throw new ApiError(400, 'Invalid or empty profile fields.');
  }
  if (!partial && !Object.hasOwn(body, 'name')) {
    throw new ApiError(400, 'Manufacturer name is required.');
  }
  const result = {};
  for (const key of keys) {
    const value = body[key];
    if (key === 'active') {
      if (typeof value !== 'boolean') throw new ApiError(400, 'active must be a boolean.');
      result.active = Number(value);
      continue;
    }
    if (value === null && key !== 'name') {
      result[key] = null;
      continue;
    }
    if (typeof value !== 'string' || value.trim().length > limits[key] ||
        (key === 'name' && !value.trim())) {
      throw new ApiError(400, `Invalid ${key}.`);
    }
    const trimmed = value.trim();
    if (key === 'email' && trimmed && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      throw new ApiError(400, 'Invalid email address.');
    }
    result[key] = trimmed || null;
  }
  return result;
}

function profile(row) {
  return row ? { ...row, active: Boolean(row.active) } : null;
}

function createManufacturerService(db) {
  const getStatement = db.prepare('SELECT * FROM manufacturers WHERE id = ?');
  function get(id) {
    const row = getStatement.get(id);
    if (!row) throw new ApiError(404, 'Manufacturer not found.');
    return profile(row);
  }
  function write(operation) {
    try { return operation(); }
    catch (error) {
      if (error.errcode === 2067 || /UNIQUE constraint failed: manufacturers.name/.test(error.message)) {
        throw new ApiError(409, 'Manufacturer name already exists.');
      }
      throw error;
    }
  }
  return {
    list(includeInactive = false) {
      const sql = 'SELECT * FROM manufacturers' +
        (includeInactive ? '' : ' WHERE active = 1') + ' ORDER BY name, id';
      return db.prepare(sql).all().map(profile);
    },
    get,
    create(body) {
      const data = validate(body);
      const keys = Object.keys(data);
      return write(() => {
        const result = db.prepare(`INSERT INTO manufacturers (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`)
          .run(...keys.map(key => data[key]));
        return get(Number(result.lastInsertRowid));
      });
    },
    update(id, body) {
      get(id);
      const data = validate(body, true);
      const keys = Object.keys(data);
      return write(() => {
        db.prepare(`UPDATE manufacturers SET ${keys.map(key => `${key} = ?`).join(', ')}, updated_at = ${now} WHERE id = ?`)
          .run(...keys.map(key => data[key]), id);
        return get(id);
      });
    },
    deactivate(id) {
      return this.update(id, { active: false });
    }
  };
}

module.exports = { createManufacturerService, ApiError };
