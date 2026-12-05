const bcrypt = require('bcryptjs');
const BCRYPT_COST = 12;

function validPassword(password) {
    // BCrypt processes at most 72 UTF-8 bytes; reject rather than truncate.
    return typeof password === 'string' && [...password].length >= 12 &&
        Buffer.byteLength(password, 'utf8') <= 72;
}
function hashPassword(password) {
    if (!validPassword(password)) throw new Error('Use at least 12 characters and no more than 72 UTF-8 bytes.');
    return bcrypt.hash(password, BCRYPT_COST); // Generates a random salt.
}
function verifyPassword(password, hash) {
    if (typeof password !== 'string' || Buffer.byteLength(password, 'utf8') > 72) return Promise.resolve(false);
    return bcrypt.compare(password, hash);
}
function normalizeEmail(value) {
    return typeof value === 'string' ? value.trim().toLowerCase() : '';
}
function validEmail(email) {
    return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}
module.exports = { validPassword, hashPassword, verifyPassword, normalizeEmail, validEmail };
