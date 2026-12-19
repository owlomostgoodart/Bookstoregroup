const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { openDatabase, permissionsFor } = require('../database');

// Expected grants from the original schema; not supplied by the client.
const roles = {
    Admin: [true, true, true],
    Manager: [true, true, false],
    Staff: [true, false, false],
    Customer: [false, false, false]
};
const permissions = ['update_inventory', 'view_financial_reports', 'assign_roles'];

test('RBAC database grants match all four roles', () => {
    const db = openDatabase(':memory:');
    try {
        for (const [role, expected] of Object.entries(roles)) {
            const row = db.prepare('SELECT role_id FROM roles WHERE role_name=?').get(role);
            const grants = permissionsFor(db, row.role_id);
            assert.ok(grants.includes('view_catalog'));
            permissions.forEach((permission, i) => {
                assert.equal(grants.includes(permission), expected[i], `${role}: ${permission}`);
            });
        }
        assert.deepEqual(permissionsFor(db, 99999), []);
    } finally { db.close(); }
});

test('RBAC schema rejects assigning a nonexistent role', () => {
    const db = openDatabase(':memory:');
    try {
        assert.throws(() => db.prepare(`INSERT INTO users(name,email,password_hash,role_id)
            VALUES(?,?,?,?)`).run('Test', 'test@example.test', 'fixture-only', 99999),
        /FOREIGN KEY constraint failed/i);
    } finally { db.close(); }
});

test('Server enforces RBAC permissions and rejects unauthorized requests', async () => {
    const { createApp } = require('../server');
    const db = openDatabase(':memory:');
    let server;
    try {
        const origin = 'http://localhost:3000';
        const cookies = {};
        // Seed synthetic sessions to isolate authorization from password login.
        for (const role of Object.keys(roles)) {
            const row = db.prepare('SELECT role_id FROM roles WHERE role_name=?').get(role);
            const result = db.prepare(`INSERT INTO users(name,email,password_hash,role_id)
                VALUES(?,?,?,?)`).run(role, `${role.toLowerCase()}@example.test`, 'fixture-only', row.role_id);
            const token = crypto.randomBytes(32).toString('hex');
            const hash = crypto.createHash('sha256').update(token).digest('hex');
            db.prepare('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)')
                .run(hash, Number(result.lastInsertRowid), Date.now() + 60000);
            cookies[role] = `bookstore_session=${token}`;
        }
        server = createApp(db, origin).listen(0, '127.0.0.1');
        await new Promise((resolve, reject) => {
            server.once('listening', resolve);
            server.once('error', reject);
        });
        const base = `http://127.0.0.1:${server.address().port}`;
        // HTTP returns status codes, not exceptions. This test-only helper
        // converts an actual unsuccessful response into a rejected promise.
        async function access(permission, cookie) {
            const response = await fetch(`${base}/api/access/${permission}`, {
                headers: cookie ? { Cookie: cookie } : {}
            });
            const body = await response.json();
            if (!response.ok) throw Object.assign(new Error(body.error), { status: response.status });
            return response.status;
        }
        for (const [role, expected] of Object.entries(roles)) {
            assert.equal(await access('view_catalog', cookies[role]), 200);
            for (const [i, permission] of permissions.entries()) {
                if (expected[i]) assert.equal(await access(permission, cookies[role]), 200);
                else await assert.rejects(() => access(permission, cookies[role]), {
                    status: 403, message: /do not have permission/i
                });
            }
        }
        await assert.rejects(() => access('update_inventory'), { status: 401 });
        await assert.rejects(() => access('not_a_permission', cookies.Admin), { status: 404 });
    } finally {
        if (server?.listening) await new Promise(resolve => server.close(resolve));
        db.close();
    }
});
