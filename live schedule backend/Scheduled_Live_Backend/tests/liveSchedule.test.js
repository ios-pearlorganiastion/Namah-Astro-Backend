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

const oid = (n) => '65f' + String(n).padStart(21, '0');
const PARTNER = oid(1);
const OTHER_PARTNER = oid(2);
const USER = oid(3);
const FUTURE = (mins) => new Date(Date.now() + mins * 60000).toISOString();

let store = [];
let sessions = {};
let pushes = [];
let counter = 10;

const chain = (value) => {
    const c = {
        populate: () => c,
        select: () => c,
        sort: () => c,
        limit: () => c,
        lean: async () => value(),
        then: (res, rej) => Promise.resolve(value()).then(res, rej)
    };
    return c;
};

const matches = (doc, q) => {
    if (q.$or) return q.$or.some((sub) => matches(doc, sub));
    return Object.entries(q).every(([key, cond]) => {
        const val = doc[key];
        if (cond && typeof cond === 'object' && !Array.isArray(cond) && !(cond instanceof Date)) {
            if ('$in' in cond) return cond.$in.map(String).includes(String(val));
            if ('$ne' in cond) return Array.isArray(val) ? !val.map(String).includes(String(cond.$ne)) : String(val) !== String(cond.$ne);
            if ('$gte' in cond) return val >= cond.$gte;
            if ('$gt' in cond && !('$lt' in cond)) return val > cond.$gt;
            if ('$gt' in cond && '$lt' in cond) return val > cond.$gt && val < cond.$lt;
            if ('$lt' in cond) return val < cond.$lt;
            return true;
        }
        if (Array.isArray(val)) return val.map(String).includes(String(cond));
        return String(val) === String(cond);
    });
};

const applyUpdate = (doc, update) => {
    if (update.$set) Object.assign(doc, update.$set);
    if (update.$addToSet) for (const [k, v] of Object.entries(update.$addToSet)) if (!doc[k].map(String).includes(String(v))) doc[k].push(v);
    if (update.$pull) for (const [k, v] of Object.entries(update.$pull)) doc[k] = doc[k].filter((x) => String(x) !== String(v));
    if (update.$inc) for (const [k, v] of Object.entries(update.$inc)) doc[k] = (doc[k] || 0) + v;
};

const ScheduledLive = {
    find: (q) => chain(() => store.filter((d) => matches(d, q))),
    countDocuments: async (q) => store.filter((d) => matches(d, q)).length,
    findById: (id) => {
        const doc = store.find((d) => String(d._id) === String(id)) || null;
        if (doc) doc.save = async () => doc;
        if (doc) doc.toObject = () => ({ ...doc });
        return chain(() => doc);
    },
    create: async (data) => {
        const doc = { _id: oid(counter++), status: 'scheduled', subscribers: [], subscriberCount: 0, reminderSent: false, sessionId: null, ...data };
        doc.toObject = () => ({ ...doc });
        store.push(doc);
        return doc;
    },
    findOneAndUpdate: (q, update) => {
        const doc = store.find((d) => matches(d, q));
        if (doc) applyUpdate(doc, update);
        if (doc) doc.toObject = () => ({ ...doc });
        return chain(() => doc || null);
    },
    updateOne: async (q, update) => {
        const doc = store.find((d) => matches(d, q));
        if (doc) applyUpdate(doc, update);
    },
    updateMany: async (q, update) => {
        store.filter((d) => matches(d, q)).forEach((d) => applyUpdate(d, update));
    }
};

stubModule('../models/Agora/ScheduledLive', ScheduledLive);
stubModule('../models/Agora/LiveSession', {
    findById: (id) => chain(() => sessions[id] || null),
    find: (q) => chain(() => Object.values(sessions).filter((s) => matches(s, q)))
});
stubModule('../models/Partner/Partner', {
    findById: (id) => chain(() => ({ _id: id, fullName: 'Guru Ji', profileApprovalStatus: id === OTHER_PARTNER ? 'Pending' : 'Approved', isActive: true })),
});
stubModule('../models/User', {
    find: () => chain(() => [{ fcmToken: 'tok-1' }, { fcmToken: 'tok-1' }, { fcmToken: 'tok-2' }])
});
stubModule('../utils/notificationService', async (token, data, notification) => {
    pushes.push({ token, data, notification });
    return 'ok';
});

const { partnerRouter, userRouter, shareRouter } = require('../routes/agora/liveScheduleRoutes');
const { escapeHtml } = require('../controllers/agora/liveSharePage');
const job = require('../services/liveScheduleJob');
const { resetRateLimits } = require('../middleware/rateLimit');

const app = express();
app.use(express.json());
app.use('/api/partner/live-schedule', partnerRouter);
app.use('/api/user/live-schedule', userRouter);
app.use('/l', shareRouter);

const sign = (payload) => jwt.sign(payload, 'unit-test-secret');
const partnerToken = sign({ id: PARTNER, role: 'partner' });
const otherPartnerToken = sign({ id: OTHER_PARTNER, role: 'partner' });
const userToken = sign({ id: USER, role: 'user' });
const guestToken = sign({ id: oid(4), role: 'guest' });

let server;
let base;
test.before(async () => {
    server = http.createServer(app);
    await new Promise((r) => server.listen(0, r));
    base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => server.close());
test.beforeEach(() => {
    store = [];
    sessions = {};
    pushes = [];
    resetRateLimits();
});

const call = async (method, path, token, body) => {
    const res = await fetch(base + path, {
        method,
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: body ? JSON.stringify(body) : undefined
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch (e) { /* html */ }
    return { status: res.status, json, text, headers: res.headers };
};

const create = (over = {}) =>
    call('POST', '/api/partner/live-schedule', partnerToken, { topic: 'Meditation basics', category: 'MEDITATION & YOGA', scheduledAt: FUTURE(120), ...over });

test('partner creates a schedule; validation rejects bad input', async () => {
    const ok = await create();
    assert.equal(ok.status, 201);
    assert.equal(ok.json.data.status, 'scheduled');
    assert.match(ok.json.data.shareUrl, /\/l\/65f/);

    assert.equal((await create({ topic: 'ab' })).status, 400);
    assert.equal((await create({ scheduledAt: FUTURE(2) })).status, 400);
    assert.equal((await create({ scheduledAt: FUTURE(60 * 24 * 40) })).status, 400);
    assert.equal((await create({ scheduledAt: 'nope' })).status, 400);
    assert.equal((await create({ scheduledAt: FUTURE(130), durationMins: 5 })).status, 400);
});

test('overlap and upcoming-limit are enforced', async () => {
    await create({ scheduledAt: FUTURE(120), durationMins: 60 });
    const overlap = await create({ scheduledAt: FUTURE(150), durationMins: 30 });
    assert.equal(overlap.status, 409);
    assert.equal(overlap.json.code, 'OVERLAP');
    const adjacent = await create({ scheduledAt: FUTURE(185), durationMins: 30 });
    assert.equal(adjacent.status, 201);

    store = [];
    for (let i = 0; i < 10; i++) await create({ scheduledAt: FUTURE(100 + i * 100), durationMins: 30 });
    const over = await create({ scheduledAt: FUTURE(2000), durationMins: 30 });
    assert.equal(over.json.code, 'LIMIT_REACHED');
});

test('unapproved partner, user and guest tokens cannot create', async () => {
    const body = { topic: 'Vastu tips', scheduledAt: FUTURE(120) };
    assert.equal((await call('POST', '/api/partner/live-schedule', otherPartnerToken, body)).status, 403);
    assert.equal((await call('POST', '/api/partner/live-schedule', userToken, body)).status, 403);
    assert.equal((await call('POST', '/api/partner/live-schedule', guestToken, body)).status, 403);
    assert.equal((await call('POST', '/api/partner/live-schedule', null, body)).status, 401);
});

test('only the owner can edit or cancel; cancel notifies subscribers', async () => {
    const { json } = await create();
    const id = json.data._id;
    assert.equal((await call('PATCH', `/api/partner/live-schedule/${id}`, otherPartnerToken, { topic: 'Hacked' })).status, 404);
    await call('POST', `/api/user/live-schedule/${id}/remind`, userToken);

    const edited = await call('PATCH', `/api/partner/live-schedule/${id}`, partnerToken, { topic: 'New topic', scheduledAt: FUTURE(300) });
    assert.equal(edited.status, 200);
    assert.equal(edited.json.data.topic, 'New topic');
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(pushes.filter((p) => p.data.event === 'rescheduled').length, 2);

    pushes = [];
    assert.equal((await call('DELETE', `/api/partner/live-schedule/${id}`, partnerToken)).status, 200);
    await new Promise((r) => setTimeout(r, 20));
    assert.ok(pushes.every((p) => p.data.type === 'live_schedule' && p.data.event === 'cancelled'));
    assert.equal((await call('DELETE', `/api/partner/live-schedule/${id}`, partnerToken)).status, 409);
});

test('users list upcoming lives; guests can browse but cannot remind', async () => {
    const { json } = await create();
    const id = json.data._id;

    const asGuest = await call('GET', '/api/user/live-schedule', guestToken);
    assert.equal(asGuest.status, 200);
    assert.equal(asGuest.json.total, 1);
    assert.equal(asGuest.json.data[0].isReminded, false);

    const guestRemind = await call('POST', `/api/user/live-schedule/${id}/remind`, guestToken);
    assert.equal(guestRemind.status, 403);
    assert.equal(guestRemind.json.code, 'GUEST_NOT_ALLOWED');
    assert.equal((await call('GET', '/api/user/live-schedule', null)).status, 401);
});

test('remind is idempotent and reversible', async () => {
    const { json } = await create();
    const id = json.data._id;
    const first = await call('POST', `/api/user/live-schedule/${id}/remind`, userToken);
    assert.equal(first.json.subscriberCount, 1);
    const again = await call('POST', `/api/user/live-schedule/${id}/remind`, userToken);
    assert.equal(again.status, 200);
    assert.equal(again.json.subscriberCount, 1);

    const listed = await call('GET', '/api/user/live-schedule', userToken);
    assert.equal(listed.json.data[0].isReminded, true);

    const removed = await call('DELETE', `/api/user/live-schedule/${id}/remind`, userToken);
    assert.equal(removed.json.subscriberCount, 0);
    assert.equal((await call('POST', '/api/user/live-schedule/not-an-id/remind', userToken)).status, 400);
});

test('start links an active session of the same partner and pushes to subscribers', async () => {
    const soon = await create({ scheduledAt: FUTURE(12) });
    const id = soon.json.data._id;
    await call('POST', `/api/user/live-schedule/${id}/remind`, userToken);

    sessions[oid(8)] = { _id: oid(8), partnerId: OTHER_PARTNER, status: 'Active' };
    const stolen = await call('POST', `/api/partner/live-schedule/${id}/start`, partnerToken, { sessionId: oid(8) });
    assert.equal(stolen.status, 400);

    sessions[oid(9)] = { _id: oid(9), partnerId: PARTNER, status: 'Active' };
    const ok = await call('POST', `/api/partner/live-schedule/${id}/start`, partnerToken, { sessionId: oid(9) });
    assert.equal(ok.status, 200);
    assert.equal(ok.json.data.status, 'live');
    assert.equal(ok.json.data.sessionId, oid(9));
    await new Promise((r) => setTimeout(r, 20));
    assert.ok(pushes.some((p) => p.data.event === 'live' && p.data.scheduleId === id));

    const retry = await call('POST', `/api/partner/live-schedule/${id}/start`, partnerToken, { sessionId: oid(9) });
    assert.equal(retry.status, 200);

    const listed = await call('GET', '/api/user/live-schedule', userToken);
    assert.equal(listed.json.data[0].sessionId, oid(9));

    sessions[oid(9)].status = 'Ended';
    const after = await call('GET', '/api/user/live-schedule', userToken);
    assert.equal(after.json.total, 0);
});

test('starting too early is refused', async () => {
    const { json } = await create({ scheduledAt: FUTURE(120) });
    sessions[oid(9)] = { _id: oid(9), partnerId: PARTNER, status: 'Active' };
    const early = await call('POST', `/api/partner/live-schedule/${json.data._id}/start`, partnerToken, { sessionId: oid(9) });
    assert.equal(early.status, 409);
    assert.equal(early.json.code, 'TOO_EARLY');
});

test('reminder job claims once, and marks stale schedules missed', async () => {
    const a = await create({ scheduledAt: FUTURE(12) });
    await call('POST', `/api/user/live-schedule/${a.json.data._id}/remind`, userToken);
    await job.tick();
    await job.tick();
    assert.equal(pushes.filter((p) => p.data.event === 'reminder').length, 2);

    store.push({ _id: oid(7), partnerId: PARTNER, topic: 'Old', status: 'scheduled', scheduledAt: new Date(Date.now() - 3600000), subscribers: [] });
    await job.tick();
    assert.equal(store.find((d) => d._id === oid(7)).status, 'missed');
});

test('share page escapes content and sets a strict CSP', async () => {
    const { json } = await create({ topic: '<script>alert(1)</script>' });
    const page = await call('GET', `/l/${json.data._id}`);
    assert.equal(page.status, 200);
    assert.ok(!page.text.includes('<script>alert'));
    assert.ok(page.text.includes('&lt;script&gt;'));
    assert.match(page.headers.get('content-security-policy'), /default-src 'none'/);
    assert.equal((await call('GET', '/l/garbage')).status, 404);
    assert.equal(escapeHtml(`"'<>&`), '&quot;&#39;&lt;&gt;&amp;');
});
