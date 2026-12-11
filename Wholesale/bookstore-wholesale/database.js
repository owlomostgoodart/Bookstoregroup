const { DatabaseSync } = require('node:sqlite');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

function initializeWholesale(db) {
  db.exec(readFileSync(join(__dirname, 'schema.sql'), 'utf8'));
  return db;
}

function openDatabase(path = ':memory:') {
  const db = new DatabaseSync(path);
  try {
    return initializeWholesale(db);
  } catch (error) {
    db.close();
    throw error;
  }
}

module.exports = { openDatabase, initializeWholesale };
