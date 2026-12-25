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



const mongoose = require('mongoose');

const earningsHarness = ({ sessionFacet, ledgerAggregate, ledgerRows, sessions }) => {
    mongoose.models.ChatSession = {
        aggregate: async () => [{}],
        find: () => ({ populate: () => ({ lean: async () => [] }) }),
        findOne: () => ({ populate: () => ({ lean: async () => null }) })
    };
    const SessionRequest = {
        collection: { name: 'sessionrequests' },
        aggregate: async () => sessionFacet,
        find: () => ({ populate: () => ({ lean: async () => sessions }) }),
        findOne: () => ({ populate: () => ({ lean: async () => sessions[0] || null }) })
    };
    const EarningLedger = {
        aggregate: async (pipeline) => ledgerAggregate(pipeline),
        find: () => ({ select: () => ({ lean: async () => ledgerRows }) })
    };
    const adjustment = loadFresh('services/commission/earningsAdjustment.js', {
        'models/Commission/EarningLedger': EarningLedger,
        'models/SessionRequest/SessionRequest': SessionRequest
    });
    return loadFresh('controllers/Patner/partnerEarningsController.js', {
        'models/SessionRequest/SessionRequest': SessionRequest,
        'models/Booking/Booking': {},
        'services/commission/earningsAdjustment.js': adjustment
    });
};

const PARTNER_ID = '65f000000000000000000030';

test('partner earnings summary shows the net amount after live commission', async () => {
    const facet = (earnings) => [{ _id: null, totalEarnings: earnings, totalSessions: 2, totalSeconds: 600 }];
    const ctl = earningsHarness({
        sessionFacet: [{ lifetime: facet(500), today: facet(100), weekly: facet(300), monthly: facet(400) }],
        ledgerAggregate: async () => [{
            lifetime: [{ paise: 10000 }],
            today: [{ paise: 2000 }],
            weekly: [{ paise: 6000 }],
            monthly: [{ paise: 8000 }]
        }],
        ledgerRows: [],
        sessions: []
    });
    const res = makeRes();
    await ctl.getPartnerEarningsSummary({ user: { id: PARTNER_ID } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data.lifetime.totalEarnings, 400);
    assert.equal(res.body.data.today.totalEarnings, 80);
    assert.equal(res.body.data.thisWeek.totalEarnings, 240);
    assert.equal(res.body.data.thisMonth.totalEarnings, 320);
});

test('partner earnings summary is unchanged when there is no live commission', async () => {
    const facet = (earnings) => [{ _id: null, totalEarnings: earnings, totalSessions: 2, totalSeconds: 600 }];
    const ctl = earningsHarness({
        sessionFacet: [{ lifetime: facet(500), today: facet(100), weekly: facet(300), monthly: facet(400) }],
        ledgerAggregate: async () => [{ lifetime: [], today: [], weekly: [], monthly: [] }],
        ledgerRows: [],
        sessions: []
    });
    const res = makeRes();
    await ctl.getPartnerEarningsSummary({ user: { id: PARTNER_ID } }, res);
    assert.equal(res.body.data.lifetime.totalEarnings, 500);
    assert.equal(res.body.data.today.totalEarnings, 100);
});

test('call history and detail show gross, commission and net for live-settled sessions', async () => {
    const sessionId = '65f000000000000000000040';
    const sessions = [
        { _id: sessionId, type: 'chat', status: 'completed', ratePerMin: 10, durationMinutes: 5, totalDeductedAmount: 50, createdAt: new Date(), user: { _id: 'u1', fullName: 'A' } },
        { _id: '65f000000000000000000041', type: 'call', status: 'completed', ratePerMin: 10, durationMinutes: 2, totalDeductedAmount: 20, createdAt: new Date(Date.now() - 1000), user: null }
    ];
    const ctl = earningsHarness({
        sessionFacet: [],
        ledgerAggregate: async () => [],
        ledgerRows: [{ sourceId: sessionId, grossPaise: 5000, adminPaise: 1000, partnerPaise: 4000, commissionPct: 20 }],
        sessions
    });
    const res = makeRes();
    await ctl.getCallWiseEarnings({ user: { id: PARTNER_ID }, query: {} }, res);
    assert.equal(res.statusCode, 200);
    const [settled, plain] = res.body.data;
    assert.equal(settled.earnedAmount, 40);
    assert.equal(settled.grossAmount, 50);
    assert.equal(settled.commissionPercent, 20);
    assert.equal(settled.commissionAmount, 10);
    assert.equal(plain.earnedAmount, 20);
    assert.equal(plain.commissionPercent, undefined);

    const res2 = makeRes();
    await ctl.getCallEarningById({ user: { id: PARTNER_ID }, params: { sessionId } }, res2);
    assert.equal(res2.statusCode, 200);
    assert.equal(res2.body.data.earnedAmount, 40);
    assert.equal(res2.body.data.commissionAmount, 10);
});

test('earnings graph subtracts commission per bucket', async () => {
    const day = new Date().toISOString().slice(0, 10);
    const ctl = earningsHarness({
        sessionFacet: [{ _id: day, earnings: 100, sessionsCount: 2, totalSeconds: 120 }],
        ledgerAggregate: async () => [{ _id: day, paise: 2500 }],
        ledgerRows: [],
        sessions: []
    });
    const res = makeRes();
    await ctl.getPartnerEarningsGraph({ user: { id: PARTNER_ID }, query: { period: 'daily', type: 'call' } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data[0].period, day);
    assert.equal(res.body.data[0].earnings, 75);
});
