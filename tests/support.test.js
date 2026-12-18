const assert = require('assert');
const Module = require('module');
const path = require('path');

const root = path.resolve(__dirname, '..');
const stubs = {};
const origLoad = Module._load;
const key = (p) => path.relative(root, p).replace(/\\/g, '/');
Module._load = function (request, parent, ...rest) {
    if (parent && request.startsWith('.')) {
        const k = key(path.resolve(path.dirname(parent.filename), request)).replace(/\.js$/, '');
        if (stubs[k]) return stubs[k];
    }
    return origLoad.call(this, request, parent, ...rest);
};

const mk = (rows) => {
    const q = (list) => ({
        sort() { return this; }, limit() { return this; },
        populate() { return this; }, select() { return this; },
        then: (r, j) => Promise.resolve(list).then(r, j)
    });
    return {
        rows,
        findOne: async (f) => rows.find((r) => Object.keys(f).every((k) => r[k] === f[k])) || null,
        findById: (id) => { const v = rows.find((r) => String(r._id) === String(id)) || null; const o = q(v); return o; },
        countDocuments: async (f) => rows.filter((r) => Object.keys(f).every((k) => {
            const c = f[k];
            if (c && c.$in) return c.$in.includes(r[k]);
            return r[k] === c;
        })).length,
        find: (f) => q(rows.filter((r) => Object.keys(f).every((k) => r[k] === f[k]))),
        updateMany: async (f, u) => {
            let n = 0;
            rows.forEach((r) => {
                const idOk = !f._id || f._id.$in.map(String).includes(String(r._id));
                if (idOk && r.adminSeenAt === f.adminSeenAt) { Object.assign(r, u.$set); n++; }
            });
            return { modifiedCount: n };
        }
    };
};

const id = (n) => String(n).padStart(24, '0');
const users = mk([{ _id: id(1), firebaseUid: 'uidUSER1', fullName: 'Asha', mobile: '9876543210', email: 'asha@x.com', password: 'h', otp: '1', fcmToken: 't', walletBalance: 50, isActive: true }]);
const partners = mk([{ _id: id(2), fullName: 'Guru Ji', mobile: '9000000001', kind: 'astrologer', fcmToken: 'pt', kycStatus: 'approved' }]);
const pandits = mk([]);
const tickets = mk([
    { _id: id(10), raisedBy: id(1), raisedByModel: 'User', subject: 'Pay', status: 'Pending', priority: 'High', adminSeenAt: null, createdAt: new Date(), save: async function () { return this; } },
    { _id: id(11), raisedBy: id(2), raisedByModel: 'Partner', subject: 'KYC', status: 'Pending', priority: 'Low', adminSeenAt: null, createdAt: new Date(), save: async function () { return this; } },
    { _id: id(12), raisedBy: id(1), raisedByModel: 'User', subject: 'Old', status: 'Resolved', priority: 'Low', adminSeenAt: null, createdAt: new Date(), save: async function () { return this; } }
]);
const logs = [];
const pushes = [];

stubs['models/User'] = users;
stubs['models/Partner/Partner'] = partners;
stubs['models/Pandit/Pandit'] = pandits;
stubs['models/Ticket/Ticket'] = tickets;
stubs['models/Admin/AdminAuditLog'] = { create: async (d) => { logs.push(d); return d; } };
stubs['utils/notificationService'] = async (...a) => { pushes.push(a); return 'ok'; };

const chat = require('../controllers/admin/chatUserController');
const tc = require('../controllers/ticketController/ticketController');

const call = async (fn, req) => {
    let out;
    const res = { status(c) { this.code = c; return this; }, json(b) { out = { code: this.code, body: b }; return this; } };
    await fn({ user: { id: 'admin1', role: 'admin' }, params: {}, query: {}, body: {}, ...req }, res);
    return out;
};

(async () => {
    let r = await call(chat.getChatUserProfile, { params: { id: 'uidUSER1' }, query: { role: 'user' } });
    assert.strictEqual(r.body.found, true);
    assert.strictEqual(r.body.profile.mobile, '98******10');
    assert.strictEqual(r.body.profile.email, 'a***@x.com');
    ['password', 'otp', 'fcmToken'].forEach((k) => assert.ok(!(k in r.body.profile)));
    assert.strictEqual(r.body.stats.tickets, 2);
    assert.strictEqual(logs.at(-1).action, 'view_chat_user');

    r = await call(chat.getChatUserProfile, { params: { id: 'uidUSER1' }, query: { reveal: '1' } });
    assert.strictEqual(r.body.profile.mobile, '9876543210');
    assert.strictEqual(logs.at(-1).action, 'reveal_contact');

    r = await call(chat.getChatUserProfile, { params: { id: id(2) }, query: { role: 'partner' } });
    assert.strictEqual(r.body.profile.role, 'partner');
    assert.strictEqual(r.body.profile.kind, 'astrologer');

    r = await call(chat.getChatUserProfile, { params: { id: id(2) }, query: { role: 'user' } });
    assert.strictEqual(r.body.found, false);

    r = await call(chat.getChatUserProfile, { params: { id: 'ghostUid' } });
    assert.strictEqual(r.body.found, false);

    r = await call(tc.getTicketSummaryAdmin, {});
    assert.strictEqual(r.body.summary.new, 2);
    assert.strictEqual(r.body.summary.open, 2);
    assert.strictEqual(r.body.summary.urgent, 1);

    r = await call(tc.markTicketsSeenAdmin, { body: { ids: [id(10), 'bad'] } });
    assert.strictEqual(r.body.modified, 1);
    r = await call(tc.getTicketSummaryAdmin, {});
    assert.strictEqual(r.body.summary.new, 1);

    r = await call(tc.updateTicketStatusAdmin, { params: { id: id(11) }, body: { status: 'In Progress', adminResponse: 'Checking' } });
    assert.strictEqual(r.code, 200);
    assert.strictEqual(pushes.length, 1);
    assert.strictEqual(pushes[0][0], 'pt');
    assert.strictEqual(pushes[0][1].type, 'ticket');
    assert.ok(tickets.rows[1].adminSeenAt);

    r = await call(tc.updateTicketStatusAdmin, { params: { id: id(11) }, body: { status: 'In Progress', adminResponse: 'Checking' } });
    assert.strictEqual(pushes.length, 1);

    r = await call(tc.markTicketsSeenAdmin, { body: {} });
    assert.strictEqual(r.body.modified, 1);
    console.log('all support tests passed');
})().catch((e) => { console.error(e); process.exit(1); });
