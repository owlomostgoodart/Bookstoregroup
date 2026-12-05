const readline = require('node:readline/promises');
const { Writable } = require('node:stream');
const { openDatabase, audit } = require('./database');
const { hashPassword, normalizeEmail, validEmail } = require('./passwords');

async function main() {
    if (!process.stdin.isTTY) throw new Error('Run this command in an interactive terminal.');
    const db = openDatabase();
    let muted = false;
    const output = new Writable({ write(chunk, encoding, callback) {
        if (!muted) process.stdout.write(chunk);
        callback();
    }});
    const rl = readline.createInterface({ input: process.stdin, output, terminal: true });
    try {
        if (db.prepare(`SELECT 1 FROM users u JOIN roles r ON u.role_id=r.role_id
            WHERE r.role_name='Admin'`).get()) throw new Error('An Admin already exists. Use the Admin dashboard to assign roles.');
        const name = (await rl.question('Admin name: ')).trim();
        const email = normalizeEmail(await rl.question('Admin email: '));
        process.stdout.write('Admin password (input hidden): ');
        muted = true;
        const password = await rl.question('');
        muted = false;
        process.stdout.write('\n');
        if (!name || name.length > 100 || !validEmail(email)) throw new Error('Invalid name or email.');
        const hash = await hashPassword(password);
        db.exec('BEGIN IMMEDIATE');
        try {
            if (db.prepare(`SELECT 1 FROM users u JOIN roles r ON u.role_id=r.role_id WHERE r.role_name='Admin'`).get())
                throw new Error('An Admin already exists.');
            const role = db.prepare("SELECT role_id FROM roles WHERE role_name='Admin'").get();
            const result = db.prepare('INSERT INTO users(name,email,password_hash,role_id) VALUES(?,?,?,?)')
                .run(name, email, hash, role.role_id);
            audit(db, Number(result.lastInsertRowid), 'INITIAL_ADMIN_CREATED', Number(result.lastInsertRowid));
            db.exec('COMMIT');
        } catch (error) { db.exec('ROLLBACK'); throw error; }
        console.log('Admin account created.');
    } finally { rl.close(); db.close(); }
}
main().catch(error => { console.error(error.code === 'ERR_SQLITE_ERROR' ? 'Could not create account; email may already exist.' : error.message); process.exitCode = 1; });
