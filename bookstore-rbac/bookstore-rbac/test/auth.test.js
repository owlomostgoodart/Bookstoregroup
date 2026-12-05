const { test } = require('node:test');
const assert = require('node:assert/strict');
const { openDatabase } = require('../database');
const { hashPassword, verifyPassword, validPassword } = require('../passwords');
const { createApp } = require('../server');

const password = 'Example-test-123!'; // Test fixture only; never use this for a real account.
test('BCrypt creates distinct salted hashes and verifies passwords', async () => {
    const a = await hashPassword(password);
    const b = await hashPassword(password);
    assert.match(a, /^\$2[aby]\$12\$/);
    assert.notEqual(a, b);
    assert.equal(await verifyPassword(password, a), true);
    assert.equal(await verifyPassword('wrong password', a), false);
    assert.equal(validPassword('short'), false);
    assert.equal(validPassword('é'.repeat(37)), false);
});

test('registration, login, permission enforcement and role updates', async () => {
    const db = openDatabase(':memory:');
    const role = db.prepare("SELECT role_id FROM roles WHERE role_name='Admin'").get();
    db.prepare('INSERT INTO users(name,email,password_hash,role_id) VALUES(?,?,?,?)')
        .run('Test Admin','admin@example.test',await hashPassword(password),role.role_id);
    const origin = 'http://localhost:3000';
    const server = createApp(db, origin).listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    function request(path, method='GET', body, cookie, source=origin) {
        const headers = { Origin: source };
        if (cookie) headers.Cookie = cookie;
        if (body !== undefined) headers['Content-Type'] = 'application/json';
        return fetch(base+path, {method, headers, body: body === undefined ? undefined : JSON.stringify(body)});
    }
    const login = async email => {
        const response = await request('/api/login','POST',{email,password});
        assert.equal(response.status,200);
        return response.headers.get('set-cookie').split(';')[0];
    };
    try {
        assert.equal((await request('/api/me')).status,401);
        assert.equal((await request('/api/register','POST',{name:'Customer',email:'customer@example.test',password,role:'Admin'})).status,201);
        const user = db.prepare('SELECT * FROM users WHERE email=?').get('customer@example.test');
        assert.notEqual(user.password_hash,password);
        assert.match(user.password_hash,/^\$2[aby]\$12\$/);
        assert.equal((await request('/api/login','POST',{email:user.email,password:'incorrect'})).status,401);
        let cookie = await login(user.email);
        assert.equal((await (await request('/api/me','GET',undefined,cookie)).json()).role_name,'Customer');
        assert.equal((await request('/api/access/view_catalog','GET',undefined,cookie)).status,200);
        assert.equal((await request('/api/access/update_inventory','GET',undefined,cookie)).status,403);
        assert.equal((await request('/api/admin/users','GET',undefined,cookie)).status,403);
        assert.equal((await request(`/api/admin/users/${user.user_id}/role`,'PATCH',{role:'Admin'},cookie)).status,403);
        const admin = await login('admin@example.test');
        assert.equal((await request(`/api/admin/users/${user.user_id}/role`,'PATCH',{role:'Staff'},admin,'http://other.example')).status,403);
        assert.equal((await request(`/api/admin/users/${user.user_id}/role`,'PATCH',{role:'Staff'},admin)).status,200);
        assert.equal((await request('/api/me','GET',undefined,cookie)).status,401);
        cookie = await login(user.email);
        assert.equal((await request('/api/access/update_inventory','GET',undefined,cookie)).status,200);
        assert.equal((await request('/api/access/view_financial_reports','GET',undefined,cookie)).status,403);
        assert.equal((await request(`/api/admin/users/${user.user_id}/role`,'PATCH',{role:'Manager'},admin)).status,200);
        cookie = await login(user.email);
        assert.equal((await request('/api/access/view_financial_reports','GET',undefined,cookie)).status,200);
        assert.equal((await request('/api/admin/users','GET',undefined,cookie)).status,403);
        assert.equal((await request('/api/logout','POST',undefined,cookie)).status,200);
        assert.equal((await request('/api/me','GET',undefined,cookie)).status,401);
    } finally {
        await new Promise(resolve => server.close(resolve));
        db.close();
    }
});
