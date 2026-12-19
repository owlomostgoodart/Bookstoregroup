const { test } = require('node:test');
const assert = require('node:assert/strict');
const { hashPassword, verifyPassword, validPassword,
    normalizeEmail, validEmail } = require('../passwords');

const password = 'Test-only-Pass123!';

test('BCrypt stores salted hashes and checks the correct password', async () => {
    const first = await hashPassword(password);
    const second = await hashPassword(password);
    assert.match(first, /^\$2[aby]\$12\$/);
    assert.notEqual(first, password);
    assert.notEqual(first, second);
    assert.equal(await verifyPassword(password, first), true);
    assert.equal(await verifyPassword('wrong-password', first), false);
    assert.equal(await verifyPassword('é'.repeat(37), first), false);
});

test('Invalid passwords throw before hashing', () => {
    for (const value of ['short', 'x'.repeat(73), 'é'.repeat(37), null]) {
        assert.equal(validPassword(value), false);
        assert.throws(() => hashPassword(value), /at least 12 characters/);
    }
    assert.equal(validPassword('x'.repeat(12)), true);
    assert.equal(validPassword('x'.repeat(72)), true);
});

test('Email normalization and format validation', () => {
    assert.equal(normalizeEmail('  Reader@Example.test '), 'reader@example.test');
    assert.equal(validEmail('reader@example.test'), true);
    assert.equal(validEmail('invalid-email'), false);
    assert.equal(normalizeEmail(null), '');
});

test('Login accepts correct credentials and rejects incorrect or unknown accounts', async () => {
    const { openDatabase } = require('../database');
    const { createApp } = require('../server');
    const db = openDatabase(':memory:');
    let server;
    try {
        const role = db.prepare("SELECT role_id FROM roles WHERE role_name='Customer'").get();
        db.prepare('INSERT INTO users(name,email,password_hash,role_id) VALUES(?,?,?,?)')
            .run('Test Reader', 'reader@example.test', await hashPassword(password), role.role_id);
        const origin = 'http://localhost:3000';
        server = createApp(db, origin).listen(0, '127.0.0.1');
        await new Promise((resolve, reject) => {
            server.once('listening', resolve);
            server.once('error', reject);
        });
        const base = `http://127.0.0.1:${server.address().port}`;
        const login = (email, secret) => fetch(`${base}/api/login`, {
            method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password: secret })
        });
        const bad = await login('reader@example.test', 'wrong-password');
        assert.equal(bad.status, 401);
        assert.equal(bad.headers.get('set-cookie'), null);
        const unknown = await login('unknown@example.test', password);
        assert.equal(unknown.status, 401);
        assert.deepEqual(await unknown.json(), await bad.json());
        const good = await login('reader@example.test', password);
        assert.equal(good.status, 200);
        const cookie = good.headers.get('set-cookie');
        assert.match(cookie, /HttpOnly/i);
        const profile = await fetch(`${base}/api/me`, { headers: { Cookie: cookie.split(';')[0] } });
        assert.equal(profile.status, 200);
        const user = await profile.json();
        assert.equal(user.role_name, 'Customer');
        assert.equal(Object.hasOwn(user, 'password_hash'), false);
    } finally {
        if (server?.listening) await new Promise(resolve => server.close(resolve));
        db.close();
    }
});
