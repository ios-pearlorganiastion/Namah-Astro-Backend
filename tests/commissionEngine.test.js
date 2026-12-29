const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'phase1-test-secret-value-1234567890';

const root = path.resolve(__dirname, '..');
const abs = (p) => path.join(root, p);

const loadFresh = (modulePath, stubs) => {
    const target = require.resolve(abs(modulePath));
    delete require.cache[target];
    const original = Module._load;
    Module._load = function (request, parent, isMain) {
        let key = request;
        if (request.startsWith('.') && parent) {
            try {
                key = require.resolve(path.resolve(path.dirname(parent.filename), request));
            } catch (error) {
                key = request;
            }
        }
        for (const [stubPath, value] of Object.entries(stubs)) {
            const resolved = stubPath.startsWith('.') || stubPath.includes('/') && !stubPath.startsWith('firebase')
                ? (() => { try { return require.resolve(abs(stubPath)); } catch (e) { return stubPath; } })()
                : stubPath;
            if (key === resolved || request === stubPath) return value;
        }
        return original.call(this, request, parent, isMain);
    };
    try {
        return require(target);
    } finally {
        Module._load = original;
    }
};

const makeRes = () => ({
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
});

const chain = (result) => {
    const c = { select: () => c, lean: async () => result, then: (resolve) => resolve(result) };
    return c;
};

const firebaseStub = (claims) => ({
    auth: () => ({ verifyIdToken: async () => claims })
});

const withEnv = async (vars, fn) => {
    const saved = {};
    for (const key of Object.keys(vars)) {
        saved[key] = process.env[key];
        if (vars[key] === undefined) delete process.env[key];
        else process.env[key] = vars[key];
    }
    try {
        return await fn();
    } finally {
        for (const key of Object.keys(saved)) {
            if (saved[key] === undefined) delete process.env[key];
            else process.env[key] = saved[key];
        }
    }
};


const stubLedger = () => {
    const rows = [];
    const model = {
        rows,
        failNext: false,
        createOptions: [],
        findOne: (query) => chain(rows.find((r) => r.sourceType === query.sourceType && String(r.sourceId) === String(query.sourceId)) || null),
        create: async (docs, options) => {
            if (model.failNext) { model.failNext = false; throw new Error('db down'); }
            const doc = docs[0];
            if (rows.some((r) => r.sourceType === doc.sourceType && String(r.sourceId) === String(doc.sourceId))) {
                const error = new Error('dup'); error.code = 11000; throw error;
            }
            model.createOptions.push(options || null);
            rows.push({ _id: `l${rows.length}`, ...doc });
            return [doc];
        },
        updateOne: async (query, update) => {
            const row = rows.find((r) => r.sourceType === query.sourceType && String(r.sourceId) === String(query.sourceId));
            if (row) Object.assign(row, update.$set);
            return { modifiedCount: row ? 1 : 0 };
        }
    };
    return model;
};

const engineStubs = (ledger, rules, partnerKind = 'astrologer') => ({
    'models/Commission/EarningLedger': ledger,
    'models/Commission/CommissionRule': { find: () => chain(rules) },
    'models/Commission/CommissionSettings': { findOne: () => chain(null) },
    'models/Partner/Partner': { findById: () => chain({ kind: partnerKind }) },
    'models/User': { findOneAndUpdate: async () => ({ walletBalance: 0 }) }
});

const loadEngine = (ledger, rules, partnerKind) => {
    const stubs = engineStubs(ledger, rules, partnerKind);
    const commission = loadFresh('services/commission/commissionService.js', stubs);
    const settlement = loadFresh('services/commission/settlementService.js', { ...stubs, 'services/commission/commissionService.js': commission });
    return { commission, settlement };
};

const rule = (fields) => ({ _id: `r-${Math.random()}`, effectiveFrom: new Date(Date.now() - 1000), percentage: 10, ...fields });

test('commission rule resolution picks the most specific rule', async () => {
    const rules = [
        rule({ percentage: 5 }),
        rule({ percentage: 8, serviceType: 'chat' }),
        rule({ percentage: 12, partnerKind: 'guru' }),
        rule({ percentage: 15, partnerKind: 'guru', serviceType: 'chat' }),
        rule({ percentage: 25, partnerId: 'p1' }),
        rule({ percentage: 30, partnerId: 'p1', serviceType: 'call' }),
        rule({ percentage: 99, partnerId: 'p9', serviceType: 'chat' }),
        rule({ percentage: 77, serviceType: 'video', effectiveFrom: new Date(Date.now() + 86400000) })
    ];
    const { commission } = loadEngine(stubLedger(), rules);
    const pick = async (args) => (await commission.resolveRule(args))?.percentage;

    assert.equal(await pick({ partnerId: 'p1', partnerKind: 'astrologer', serviceType: 'call' }), 30);
    assert.equal(await pick({ partnerId: 'p1', partnerKind: 'astrologer', serviceType: 'chat' }), 25);
    assert.equal(await pick({ partnerId: 'p2', partnerKind: 'guru', serviceType: 'chat' }), 15);
    assert.equal(await pick({ partnerId: 'p2', partnerKind: 'guru', serviceType: 'call' }), 12);
    assert.equal(await pick({ partnerId: 'p2', partnerKind: 'astrologer', serviceType: 'chat' }), 8);
    assert.equal(await pick({ partnerId: 'p2', partnerKind: 'astrologer', serviceType: 'call' }), 5);
    assert.equal(await pick({ partnerId: 'p2', partnerKind: 'astrologer', serviceType: 'video' }), 5);
});

test('commission split uses integer paise with a stable rounding rule', () => {
    const { commission } = loadEngine(stubLedger(), []);
    assert.deepEqual(commission.computeSplit(10000, 20), { adminPaise: 2000, partnerPaise: 8000 });
    assert.deepEqual(commission.computeSplit(3333, 12.5), { adminPaise: 417, partnerPaise: 2916 });
    assert.deepEqual(commission.computeSplit(999, 0), { adminPaise: 0, partnerPaise: 999 });
    assert.deepEqual(commission.computeSplit(999, 100), { adminPaise: 999, partnerPaise: 0 });
    for (const pct of [0.01, 7.77, 33.33, 50, 99.99]) {
        const split = commission.computeSplit(12345, pct);
        assert.equal(split.adminPaise + split.partnerPaise, 12345);
    }
    assert.equal(commission.toPaise(42.5), 4250);
    assert.equal(commission.toPaise(0.1 + 0.2), 30);
});

const settleArgs = (extra = {}) => ({
    sourceType: 'session',
    sourceId: 'src-1',
    partnerId: 'p1',
    userId: 'u1',
    serviceType: 'chat',
    grossAmount: 100,
    ...extra
});

test('shadow mode records the would-be split but keeps legacy amounts', async () => {
    const ledger = stubLedger();
    const { settlement } = loadEngine(ledger, [rule({ percentage: 20 })]);
    const result = await withEnv({ COMMISSION_ENGINE_MODE: 'shadow' }, () => settlement.settleService(settleArgs()));
    assert.equal(result.partnerAmount, 100);
    assert.equal(ledger.rows.length, 1);
    assert.equal(ledger.rows[0].partnerPaise, 8000);
    assert.equal(ledger.rows[0].adminPaise, 2000);
    assert.equal(ledger.rows[0].legacyPartnerPaise, 10000);
    assert.equal(ledger.rows[0].mode, 'shadow');

    const again = await withEnv({ COMMISSION_ENGINE_MODE: 'shadow' }, () => settlement.settleService(settleArgs()));
    assert.equal(again.alreadySettled, true);
    assert.equal(again.partnerAmount, 100);
    assert.equal(ledger.rows.length, 1);
});

test('shadow mode keeps a custom legacy amount', async () => {
    const ledger = stubLedger();
    const { settlement } = loadEngine(ledger, [rule({ percentage: 20 })]);
    const result = await withEnv({ COMMISSION_ENGINE_MODE: 'shadow' }, () =>
        settlement.settleService(settleArgs({ legacyPartnerAmount: 90 })));
    assert.equal(result.partnerAmount, 90);
    assert.equal(result.adminAmount, 10);
    assert.equal(ledger.rows[0].legacyPartnerPaise, 9000);
});

test('live mode pays the engine split once and never twice', async () => {
    const ledger = stubLedger();
    const { settlement } = loadEngine(ledger, [rule({ percentage: 20 })]);
    const live = (args) => withEnv({ COMMISSION_ENGINE_MODE: 'live' }, () => settlement.settleService(args));

    const first = await live(settleArgs());
    assert.equal(first.partnerAmount, 80);
    assert.equal(first.adminAmount, 20);
    assert.equal(first.commissionPct, 20);
    assert.equal(ledger.rows[0].mode, 'live');

    const second = await live(settleArgs());
    assert.equal(second.alreadySettled, true);
    assert.equal(second.partnerAmount, 0);
    assert.equal(ledger.rows.length, 1);

    const other = await live(settleArgs({ sourceId: 'src-2', grossAmount: 33.33 }));
    assert.equal(other.partnerAmount + other.adminAmount, 33.33);
});

test('with no rule the engine fails safe at 0 percent and flags the row', async () => {
    const ledger = stubLedger();
    const { settlement } = loadEngine(ledger, []);
    const result = await withEnv({ COMMISSION_ENGINE_MODE: 'live' }, () => settlement.settleService(settleArgs()));
    assert.equal(result.partnerAmount, 100);
    assert.equal(ledger.rows[0].ruleMissing, true);
    assert.equal(ledger.rows[0].commissionPct, 0);
});

test('mode off writes nothing and zero or invalid input is ignored', async () => {
    const ledger = stubLedger();
    const { settlement } = loadEngine(ledger, [rule({ percentage: 20 })]);
    const off = await withEnv({ COMMISSION_ENGINE_MODE: 'off' }, () => settlement.settleService(settleArgs()));
    assert.equal(off.partnerAmount, 100);
    const zero = await withEnv({ COMMISSION_ENGINE_MODE: 'live' }, () => settlement.settleService(settleArgs({ grossAmount: 0 })));
    assert.equal(zero.partnerAmount, 0);
    const noPartner = await withEnv({ COMMISSION_ENGINE_MODE: 'live' }, () => settlement.settleService(settleArgs({ partnerId: null })));
    assert.equal(noPartner.partnerAmount, 100);
    assert.equal(ledger.rows.length, 0);
});

test('a ledger failure never blocks payment outside a transaction', async () => {
    const ledger = stubLedger();
    const { settlement } = loadEngine(ledger, [rule({ percentage: 20 })]);
    ledger.failNext = true;
    const originalError = console.error;
    console.error = () => {};
    try {
        const result = await withEnv({ COMMISSION_ENGINE_MODE: 'live' }, () => settlement.settleService(settleArgs()));
        assert.equal(result.partnerAmount, 100);
    } finally {
        console.error = originalError;
    }
});

test('inside a transaction live mode writes with the session, shadow mode does not', async () => {
    const ledger = stubLedger();
    const { settlement } = loadEngine(ledger, [rule({ percentage: 20 })]);
    const session = { id: 'txn' };
    await withEnv({ COMMISSION_ENGINE_MODE: 'live' }, () => settlement.settleService(settleArgs({ session })));
    await withEnv({ COMMISSION_ENGINE_MODE: 'shadow' }, () => settlement.settleService(settleArgs({ sourceId: 'src-2', session })));
    assert.deepEqual(ledger.createOptions[0], { session });
    assert.equal(ledger.createOptions[1], null);

    ledger.failNext = true;
    await assert.rejects(
        withEnv({ COMMISSION_ENGINE_MODE: 'live' }, () => settlement.settleService(settleArgs({ sourceId: 'src-3', session }))),
        /db down/
    );
});

test('booking modes map to service types', () => {
    const { settlement } = loadEngine(stubLedger(), []);
    assert.equal(settlement.serviceTypeFromBookingMode('Chat'), 'chat');
    assert.equal(settlement.serviceTypeFromBookingMode('Voice Call'), 'call');
    assert.equal(settlement.serviceTypeFromBookingMode('Video Call'), 'video');
});

const endSessionHarness = (mode, rules) => {
    const ledger = stubLedger();
    const partnerCredits = [];
    const userDebits = [];
    const sessionReq = {
        _id: '65f000000000000000000010',
        status: 'active',
        type: 'chat',
        startTime: new Date(Date.now() - 5 * 60 * 1000),
        ratePerMin: 10,
        user: { _id: '65f000000000000000000011' },
        partner: { _id: '65f000000000000000000012' },
        chatRoomId: null
    };
    const stubs = {
        ...engineStubs(ledger, rules),
        'models/SessionRequest/SessionRequest': {
            findOne: () => ({ populate: async () => sessionReq }),
            findOneAndUpdate: async () => ({ ...sessionReq, status: 'completed' }),
            findById: async () => sessionReq
        },
        'models/Partner/Partner': {
            findById: () => chain({ kind: 'astrologer' }),
            findByIdAndUpdate: async (id, update) => { partnerCredits.push(update.$inc.walletBalance); }
        },
        'models/User': { findByIdAndUpdate: async (id, update) => { userDebits.push(update.$inc.walletBalance); } },
        'firebase-admin/firestore': { FieldValue: { serverTimestamp: () => 'now' } },
        'config/firebase': {
            firestore: { collection: () => ({ doc: () => ({ set: async () => {} }) }) },
            database: () => ({ ref: () => ({ update: () => Promise.resolve() }) })
        },
        'services/exotelService': { triggerExotelCall: async () => {} },
        'services/bookingEventsService': { sendBookingConfirmedEvent: async () => {} }
    };
    const commission = loadFresh('services/commission/commissionService.js', stubs);
    const settlement = loadFresh('services/commission/settlementService.js', { ...stubs, 'services/commission/commissionService.js': commission });
    const ctl = loadFresh('controllers/sessionController/sessionController.js', { ...stubs, 'services/commission/settlementService.js': settlement });
    return { ctl, ledger, partnerCredits, userDebits };
};

test('ending a chat pays the astrologer in full in shadow mode and the net share in live mode', async () => {
    const shadow = endSessionHarness('shadow', [rule({ percentage: 20 })]);
    await withEnv({ COMMISSION_ENGINE_MODE: 'shadow' }, async () => {
        const res = makeRes();
        await shadow.ctl.endSession({ body: { requestId: '65f000000000000000000010' }, user: { id: '65f000000000000000000011' } }, res);
        assert.equal(res.statusCode, 200);
    });
    assert.deepEqual(shadow.userDebits, [-50]);
    assert.deepEqual(shadow.partnerCredits, [50]);
    assert.equal(shadow.ledger.rows[0].partnerPaise, 4000);

    const live = endSessionHarness('live', [rule({ percentage: 20 })]);
    await withEnv({ COMMISSION_ENGINE_MODE: 'live' }, async () => {
        const res = makeRes();
        await live.ctl.endSession({ body: { requestId: '65f000000000000000000010' }, user: { id: '65f000000000000000000011' } }, res);
        assert.equal(res.statusCode, 200);
    });
    assert.deepEqual(live.userDebits, [-50]);
    assert.deepEqual(live.partnerCredits, [40]);

    await withEnv({ COMMISSION_ENGINE_MODE: 'live' }, async () => {
        const res = makeRes();
        await live.ctl.endSession({ body: { requestId: '65f000000000000000000010' }, user: { id: '65f000000000000000000011' } }, res);
    });
    assert.deepEqual(live.partnerCredits, [40]);
});

const webhookHarness = (rules) => {
    const ledger = stubLedger();
    const partnerCredits = [];
    const sessionReq = {
        _id: '65f000000000000000000020',
        status: 'active',
        type: 'call',
        ratePerMin: 10,
        startTime: new Date(Date.now() - 3 * 60 * 1000),
        user: '65f000000000000000000021',
        partner: '65f000000000000000000022',
        save: async () => {}
    };
    const stubs = {
        ...engineStubs(ledger, rules),
        'models/SessionRequest/SessionRequest': { findById: async () => sessionReq },
        'models/Partner/Partner': {
            findById: () => chain({ kind: 'astrologer' }),
            findByIdAndUpdate: async (id, update) => { partnerCredits.push(update.$inc.walletBalance); }
        },
        'models/User': { findByIdAndUpdate: async () => {} },
        'firebase-admin': { firestore: () => ({ collection: () => ({ doc: () => ({ set: async () => {} }) }) }) }
    };
    const commission = loadFresh('services/commission/commissionService.js', stubs);
    const settlement = loadFresh('services/commission/settlementService.js', { ...stubs, 'services/commission/commissionService.js': commission });
    const ctl = loadFresh('controllers/callController/callWebhookController.js', { ...stubs, 'services/commission/settlementService.js': settlement });
    return { ctl, ledger, partnerCredits };
};

test('the call webhook settles through the engine and ignores a repeated webhook in live mode', async () => {
    const h = webhookHarness([rule({ percentage: 25, serviceType: 'call' })]);
    const req = { query: { requestId: '65f000000000000000000020', ConversationDuration: '150' }, body: {} };
    await withEnv({ COMMISSION_ENGINE_MODE: 'live' }, async () => {
        const res = makeRes();
        await h.ctl.handleExotelWebhook(req, res);
        assert.equal(res.statusCode, 200);
    });
    assert.deepEqual(h.partnerCredits, [22.5]);
    assert.equal(h.ledger.rows[0].serviceType, 'call');
    assert.equal(h.ledger.rows[0].commissionPct, 25);
});

test('commission rules API validates input and records changes', async () => {
    const audits = [];
    const created = [];
    let activeRules = [{ _id: 'old', percentage: 10, serviceType: 'chat' }];
    const CommissionRule = {
        SERVICE_TYPES: ['chat', 'call', 'video', 'live_gift'],
        PARTNER_KINDS: ['astrologer', 'guru'],
        find: () => chain(activeRules),
        updateMany: async () => { activeRules = []; },
        create: async (doc) => { created.push(doc); return { _id: 'new', ...doc }; }
    };
    const ctl = loadFresh('controllers/admin/commissionEngineController.js', {
        'models/Commission/CommissionRule': CommissionRule,
        'models/Commission/CommissionSettings': { findOneAndUpdate: async () => ({}), findOne: () => chain(null) },
        'models/Commission/EarningLedger': {},
        'models/SessionRequest/SessionRequest': {},
        'models/Booking/Booking': {},
        'models/Partner/Partner': { exists: async () => true },
        'services/auditService': { logAdminAction: async (req, entry) => audits.push(entry) },
        'services/commission/commissionService.js': {
            getEngineMode: async () => 'shadow', resolveRule: async () => null,
            computeSplit: () => ({}), toPaise: (v) => v, invalidateCache: () => {}
        }
    });
    const call = async (body) => { const res = makeRes(); await ctl.saveRule({ body, user: { id: 'admin1' } }, res); return res; };

    assert.equal((await call({ percentage: 101 })).statusCode, 400);
    assert.equal((await call({ percentage: -1 })).statusCode, 400);
    assert.equal((await call({ percentage: 'abc' })).statusCode, 400);
    assert.equal((await call({ percentage: 10, serviceType: 'tarot' })).statusCode, 400);
    assert.equal((await call({ percentage: 10, partnerId: 'nope' })).statusCode, 400);
    assert.equal((await call({ percentage: 10, partnerId: '65f000000000000000000001', partnerKind: 'guru' })).statusCode, 400);
    assert.equal((await call({ percentage: 10, effectiveFrom: '2999-01-01' })).statusCode, 400);

    const ok = await call({ percentage: 12.345, serviceType: 'chat', note: 'festival' });
    assert.equal(ok.statusCode, 201);
    assert.equal(created[0].percentage, 12.35);
    assert.equal(audits[0].action, 'commission_rule_change');
    assert.equal(audits[0].meta.before, 10);

    const mode = async (body) => { const res = makeRes(); await ctl.setMode({ body, user: { id: 'admin1' } }, res); return res; };
    assert.equal((await mode({ engineMode: 'live' })).statusCode, 400);
    assert.equal((await mode({ engineMode: 'banana' })).statusCode, 400);
    assert.equal((await mode({ engineMode: 'live', confirm: true })).statusCode, 200);
    assert.equal(audits[audits.length - 1].action, 'commission_mode_change');
});
