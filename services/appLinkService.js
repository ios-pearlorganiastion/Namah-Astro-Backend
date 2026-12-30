const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const AppLink = require('../models/AppLink');
const User = require('../models/User');

const SCREENS = [
    'shop', 'cart', 'experts', 'pooja', 'wallet', 'kundli', 'matching',
    'horoscope', 'live', 'orders', 'bookings', 'insights'
];

const TARGET_TYPES = ['screen', 'offer', 'coupon', 'product', 'category', 'astrologer', 'blog'];

const CODE_PATTERN = /^[a-z0-9]{8}$/;
const CODE_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const PURGE_AFTER_EXPIRY_MS = 30 * 24 * 60 * 60 * 1000;

const baseUrl = () => (process.env.APP_LINK_BASE_URL || 'https://api.namahastro.com').replace(/\/+$/, '');

const autoLoginEnabled = () => String(process.env.APP_LINK_AUTO_LOGIN || 'true').toLowerCase() !== 'false';

const defaultTtlHours = () => {
    const hours = Number(process.env.APP_LINK_TTL_HOURS);
    return Number.isFinite(hours) && hours > 0 ? Math.min(hours, 24 * 30) : 48;
};

const generateCode = () => {
    const bytes = crypto.randomBytes(8);
    let code = '';
    for (let i = 0; i < 8; i += 1) code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
    return code;
};

const normalizeTarget = (target) => {
    const type = String(target?.type || '').trim();
    if (!TARGET_TYPES.includes(type)) {
        const error = new Error(`target.type must be one of: ${TARGET_TYPES.join(', ')}`);
        error.status = 400;
        throw error;
    }
    const id = target?.id === undefined || target?.id === null ? null : String(target.id).trim().slice(0, 200);
    if (type === 'screen' && !SCREENS.includes(id)) {
        const error = new Error(`target.id for a screen must be one of: ${SCREENS.join(', ')}`);
        error.status = 400;
        throw error;
    }
    if (type !== 'screen' && !id) {
        const error = new Error(`target.id is required for ${type}`);
        error.status = 400;
        throw error;
    }
    return { type, id };
};

const phoneVariants = (phone) => {
    const digits = String(phone || '').replace(/\D/g, '');
    if (digits.length < 10) return [];
    const last10 = digits.slice(-10);
    return [...new Set([`+${digits}`, digits, `+91${last10}`, `91${last10}`, last10])];
};

const findUserByPhone = async (phone) => {
    const variants = phoneVariants(phone);
    if (!variants.length) return null;
    return User.findOne({ mobile: { $in: variants } });
};

const createLink = async ({ user = null, phone = null, target, autoLogin = true, ttlHours = null, source = 'whatsapp' }) => {
    const normalized = normalizeTarget(target);
    const owner = user || (phone ? await findUserByPhone(phone) : null);
    const ttl = ttlHours && ttlHours > 0 ? Math.min(ttlHours, 24 * 30) : defaultTtlHours();
    const expiresAt = new Date(Date.now() + ttl * 60 * 60 * 1000);

    for (let attempt = 0; attempt < 5; attempt += 1) {
        const code = generateCode();
        try {
            await AppLink.create({
                code,
                userId: owner ? owner._id : null,
                phone: phone || (owner ? owner.mobile : null),
                target: normalized,
                source,
                autoLogin: Boolean(autoLogin && owner && autoLoginEnabled()),
                expiresAt,
                purgeAt: new Date(expiresAt.getTime() + PURGE_AFTER_EXPIRY_MS)
            });
            return { code, url: `${baseUrl()}/open/${code}`, expiresAt };
        } catch (error) {
            if (error.code !== 11000) throw error;
        }
    }
    throw new Error('Could not generate a unique link code');
};

const EVENT_SCREENS = [
    [/^booking\./, 'bookings'],
    [/^wallet\./, 'wallet'],
    [/^(order|payment)\./, 'orders']
];

const LINK_TIMEOUT_MS = 3000;

const linkForEvent = async ({ user, event }) => {
    const match = EVENT_SCREENS.find(([pattern]) => pattern.test(String(event || '')));
    if (!match || !user) return {};

    const create = createLink({
        user,
        phone: user.mobile,
        target: { type: 'screen', id: match[1] },
        source: `event:${event}`
    }).then((link) => ({ open_link: link.url, open_code: link.code }));
    const timeout = new Promise((resolve) => setTimeout(() => resolve({}), LINK_TIMEOUT_MS).unref());

    return Promise.race([create, timeout]);
};

const signSession = (user) => jwt.sign(
    { id: user._id, role: user.role || 'user' },
    process.env.JWT_SECRET || 'SECRET_KEY_123',
    { expiresIn: '7d' }
);

const resolveLink = async (code, { needsSession = false } = {}) => {
    if (!CODE_PATTERN.test(String(code || ''))) return null;

    const link = await AppLink.findOne({ code });
    if (!link || link.expiresAt <= new Date()) return null;

    await AppLink.updateOne({ _id: link._id }, { $inc: { opens: 1 }, $set: { lastOpenedAt: new Date() } });

    let token = null;
    if (needsSession && link.autoLogin && link.userId && autoLoginEnabled()) {
        const claimed = await AppLink.findOneAndUpdate(
            { _id: link._id, loginUsedAt: null },
            { $set: { loginUsedAt: new Date() } }
        );
        if (claimed) {
            const user = await User.findById(link.userId);
            if (user && user.isActive !== false) token = signSession(user);
        }
    }

    return {
        target: { type: link.target.type, id: link.target.id },
        token,
        hasAccount: Boolean(link.userId)
    };
};

module.exports = {
    SCREENS,
    TARGET_TYPES,
    CODE_PATTERN,
    createLink,
    resolveLink,
    linkForEvent,
    findUserByPhone,
    normalizeTarget
};
