const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');
const mongoose = require('mongoose');

const root = path.resolve(__dirname, '..');
const abs = (p) => path.join(root, p);

const loadFresh = (modulePath, stubs) => {
    const target = require.resolve(abs(modulePath));
    delete require.cache[target];
    const original = Module._load;
    const resolvedStubs = Object.entries(stubs).map(([key, value]) => {
        let resolved = key;
        try { resolved = require.resolve(abs(key)); } catch (error) { resolved = key; }
        return [key, resolved, value];
    });
    Module._load = function (request, parent, isMain) {
        let key = request;
        if (request.startsWith('.') && parent) {
            try { key = require.resolve(path.resolve(path.dirname(parent.filename), request)); } catch (error) { key = request; }
        }
        for (const [name, resolved, value] of resolvedStubs) {
            if (key === resolved || request === name) return value;
        }
        return original.call(this, request, parent, isMain);
    };
    try { return require(target); } finally { Module._load = original; }
};

const chain = (result) => {
    const c = { select: () => c, session: () => c, lean: async () => result, then: (resolve) => resolve(result) };
    return c;
};

const withEnv = async (vars, fn) => {
    const saved = {};
    for (const key of Object.keys(vars)) { saved[key] = process.env[key]; process.env[key] = vars[key]; }
    try { return await fn(); } finally {
        for (const key of Object.keys(saved)) {
            if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key];
        }
    }
};

const makeLedger = () => {
    const rows = [];
    return {
        rows,
        findOne: (q) => chain(rows.find((r) => r.sourceType === q.sourceType && String(r.sourceId) === String(q.sourceId)) || null),
        create: async (docs) => { rows.push({ ...docs[0] }); return docs; },
        updateOne: async (q, u) => {
            const row = rows.find((r) => r.sourceType === q.sourceType && String(r.sourceId) === String(q.sourceId));
            if (row) Object.assign(row, u.$set);
        }
    };
};

const makeEngine = ({ rules, ledger, adminExists = true }) => {
    const calls = [];
    const userStub = {
        calls,
        findOneAndUpdate: async (filter, update, options) => {
            calls.push({ filter, update, options });
            return adminExists ? { walletBalance: 0 } : null;
        }
    };
    const stubs = {
        'models/Commission/EarningLedger': ledger,
        'models/Commission/CommissionRule': { find: () => chain(rules) },
        'models/Commission/CommissionSettings': { findOne: () => chain(null) },
        'models/Partner/Partner': { findById: () => chain({ kind: 'astrologer' }) },
        'models/User': userStub
    };
    const commission = loadFresh('services/commission/commissionService.js', stubs);
    const settlement = loadFresh('services/commission/settlementService.js', { ...stubs, 'services/commission/commissionService.js': commission });
    return { settlement, userStub };
};

const rule50 = [{ _id: 'r1', percentage: 50, effectiveFrom: new Date(Date.now() - 1000) }];
const args = (extra = {}) => ({ sourceType: 'chat_session', sourceId: 's1', partnerId: 'p1', userId: 'u1', serviceType: 'chat', grossAmount: 100, ...extra });

test('live mode credits the admin share to the admin wallet and flags the ledger row', async () => {
    const ledger = makeLedger();
    const { settlement, userStub } = makeEngine({ rules: rule50, ledger });
    const result = await withEnv({ COMMISSION_ENGINE_MODE: 'live' }, () => settlement.settleService(args()));
    assert.equal(result.partnerAmount, 50);
    assert.equal(result.adminAmount, 50);
    assert.equal(userStub.calls.length, 1);
    assert.deepEqual(userStub.calls[0].filter, { role: 'admin' });
    assert.deepEqual(userStub.calls[0].update, { $inc: { walletBalance: 50 } });
    assert.equal(ledger.rows[0].adminCredited, true);
});

test('shadow mode and creditAdmin false never touch the admin wallet', async () => {
    const shadowEngine = makeEngine({ rules: rule50, ledger: makeLedger() });
    const shadow = await withEnv({ COMMISSION_ENGINE_MODE: 'shadow' }, () => shadowEngine.settlement.settleService(args()));
    assert.equal(shadow.partnerAmount, 100);
    assert.equal(shadowEngine.userStub.calls.length, 0);

    const liveEngine = makeEngine({ rules: rule50, ledger: makeLedger() });
    await withEnv({ COMMISSION_ENGINE_MODE: 'live' }, () => liveEngine.settlement.settleService(args({ creditAdmin: false })));
    assert.equal(liveEngine.userStub.calls.length, 0);
});

test('a repeated settlement never credits the admin twice', async () => {
    const ledger = makeLedger();
    const { settlement, userStub } = makeEngine({ rules: rule50, ledger });
    await withEnv({ COMMISSION_ENGINE_MODE: 'live' }, async () => {
        await settlement.settleService(args());
        const again = await settlement.settleService(args());
        assert.equal(again.alreadySettled, true);
    });
    assert.equal(userStub.calls.length, 1);
});

test('without an admin user the partner is still paid the net share and the row stays unflagged', async () => {
    const ledger = makeLedger();
    const { settlement } = makeEngine({ rules: rule50, ledger, adminExists: false });
    const result = await withEnv({ COMMISSION_ENGINE_MODE: 'live' }, () => settlement.settleService(args()));
    assert.equal(result.partnerAmount, 50);
    assert.notEqual(ledger.rows[0].adminCredited, true);
});

test('wallet end-chat pays the partner the net amount and records the split on the chat', async () => {
    const ledger = makeLedger();
    const { settlement } = makeEngine({ rules: rule50, ledger });

    const saved = [];
    const user = { _id: 'u1', walletBalance: 500, save: async function () { saved.push(['user', this.walletBalance]); } };
    const partner = { _id: 'p1', walletBalance: 10, isBusy: true, save: async function () { saved.push(['partner', this.walletBalance]); } };
    const chat = {
        _id: 's1', partnerId: 'p1', userId: 'u1', ratePerMinute: 10, status: 'active',
        startTime: new Date(Date.now() - 120000),
        save: async function () { saved.push(['chat', this.partnerAmount]); }
    };
    const fakeSession = { startTransaction() {}, commitTransaction: async () => {}, abortTransaction: async () => {}, endSession() {} };

    const originalStart = mongoose.startSession;
    const originalChat = mongoose.models.ChatSession;
    mongoose.startSession = async () => fakeSession;
    mongoose.models.ChatSession = { findById: () => chain(chat) };
    try {
        const wallet = loadFresh('controllers/User/walletController.js', {
            'models/User': { findById: () => chain(user), findOneAndUpdate: async () => ({}) },
            'models/Partner/Partner': { findById: () => chain(partner) },
            'models/Transaction/Transaction': { create: async () => [] },
            'models/E-comm/Order': {},
            'config/razorpay': {},
            'config/firebase': { firestore: () => ({ collection: () => ({ doc: () => ({ set: async () => {} }) }) }) },
            'utils/razorpayPayment': {},
            'services/bookingEventsService': { sendCrmEvent: async () => {} },
            'services/commission/settlementService.js': settlement
        });
        const res = { statusCode: 200, body: null, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } };
        await withEnv({ COMMISSION_ENGINE_MODE: 'live' }, () => wallet.endChat({ body: { sessionId: 's1' }, user: { id: 'u1' } }, res));
        assert.equal(res.statusCode, 200, JSON.stringify(res.body));
        assert.equal(user.walletBalance, 480);
        assert.equal(partner.walletBalance, 20);
        assert.equal(chat.totalAmount, 20);
        assert.equal(chat.partnerAmount, 10);
        assert.equal(chat.commissionAmount, 10);
        assert.equal(chat.commissionPercent, 50);
        assert.equal(ledger.rows[0].sourceType, 'chat_session');
    } finally {
        mongoose.startSession = originalStart;
        if (originalChat) mongoose.models.ChatSession = originalChat; else delete mongoose.models.ChatSession;
    }
});
