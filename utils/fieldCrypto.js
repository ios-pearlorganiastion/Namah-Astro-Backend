const crypto = require('crypto');

const VERSION = 'v1';

const readKey = () => {
    const raw = process.env.PAYOUT_ENCRYPTION_KEY;
    if (!raw) return null;
    const candidates = [Buffer.from(raw, 'hex'), Buffer.from(raw, 'base64')];
    return candidates.find((key) => key.length === 32) || null;
};

const isConfigured = () => readKey() !== null;

const requireKey = () => {
    const key = readKey();
    if (!key) {
        const error = new Error('PAYOUT_ENCRYPTION_KEY is missing or is not a 32-byte key.');
        error.code = 'ENCRYPTION_NOT_CONFIGURED';
        throw error;
    }
    return key;
};

const encrypt = (plain) => {
    if (plain === null || plain === undefined || plain === '') return null;
    const key = requireKey();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const body = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return [VERSION, iv.toString('base64'), tag.toString('base64'), body.toString('base64')].join(':');
};

const decrypt = (payload) => {
    if (!payload) return null;
    const [version, iv, tag, body] = String(payload).split(':');
    if (version !== VERSION || !iv || !tag || !body) throw new Error('Unreadable encrypted value.');
    const decipher = crypto.createDecipheriv('aes-256-gcm', requireKey(), Buffer.from(iv, 'base64'));
    decipher.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(body, 'base64')), decipher.final()]).toString('utf8');
};

const maskTail = (value, visible = 4) => {
    const text = String(value || '');
    if (!text) return '';
    if (text.length <= visible) return '*'.repeat(text.length);
    return `${'*'.repeat(Math.max(text.length - visible, 4))}${text.slice(-visible)}`;
};

const maskPan = (pan) => {
    const text = String(pan || '').toUpperCase();
    if (text.length !== 10) return '';
    return `XXXXX${text.slice(5, 9)}${text[9]}`;
};

module.exports = { encrypt, decrypt, maskTail, maskPan, isConfigured };
