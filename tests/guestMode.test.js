const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'unit-test-secret';

const stubModule = (relativePath, exports) => {
    const resolved = require.resolve(relativePath);
    require.cache[resolved] = { id: resolved, filename: resolved, loaded: true, exports };
};

const store = new Map();

stubModule('../models/Guest/GuestSession', {
    lifetimeDays: 90,
    findOneAndUpdate: async (filter, update) => {
        const existing = store.get(filter.deviceId) || { _id: `id_${store.size + 1}`, deviceId: filter.deviceId };
        const next = { ...existing, ...update.$set };
        store.set(filter.deviceId, next);
        return next;
    }
});

const { verifyToken, verifyTokenOrGuest, isUser, isUserOrGuest, isAdmin } = require('../middleware/auth');
const guestRoutes = require('../routes/GuestRoutes/guestRoutes');
const { resetRateLimits } = require('../middleware/rateLimit');

const app = express();
app.use(express.json());
app.use('/api/guest', guestRoutes);
app.get('/browse', verifyTokenOrGuest, isUserOrGuest, (req, res) => res.json({ role: req.user.role }));
app.get('/protected', verifyToken, isUser, (req, res) => res.json({ role: req.user.role }));
app.get('/admin-only', verifyToken, isAdmin, (req, res) => res.json({ ok: true }));

let server;
let base;

test.before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    base = `http://127.0.0.1:${server.address().port}`;
});

test.after(() => server.close());

test.beforeEach(() => {
    store.clear();
    resetRateLimits();
});

const call = async (path, { method = 'GET', token, body } = {}) => {
    const response = await fetch(base + path, {
        method,
        headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: body ? JSON.stringify(body) : undefined
    });
    return { status: response.status, body: await response.json() };
};

const newGuestToken = async (deviceId = 'd_abcdef123456') => {
    const { body } = await call('/api/guest/session', { method: 'POST', body: { deviceId } });
    return body.token;
};

test('POST /api/guest/session returns a guest token and limits', async () => {
    const { status, body } = await call('/api/guest/session', {
        method: 'POST',
        body: { deviceId: 'd_abcdef123456' }
    });
    assert.equal(status, 200);
    assert.equal(body.success, true);
    const decoded = jwt.verify(body.token, process.env.JWT_SECRET);
    assert.equal(decoded.role, 'guest');
    assert.equal(decoded.deviceId, 'd_abcdef123456');
    assert.equal(body.data.limits.aiFreeMessages, 2);
    assert.ok(new Date(body.data.expiresAt) > new Date());
});

test('same deviceId reuses one session record', async () => {
    const first = await call('/api/guest/session', { method: 'POST', body: { deviceId: 'd_samedevice01' } });
    const second = await call('/api/guest/session', { method: 'POST', body: { deviceId: 'd_samedevice01' } });
    assert.equal(first.body.data.guestId, second.body.data.guestId);
    assert.equal(store.size, 1);
});

test('invalid or missing deviceId is rejected with 400', async () => {
    for (const body of [{}, { deviceId: 'short' }, { deviceId: 'has space in it' }, { deviceId: 12345678 }]) {
        const { status } = await call('/api/guest/session', { method: 'POST', body });
        assert.equal(status, 400);
    }
});

test('guest session creation is rate limited', async () => {
    let last;
    for (let i = 0; i < 31; i += 1) {
        last = await call('/api/guest/session', { method: 'POST', body: { deviceId: `d_device_${i}_xxxx` } });
    }
    assert.equal(last.status, 429);
    assert.equal(last.body.code, 'RATE_LIMITED');
});

test('guest token can reach guest-capable browse routes', async () => {
    const { status, body } = await call('/browse', { token: await newGuestToken() });
    assert.equal(status, 200);
    assert.equal(body.role, 'guest');
});

test('guest token is blocked from protected routes with GUEST_NOT_ALLOWED', async () => {
    const { status, body } = await call('/protected', { token: await newGuestToken() });
    assert.equal(status, 403);
    assert.equal(body.code, 'GUEST_NOT_ALLOWED');
    assert.equal(body.success, false);
});

test('guest token cannot pass admin guard', async () => {
    const { status } = await call('/admin-only', { token: await newGuestToken() });
    assert.equal(status, 403);
});

test('real user token behaves exactly as before', async () => {
    const token = jwt.sign({ id: 'u1', role: 'user' }, process.env.JWT_SECRET, { expiresIn: '1h' });
    assert.equal((await call('/protected', { token })).status, 200);
    assert.equal((await call('/browse', { token })).status, 200);
});

test('partner token cannot use the user browse guard and keeps 401 for bad tokens', async () => {
    const partner = jwt.sign({ id: 'p1', role: 'partner' }, process.env.JWT_SECRET, { expiresIn: '1h' });
    assert.equal((await call('/browse', { token: partner })).status, 403);
    assert.equal((await call('/browse')).status, 401);
    assert.equal((await call('/browse', { token: 'garbage' })).status, 401);
});

test('expired guest token is rejected with 401', async () => {
    const expired = jwt.sign({ id: 'g1', role: 'guest' }, process.env.JWT_SECRET, { expiresIn: -10 });
    assert.equal((await call('/browse', { token: expired })).status, 401);
});
