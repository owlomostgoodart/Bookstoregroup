const express = require('express');
const crypto = require('node:crypto');
const path = require('node:path');
const bcrypt = require('bcryptjs');
const { openDatabase, permissionsFor, audit } = require('./database');
const { validPassword, hashPassword, verifyPassword, normalizeEmail, validEmail } = require('./passwords');

const SESSION_MS = 8 * 60 * 60 * 1000;
const tokenHash = token => crypto.createHash('sha256').update(token).digest('hex');

function createApp(db, origin = 'http://localhost:3000') {
    const app = express();
    const secureCookie = new URL(origin).protocol === 'https:';
    const cookieName = secureCookie ? '__Host-bookstore_session' : 'bookstore_session';
    const cookieOptions = { httpOnly: true, sameSite: 'strict', secure: secureCookie, path: '/' };
    const dummyHash = bcrypt.hashSync(crypto.randomBytes(32).toString('hex'), 12);
    const attempts = new Map();
    app.disable('x-powered-by');
    app.use((req, res, next) => {
        res.set({ 'Content-Security-Policy': "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
            'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' });
        if (req.path.startsWith('/api/')) {
            res.set('Cache-Control', 'no-store');
            // Same-origin mutation requests only; protects cookie-based routes from CSRF.
            if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.get('Origin') !== origin)
                return res.status(403).json({ error: 'Request origin not allowed.' });
        }
        next();
    });
    app.use(express.json({ limit: '8kb' }));
    app.use(express.static(path.join(__dirname, 'public')));

    function throttle(req, res, next) {
        const now = Date.now();
        for (const [key, value] of attempts) if (value.until <= now) attempts.delete(key);
        const key = `${req.path}:${req.ip}`;
        const entry = attempts.get(key) || { count: 0, until: now + 15 * 60 * 1000 };
        if (entry.count >= 10) return res.status(429).json({ error: 'Too many attempts. Try again later.' });
        entry.count++;
        attempts.set(key, entry);
        next();
    }
    function readToken(req) {
        const prefix = `${cookieName}=`;
        const item = (req.headers.cookie || '').split(';').map(s => s.trim()).find(s => s.startsWith(prefix));
        const token = item?.slice(prefix.length);
        return token && /^[a-f0-9]{64}$/.test(token) ? token : null;
    }
    function requireAuth(req, res, next) {
        const token = readToken(req);
        if (!token) return res.status(401).json({ error: 'Please log in.' });
        req.sessionHash = tokenHash(token);
        req.user = db.prepare(`SELECT u.user_id,u.name,u.email,u.role_id,r.role_name
            FROM sessions s JOIN users u ON s.user_id=u.user_id
            JOIN roles r ON r.role_id=u.role_id
            WHERE s.token_hash=? AND s.expires_at>? AND u.is_active=1`)
            .get(req.sessionHash, Date.now());
        if (!req.user) return res.status(401).json({ error: 'Session expired or account inactive.' });
        req.user.permissions = permissionsFor(db, req.user.role_id);
        next();
    }
    function requirePermission(permission) {
        return (req, res, next) => req.user.permissions.includes(permission) ? next() :
            res.status(403).json({ error: 'You do not have permission for this action.' });
    }

    app.post('/api/register', throttle, async (req, res) => {
        const { name, password } = req.body || {};
        const email = normalizeEmail(req.body?.email);
        if (typeof name !== 'string' || !name.trim() || name.trim().length > 100 ||
            !validEmail(email) || !validPassword(password))
            return res.status(400).json({ error: 'Enter a valid name and email. Password: at least 12 characters, maximum 72 UTF-8 bytes.' });
        const hash = await hashPassword(password);
        const role = db.prepare("SELECT role_id FROM roles WHERE role_name='Customer'").get();
        // Never trust a role submitted by the public registration form.
        const result = db.prepare(`INSERT OR IGNORE INTO users(name,email,password_hash,role_id)
            VALUES(?,?,?,?)`).run(name.trim(), email, hash, role.role_id);
        if (!result.changes) return res.status(409).json({ error: 'Unable to create this account.' });
        audit(db, Number(result.lastInsertRowid), 'ACCOUNT_CREATED', Number(result.lastInsertRowid));
        res.status(201).json({ message: 'Customer account created. Please log in.' });
    });
    app.post('/api/login', throttle, async (req, res) => {
        const email = normalizeEmail(req.body?.email);
        const password = req.body?.password;
        if (!validEmail(email) || typeof password !== 'string' || Buffer.byteLength(password, 'utf8') > 72)
            return res.status(401).json({ error: 'Invalid email or password.' });
        const user = db.prepare('SELECT * FROM users WHERE email=?').get(email);
        const match = await verifyPassword(password, user?.password_hash || dummyHash);
        if (!user || !match || !user.is_active) {
            audit(db, user?.user_id || null, 'LOGIN_FAILED');
            return res.status(401).json({ error: 'Invalid email or password.' });
        }
        // Rotate session tokens on each login; store only the token hash.
        const oldToken = readToken(req);
        if (oldToken) db.prepare('DELETE FROM sessions WHERE token_hash=?').run(tokenHash(oldToken));
        db.prepare('DELETE FROM sessions WHERE expires_at<=?').run(Date.now());
        const token = crypto.randomBytes(32).toString('hex');
        db.prepare('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)')
            .run(tokenHash(token), user.user_id, Date.now() + SESSION_MS);
        audit(db, user.user_id, 'LOGIN_SUCCESS');
        res.cookie(cookieName, token, { ...cookieOptions, maxAge: SESSION_MS });
        res.json({ message: 'Login successful.' });
    });
    app.post('/api/logout', requireAuth, (req, res) => {
        db.prepare('DELETE FROM sessions WHERE token_hash=?').run(req.sessionHash);
        audit(db, req.user.user_id, 'LOGOUT');
        res.clearCookie(cookieName, cookieOptions).json({ message: 'Logged out.' });
    });
    app.get('/api/me', requireAuth, (req, res) => res.json(req.user));

    app.get('/api/admin/users', requireAuth, requirePermission('manage_users'), (req, res) => {
        res.json(db.prepare(`SELECT u.user_id,u.name,u.email,r.role_name,u.is_active,u.created_at
            FROM users u JOIN roles r ON u.role_id=r.role_id ORDER BY u.user_id`).all());
    });
    app.patch('/api/admin/users/:id/role', requireAuth, requirePermission('assign_roles'), (req, res) => {
        const id = Number(req.params.id);
        if (!Number.isSafeInteger(id) || id < 1 || id === req.user.user_id)
            return res.status(400).json({ error: 'Invalid user or self-role change is not allowed.' });
        const role = db.prepare('SELECT role_id FROM roles WHERE role_name=?').get(String(req.body?.role || ''));
        if (!role) return res.status(400).json({ error: 'Invalid role.' });
        db.exec('BEGIN');
        try {
            const result = db.prepare('UPDATE users SET role_id=? WHERE user_id=?').run(role.role_id, id);
            if (!result.changes) { db.exec('ROLLBACK'); return res.status(404).json({ error: 'User not found.' }); }
            db.prepare('DELETE FROM sessions WHERE user_id=?').run(id);
            audit(db, req.user.user_id, `ROLE_CHANGED_TO_${req.body.role}`, id);
            db.exec('COMMIT');
        } catch (error) { db.exec('ROLLBACK'); throw error; }
        res.json({ message: 'Role updated. User must log in again.' });
    });
    app.get('/api/admin/audit', requireAuth, requirePermission('review_audit_logs'), (req, res) => {
        res.json(db.prepare('SELECT * FROM audit_log ORDER BY audit_id DESC LIMIT 100').all());
    });
    // Demonstration endpoint only. Actual bookstore routes must enforce these same permissions.
    app.get('/api/access/:permission', requireAuth, (req, res, next) => {
        if (!db.prepare('SELECT 1 FROM permissions WHERE permission_name=?').get(req.params.permission))
            return res.status(404).json({ error: 'Unknown permission.' });
        requirePermission(req.params.permission)(req, res, next);
    }, (req, res) => res.json({ message: `Access granted: ${req.params.permission}. Business feature not implemented.` }));
    app.use('/api', (req, res) => res.status(404).json({ error: 'API route not found.' }));
    app.use((err, req, res, next) => {
        if (res.headersSent) return next(err);
        if (err.status === 400 || err.status === 413) return res.status(err.status).json({ error: 'Invalid request body.' });
        console.error('Request failed:', err.code || err.name);
        res.status(500).json({ error: 'Something went wrong.' });
    });
    return app;
}
if (require.main === module) {
    const port = Number(process.env.PORT || 3000);
    const origin = process.env.APP_ORIGIN || `http://localhost:${port}`;
    const db = openDatabase();
    createApp(db, origin).listen(port, '127.0.0.1', () => console.log(`Bookstore running at ${origin}`));
}
module.exports = { createApp };
