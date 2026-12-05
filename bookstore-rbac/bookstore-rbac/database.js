const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');

function openDatabase(filename = path.join(__dirname, 'bookstore.db')) {
    const db = new DatabaseSync(filename);
    db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
    // Only seed the initial grants on first initialization.
    if (!db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='roles'").get()) {
        db.exec('BEGIN');
        try {
            db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
            db.exec('COMMIT');
        } catch (error) { db.exec('ROLLBACK'); db.close(); throw error; }
    }
    return db;
}

function permissionsFor(db, roleId) {
    return db.prepare(`SELECT p.permission_name FROM permissions p
        JOIN role_permissions rp ON p.permission_id = rp.permission_id
        WHERE rp.role_id = ? ORDER BY p.permission_name`).all(roleId)
        .map(row => row.permission_name);
}

function audit(db, actor, event, target = null) {
    db.prepare('INSERT INTO audit_log(actor_id,event,target_id) VALUES(?,?,?)')
        .run(actor, event, target);
}
module.exports = { openDatabase, permissionsFor, audit };
