const crypto = require('crypto');

const DEV_FALLBACK_SECRET = 'SECRET_KEY_123';
let warned = false;

const isStrict = () => process.env.NODE_ENV === 'production' || process.env.STRICT_SECURITY === 'true';

const getJwtSecret = () => {
    if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
    if (isStrict()) throw new Error('JWT_SECRET environment variable is required');
    if (!warned) {
        warned = true;
        console.warn('[security] JWT_SECRET is not set. Using an insecure development secret.');
    }
    return DEV_FALLBACK_SECRET;
};

const getRefreshSecret = () => {
    if (process.env.JWT_REFRESH_SECRET) return process.env.JWT_REFRESH_SECRET;
    return crypto.createHmac('sha256', getJwtSecret()).update('admin-refresh-token').digest('hex');
};

const isDevLoginEnabled = () =>
    process.env.DEV_LOGIN_ENABLED === 'true' && process.env.NODE_ENV !== 'production';

const getAdminTokenTtl = () => process.env.ADMIN_TOKEN_TTL || '12h';

const assertSecurityConfig = () => {
    if (isStrict() && !process.env.JWT_SECRET) {
        throw new Error('JWT_SECRET environment variable is required in production');
    }
    if (process.env.JWT_SECRET && process.env.JWT_SECRET.length < 24) {
        console.warn('[security] JWT_SECRET is shorter than 24 characters. Use a long random value.');
    }
    if (process.env.DEV_LOGIN_ENABLED === 'true') {
        console.warn('[security] DEV_LOGIN_ENABLED is on. Mobile-only login is allowed outside production.');
    }
};

module.exports = {
    getJwtSecret,
    getRefreshSecret,
    getAdminTokenTtl,
    isDevLoginEnabled,
    assertSecurityConfig
};
