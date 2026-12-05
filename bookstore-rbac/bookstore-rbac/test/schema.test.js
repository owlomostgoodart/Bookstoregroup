const { test } = require('node:test');
const assert = require('node:assert/strict');
const { openDatabase, permissionsFor } = require('../database');

test('schema contains four roles and correct permission boundaries', () => {
    const db = openDatabase(':memory:');
    try {
        const roles = db.prepare('SELECT * FROM roles ORDER BY role_id').all();
        assert.deepEqual(roles.map(r => r.role_name), ['Admin','Manager','Staff','Customer']);
        const expected = [12, 8, 6, 3];
        roles.forEach((r, i) => assert.equal(permissionsFor(db, r.role_id).length, expected[i]));
        assert.equal(permissionsFor(db, roles[3].role_id).includes('assign_roles'), false);
        assert.throws(() => db.prepare('INSERT INTO users(name,email,password_hash,role_id) VALUES(?,?,?,?)').run('Test','test@example.com','not-a-real-hash',999));
    } finally { db.close(); }
});
