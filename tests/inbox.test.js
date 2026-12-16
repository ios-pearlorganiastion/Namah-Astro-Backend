const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'unit-test-secret';

const stub = (relativePath, exports) => {
    const resolved = require.resolve(relativePath);
    require.cache[resolved] = { id: resolved, filename: resolved, loaded: true, exports };
};

const oid = (n) => '65f' + String(n).padStart(21, '0');
const USER = oid(1);
const OTHER = oid(2);
const PARTNER = oid(3);

let rows = [];
let counter = 100;
let tokenOwners = {};
let findOneCalls = 0;
let pushed = [];

const matches = (doc, q) =>
    Object.entries(q).every(([k, c]) => {
        if (c && typeof c === 'object' && '$lt' in c) return String(doc[k]) < String(c.$lt);
        return String(doc[k]) === String(c);
    });

const InboxNotification = {
    create: async (data) => {
        const doc = { _id: oid(counter++), isRead: false, createdAt: new Date(), ...data };
        rows.push(doc);
        return doc;
    },
    insertMany: async (docs) => {
        docs.forEach((d) => rows.push({ _id: oid(counter++), isRead: false, createdAt: new Date(), ...d }));
    },
    find: (q) => {
        let result = rows.filter((r) => matches(r, q));
        const c = {
            sort: () => {
                result = result.sort((a, b) => (a._id < b._id ? 1 : -1));
                return c;
            },
            limit: (n) => {
                result = result.slice(0, n);
                return c;
            },
            lean: async () => result
        };
        return c;
    },
    countDocuments: async (q) => rows.filter((r) => matches(r, q)).length,
    updateOne: async (q, u) => {
        const doc = rows.find((r) => matches(r, q));
        if (doc) Object.assign(doc, u.$set);
    },
    updateMany: async (q, u) => {
        rows.filter((r) => matches(r, q)).forEach((r) => Object.assign(r, u.$set));
    },
    deleteOne: async (q) => {
        const i = rows.findIndex((r) => matches(r, q));
        if (i >= 0) rows.splice(i, 1);
    },
    deleteMany: async (q) => {
        rows = rows.filter((r) => !matches(r, q));
    }
};
stub('../models/Notification/InboxNotification', InboxNotification);

const modelFor = (name) => ({
    findOne: ({ fcmToken }) => {
        findOneCalls += 1;
        const owner = tokenOwners[fcmToken];
        const doc = owner && owner.model === name ? { _id: owner.id } : null;
        return { select: () => ({ lean: async () => doc }) };
    },
    find: (filter) => ({
        select: () => ({
            lean: () => ({
                cursor: async function* () {
                    const list = (tokenOwners.__all || {})[name] || [];
                    for (const id of list) yield { _id: id };
                }
            })
        })
    })
});
stub('../models/User', modelFor('User'));
stub('../models/Partner/Partner', modelFor('Partner'));
stub('../models/Pandit/Pandit', modelFor('Pandit'));

const inboxService = require('../services/inboxService');
const inboxRoutes = require('../routes/inbox/inboxRoutes');
const { resetRateLimits } = require('../middleware/rateLimit');

const app = express();
app.use(express.json());
app.use('/api/inbox', inboxRoutes);

const sign = (payload) => jwt.sign(payload, 'unit-test-secret');
const userToken = sign({ id: USER, role: 'user' });
const partnerToken = sign({ id: PARTNER, role: 'partner' });
const guestToken = sign({ id: oid(9), role: 'guest' });
const adminToken = sign({ id: oid(8), role: 'admin' });

let server;
let base;
test.before(async () => {
    server = http.createServer(app);
    await new Promise((r) => server.listen(0, r));
    base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => server.close());
test.beforeEach(() => {
    rows = [];
    tokenOwners = {};
    findOneCalls = 0;
    inboxService._clearCache();
    resetRateLimits();
});

const call = async (method, path, token, body) => {
    const res = await fetch(base + '/api/inbox' + path, {
        method,
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: body ? JSON.stringify(body) : undefined
    });
    return { status: res.status, json: await res.json() };
};

const seed = async (recipientId, model, count, extra = {}) => {
    for (let i = 0; i < count; i++) {
        await InboxNotification.create({
            recipientId,
            recipientModel: model,
            title: `n${i}`,
            body: 'b',
            type: 'general',
            ...extra
        });
    }
};

test('guests, admins and anonymous callers are refused', async () => {
    assert.equal((await call('GET', '', null)).status, 401);
    assert.equal((await call('GET', '', guestToken)).status, 403);
    assert.equal((await call('GET', '', adminToken)).status, 403);
});

test('list is scoped to the caller and paginates with a cursor', async () => {
    await seed(USER, 'User', 5);
    await seed(OTHER, 'User', 3);
    await seed(PARTNER, 'Partner', 2);

    const first = await call('GET', '?limit=2', userToken);
    assert.equal(first.json.data.length, 2);
    assert.equal(first.json.unreadCount, 5);
    assert.ok(first.json.nextCursor);

    const second = await call('GET', `?limit=2&before=${first.json.nextCursor}`, userToken);
    assert.equal(second.json.data.length, 2);
    const third = await call('GET', `?limit=2&before=${second.json.nextCursor}`, userToken);
    assert.equal(third.json.data.length, 1);
    assert.equal(third.json.nextCursor, null);

    const partner = await call('GET', '', partnerToken);
    assert.equal(partner.json.data.length, 2);
    assert.equal((await call('GET', '?before=bad', userToken)).status, 400);
});

test('mark read, read all, delete and clear only touch own rows', async () => {
    await seed(USER, 'User', 3);
    await seed(OTHER, 'User', 1);
    const mine = rows.filter((r) => r.recipientId === USER);
    const foreign = rows.find((r) => r.recipientId === OTHER);

    const one = await call('POST', `/${mine[0]._id}/read`, userToken);
    assert.equal(one.json.unreadCount, 2);
    await call('POST', `/${foreign._id}/read`, userToken);
    assert.equal(foreign.isRead, false);

    assert.equal((await call('GET', '/unread-count', userToken)).json.unreadCount, 2);
    assert.equal((await call('POST', '/read-all', userToken)).json.unreadCount, 0);
    assert.equal(foreign.isRead, false);

    await call('DELETE', `/${foreign._id}`, userToken);
    assert.equal(rows.includes(foreign), true);
    await call('DELETE', `/${mine[1]._id}`, userToken);
    assert.equal(rows.filter((r) => r.recipientId === USER).length, 2);
    await call('DELETE', '', userToken);
    assert.equal(rows.filter((r) => r.recipientId === USER).length, 0);
    assert.equal(rows.length, 1);
    assert.equal((await call('POST', '/nope/read', userToken)).status, 400);
});

test('push tokens resolve to a recipient once (cached) and store the message', async () => {
    tokenOwners.tok1 = { model: 'Partner', id: PARTNER };
    await inboxService.storeForToken('tok1', { title: 'Hi', body: 'Hello', data: { type: 'chat', sessionId: 's1', imageUrl: 'https://x/y.png' } });
    await inboxService.storeForToken('tok1', { title: 'Again', body: 'Hello', data: {} });
    assert.equal(rows.length, 2);
    assert.equal(rows[0].recipientModel, 'Partner');
    assert.equal(rows[0].type, 'chat');
    assert.equal(rows[0].imageUrl, 'https://x/y.png');
    assert.deepEqual(rows[0].data, { type: 'chat', sessionId: 's1' });
    assert.equal(findOneCalls, 2);

    assert.equal(await inboxService.storeForToken('unknown', { title: 'x', body: 'y' }), null);
    await inboxService.storeForToken('unknown', { title: 'x', body: 'y' });
    assert.equal(findOneCalls, 2 + 3);
});

test('broadcast stores one row per recipient group', async () => {
    tokenOwners.__all = { User: [oid(11), oid(12), oid(13)], Partner: [oid(21)], Pandit: [oid(31)] };
    const all = await inboxService.storeBroadcast({ targetType: 'all', title: 'Sale', body: 'Today', imageUrl: 'https://x/i.png' });
    assert.equal(all, 5);
    assert.ok(rows.every((r) => r.type === 'announcement' && r.imageUrl === 'https://x/i.png'));
    assert.deepEqual([...new Set(rows.map((r) => r.recipientModel))].sort(), ['Pandit', 'Partner', 'User']);

    rows = [];
    assert.equal(await inboxService.storeBroadcast({ targetType: 'partners', title: 'a', body: 'b' }), 1);
    assert.equal(await inboxService.storeBroadcast({ targetType: 'specific', targetModel: 'Nope', targetIds: [], title: 'a', body: 'b' }), 0);
});

test('sendPushNotification saves to inbox only for visible pushes, honours skipInbox and survives inbox errors', async () => {
    const Module = require('node:module');
    const originalLoad = Module._load;
    let sends = 0;
    Module._load = function (request, parent, isMain) {
        if (request === 'firebase-admin/messaging') {
            return { getMessaging: () => ({ send: async () => { sends += 1; return 'id'; } }) };
        }
        return originalLoad.apply(this, arguments);
    };
    try {
        delete require.cache[require.resolve('../utils/notificationService')];
        const send = require('../utils/notificationService');
        tokenOwners.tokA = { model: 'User', id: USER };

        await send('tokA', { type: 'chat' }, { title: 'T', body: 'B' });
        await send('tokA', { type: 'call' }, null);
        await send('tokA', { type: 'x' }, { title: 'T2', body: 'B2' }, { skipInbox: true });
        await new Promise((r) => setTimeout(r, 20));
        assert.equal(sends, 3);
        assert.equal(rows.length, 1);
        assert.equal(rows[0].title, 'T');

        const original = InboxNotification.create;
        InboxNotification.create = async () => { throw new Error('db down'); };
        const result = await send('tokA', {}, { title: 'T3', body: 'B3' });
        await new Promise((r) => setTimeout(r, 20));
        InboxNotification.create = original;
        assert.equal(result, 'id');
    } finally {
        Module._load = originalLoad;
    }
});
