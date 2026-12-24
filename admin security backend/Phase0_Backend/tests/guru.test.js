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

let capturedQuery = null;
let updateCall = null;
let rows = [];
let findOneResult = null;

stubModule('../models/Partner/Partner', {
    find(query) {
        capturedQuery = query;
        const chain = { select: () => chain, sort: () => chain, skip: () => chain, limit: () => chain, lean: async () => rows };
        return chain;
    },
    findOne(query) {
        capturedQuery = query;
        const chain = { select: () => chain, lean: async () => findOneResult };
        return chain;
    },
    countDocuments: async () => rows.length,
    findByIdAndUpdate(id, update) {
        updateCall = { id, update };
        const chain = { select: async () => (id === '65f000000000000000000009' ? null : { _id: id, kind: update.$set.kind }) };
        return chain;
    }
});

stubModule('../models/User', {
    findById() {
        const chain = { select: () => chain, lean: async () => ({ _id: 'x1', role: 'admin', isActive: true }) };
        return chain;
    }
});

const { toPublicGuru, visibleGuruFilter } = require('../controllers/User/guruController');
const guruRoutes = require('../routes/UserRoutes/guruRoutes');
const adminGuruRoutes = require('../routes/AdminRoutes/adminGuruRoutes');

const app = express();
app.use(express.json());
app.use('/api/user/gurus', guruRoutes);
app.use('/api/admin/gurus', adminGuruRoutes);

let server;
let base;

test.before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => server.close());

const token = (role) => jwt.sign({ id: 'x1', role }, process.env.JWT_SECRET, { expiresIn: '1h' });

const call = async (path, { method = 'GET', role, body } = {}) => {
    const response = await fetch(base + path, {
        method,
        headers: { 'Content-Type': 'application/json', ...(role ? { Authorization: `Bearer ${token(role)}` } : {}) },
        body: body ? JSON.stringify(body) : undefined
    });
    return { status: response.status, body: await response.json() };
};

test('guest and user can list gurus; query only asks for approved active gurus', async () => {
    rows = [
        { _id: 'g1', fullName: 'Swami One', isOnline: true, isBusy: false },
        { _id: 'g2', fullName: 'Guru Two', isOnline: true, isBusy: true },
        { _id: 'g3', fullName: 'Guru Three', isOnline: false, isBusy: false }
    ];
    for (const role of ['guest', 'user']) {
        const { status, body } = await call('/api/user/gurus?search=a.b(c&specialty=Vedanta', { role });
        assert.equal(status, 200);
        assert.equal(body.count, 3);
        assert.deepEqual(body.data.map((g) => g.status), ['ONLINE', 'BUSY', 'OFFLINE']);
        assert.equal(body.data[0].title, 'Spiritual Guru');
    }
    assert.equal(capturedQuery.kind, 'guru');
    assert.equal(capturedQuery.profileApprovalStatus, 'Approved');
    assert.equal(capturedQuery.isActive, true);
    assert.equal(capturedQuery.specialties, 'Vedanta');
    assert.equal(capturedQuery.fullName.$regex, 'a\\.b\\(c');
});

test('guru list rejects missing token and partner tokens', async () => {
    assert.equal((await call('/api/user/gurus')).status, 401);
    assert.equal((await call('/api/user/gurus', { role: 'partner' })).status, 403);
});

test('guru by id validates id, returns 404 when hidden, 200 when visible', async () => {
    assert.equal((await call('/api/user/gurus/nope', { role: 'guest' })).status, 400);
    findOneResult = null;
    assert.equal((await call('/api/user/gurus/65f000000000000000000009', { role: 'user' })).status, 404);
    findOneResult = { _id: '65f000000000000000000001', fullName: 'Swami', isOnline: true };
    const ok = await call('/api/user/gurus/65f000000000000000000001', { role: 'guest' });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.data.status, 'ONLINE');
    assert.equal(capturedQuery.kind, 'guru');
});

test('public guru shape and filter helpers', () => {
    assert.equal(toPublicGuru({ isBusy: false, isOnline: false }).status, 'OFFLINE');
    assert.equal(visibleGuruFilter().isVerified, true);
});

test('admin guru routes are admin only', async () => {
    assert.equal((await call('/api/admin/gurus', { role: 'guest' })).status, 403);
    assert.equal((await call('/api/admin/gurus', { role: 'user' })).status, 403);
    assert.equal((await call('/api/admin/gurus', { role: 'partner' })).status, 403);
    rows = [{ _id: 'g1', fullName: 'Swami One' }];
    const list = await call('/api/admin/gurus?status=Pending', { role: 'admin' });
    assert.equal(list.status, 200);
    assert.equal(capturedQuery.profileApprovalStatus, 'Pending');
});

test('admin can promote or demote a partner and bad input is rejected', async () => {
    const promote = await call('/api/admin/gurus/65f000000000000000000001/kind', { method: 'PATCH', role: 'admin', body: { kind: 'guru' } });
    assert.equal(promote.status, 200);
    assert.deepEqual(updateCall.update, { $set: { kind: 'guru' } });
    assert.equal((await call('/api/admin/gurus/65f000000000000000000001/kind', { method: 'PATCH', role: 'admin', body: { kind: 'admin' } })).status, 400);
    assert.equal((await call('/api/admin/gurus/bad/kind', { method: 'PATCH', role: 'admin', body: { kind: 'guru' } })).status, 400);
    assert.equal((await call('/api/admin/gurus/65f000000000000000000009/kind', { method: 'PATCH', role: 'admin', body: { kind: 'guru' } })).status, 404);
});
