const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');
const jwt = require('jsonwebtoken');

const root = path.resolve(__dirname, '..');

const loadService = (stubs) => {
    const target = require.resolve(path.join(root, 'services/appLinkService.js'));
    delete require.cache[target];
    const resolved = Object.entries(stubs).map(([key, value]) => [require.resolve(path.join(root, key)), value]);
    const original = Module._load;
    Module._load = function (request, parent, isMain) {
        if (request.startsWith('.') && parent) {
            const full = require.resolve(path.resolve(path.dirname(parent.filename), request));
            const hit = resolved.find(([file]) => file === full);
            if (hit) return hit[1];
        }
        return original.call(this, request, parent, isMain);
    };
    try { return require(target); } finally { Module._load = original; }
};

const makeEnv = ({ users = [] } = {}) => {
    const rows = [];
    const AppLink = {
        rows,
        create: async (doc) => {
            if (rows.some((r) => r.code === doc.code)) { const e = new Error('dup'); e.code = 11000; throw e; }
            rows.push({ _id: `l${rows.length}`, loginUsedAt: null, opens: 0, ...doc });
            return doc;
        },
        findOne: async (q) => rows.find((r) => r.code === q.code) || null,
        updateOne: async (q, u) => {
            const row = rows.find((r) => r._id === q._id);
            if (row && u.$inc) row.opens += u.$inc.opens;
            if (row && u.$set) Object.assign(row, u.$set);
        },
        findOneAndUpdate: async (q, u) => {
            const row = rows.find((r) => r._id === q._id && r.loginUsedAt === q.loginUsedAt);
            if (!row) return null;
            Object.assign(row, u.$set);
            return row;
        }
    };
    const User = {
        findOne: async (q) => users.find((x) => q.mobile.$in.includes(x.mobile)) || null,
        findById: async (id) => users.find((x) => String(x._id) === String(id)) || null
    };
    return { AppLink, service: loadService({ 'models/AppLink.js': AppLink, 'models/User.js': User }) };
};

const user = { _id: 'u1', mobile: '+919520401700', role: 'user', isActive: true };

test('creates a link for a phone and auto-login claims a session exactly once', async () => {
    const { service, AppLink } = makeEnv({ users: [user] });
    const link = await service.createLink({ phone: '919520401700', target: { type: 'screen', id: 'wallet' } });
    assert.match(link.code, /^[a-z0-9]{8}$/);
    assert.ok(link.url.endsWith(`/open/${link.code}`));
    assert.equal(AppLink.rows[0].autoLogin, true);

    const first = await service.resolveLink(link.code, { needsSession: true });
    assert.equal(first.target.id, 'wallet');
    const decoded = jwt.verify(first.token, process.env.JWT_SECRET || 'SECRET_KEY_123');
    assert.equal(decoded.id, 'u1');

    const second = await service.resolveLink(link.code, { needsSession: true });
    assert.equal(second.token, null);
    assert.equal(second.target.id, 'wallet');
});

test('a link is not consumed when the app already has a session', async () => {
    const { service } = makeEnv({ users: [user] });
    const link = await service.createLink({ phone: '+919520401700', target: { type: 'offer', id: 'b1' } });
    const open = await service.resolveLink(link.code, { needsSession: false });
    assert.equal(open.token, null);
    const later = await service.resolveLink(link.code, { needsSession: true });
    assert.ok(later.token);
});

test('unknown phone gets a link without auto-login', async () => {
    const { service, AppLink } = makeEnv({ users: [] });
    const link = await service.createLink({ phone: '919000000000', target: { type: 'screen', id: 'experts' } });
    assert.equal(AppLink.rows[0].autoLogin, false);
    const result = await service.resolveLink(link.code, { needsSession: true });
    assert.equal(result.token, null);
    assert.equal(result.hasAccount, false);
});

test('expired, malformed and unknown codes do not resolve', async () => {
    const { service, AppLink } = makeEnv({ users: [user] });
    const link = await service.createLink({ phone: '919520401700', target: { type: 'screen', id: 'shop' } });
    AppLink.rows[0].expiresAt = new Date(Date.now() - 1000);
    assert.equal(await service.resolveLink(link.code, {}), null);
    assert.equal(await service.resolveLink('NOT VALID', {}), null);
    assert.equal(await service.resolveLink('abcdefgh', {}), null);
});

test('deactivated users never receive a session', async () => {
    const { service } = makeEnv({ users: [{ ...user, isActive: false }] });
    const link = await service.createLink({ phone: '919520401700', target: { type: 'screen', id: 'shop' } });
    const result = await service.resolveLink(link.code, { needsSession: true });
    assert.equal(result.token, null);
});

test('target validation rejects unknown types, screens and missing ids', async () => {
    const { service } = makeEnv({ users: [user] });
    await assert.rejects(() => service.createLink({ phone: '919520401700', target: { type: 'admin' } }), /target.type/);
    await assert.rejects(() => service.createLink({ phone: '919520401700', target: { type: 'screen', id: 'payouts' } }), /screen/);
    await assert.rejects(() => service.createLink({ phone: '919520401700', target: { type: 'product' } }), /required/);
});

test('APP_LINK_AUTO_LOGIN=false turns session handover off', async () => {
    process.env.APP_LINK_AUTO_LOGIN = 'false';
    try {
        const { service, AppLink } = makeEnv({ users: [user] });
        await service.createLink({ phone: '919520401700', target: { type: 'screen', id: 'shop' } });
        assert.equal(AppLink.rows[0].autoLogin, false);
    } finally {
        delete process.env.APP_LINK_AUTO_LOGIN;
    }
});

test('events map to a screen link and unrelated events get none', async () => {
    const { service } = makeEnv({ users: [user] });
    const booking = await service.linkForEvent({ user, event: 'booking.confirmed', ref: '1' });
    assert.ok(booking.open_link.includes('/open/'));
    assert.equal(booking.open_code.length, 8);
    assert.deepEqual(await service.linkForEvent({ user, event: 'custom.thing', ref: '1' }), {});
});
