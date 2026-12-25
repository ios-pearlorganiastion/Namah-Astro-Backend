const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');

process.env.JWT_SECRET = 'phase3-test-secret-value-1234567890';

const root = path.resolve(__dirname, '..');
const abs = (p) => path.join(root, p);

const loadFresh = (modulePaths, stubs) => {
    const original = Module._load;
    const resolvedStubs = Object.entries(stubs).map(([p, v]) => [require.resolve(abs(p)), v]);
    for (const p of modulePaths) delete require.cache[require.resolve(abs(p))];
    Module._load = function (request, parent, isMain) {
        if (request.startsWith('.') && parent) {
            try {
                const key = require.resolve(path.resolve(path.dirname(parent.filename), request));
                const hit = resolvedStubs.find(([p]) => p === key);
                if (hit) return hit[1];
            } catch (error) {
                // fall through to the real loader
            }
        }
        return original.call(this, request, parent, isMain);
    };
    try {
        return modulePaths.map((p) => require(abs(p)));
    } finally {
        Module._load = original;
    }
};

const makeRes = () => ({
    statusCode: 200,
    body: null,
    headers: {},
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    send(body) { this.body = body; return this; },
    setHeader(k, v) { this.headers[k] = v; }
});

const dateRange = require(abs('services/earnings/dateRange'));
const { resolveRange, previousRange, granularityFor, bucketKeys, bucketKey } = dateRange;

const NOW = new Date('2026-12-22T12:45:00Z');

test('today starts at IST midnight', () => {
    const r = resolveRange({ preset: 'today' }, NOW);
    assert.equal(r.from.toISOString(), '2026-12-21T18:30:00.000Z');
    assert.equal(r.to.toISOString(), '2026-12-22T18:30:00.000Z');
    assert.equal(r.fromLabel, '2026-12-22');
});

test('after 18:30 UTC the IST day has already rolled over', () => {
    const r = resolveRange({ preset: 'today' }, new Date('2026-12-22T19:00:00Z'));
    assert.equal(r.fromLabel, '2026-12-23');
});

test('this week starts Monday, last month is a full month', () => {
    const week = resolveRange({ preset: 'this_week' }, NOW);
    assert.equal(week.fromLabel, '2026-12-21');
    const last = resolveRange({ preset: 'last_month' }, NOW);
    assert.equal(last.fromLabel, '2026-11-01');
    assert.equal(last.toLabel, '2026-11-30');
});

test('financial year runs April to March', () => {
    const fy = resolveRange({ preset: 'this_fy' }, NOW);
    assert.equal(fy.fromLabel, '2026-04-01');
    const early = resolveRange({ preset: 'this_fy' }, new Date('2027-02-10T10:00:00Z'));
    assert.equal(early.fromLabel, '2026-04-01');
    const last = resolveRange({ preset: 'last_fy' }, NOW);
    assert.equal(last.fromLabel, '2025-04-01');
    assert.equal(last.toLabel, '2026-03-31');
});

test('custom ranges are validated', () => {
    assert.ok(resolveRange({ preset: 'custom', from: '2026-13-01', to: '2026-12-01' }, NOW).error);
    assert.ok(resolveRange({ preset: 'custom', from: '2026-12-05', to: '2026-12-01' }, NOW).error);
    assert.ok(resolveRange({ preset: 'custom', from: '2020-01-01', to: '2026-12-01' }, NOW).error);
    assert.ok(resolveRange({ preset: 'bogus' }, NOW).error);
    const ok = resolveRange({ preset: 'custom', from: '2026-12-01', to: '2026-12-07' }, NOW);
    assert.equal(ok.days, 7);
});

test('previous range is the same length right before', () => {
    const r = resolveRange({ preset: 'last_7_days' }, NOW);
    const p = previousRange(r);
    assert.equal(p.to.getTime(), r.from.getTime());
    assert.equal(p.days, 7);
});

test('granularity and bucket keys', () => {
    assert.equal(granularityFor(30), 'day');
    assert.equal(granularityFor(120), 'week');
    assert.equal(granularityFor(365), 'month');
    assert.equal(bucketKey('2026-12-23', 'week'), '2026-12-21');
    assert.equal(bucketKey('2026-12-23', 'month'), '2026-12');
    const r = resolveRange({ preset: 'custom', from: '2026-12-20', to: '2026-12-28' }, NOW);
    assert.deepEqual(bucketKeys(r, 'week'), ['2026-12-14', '2026-12-21', '2026-12-28']);
    assert.equal(bucketKeys(r, 'day').length, 9);
});

const makeLedger = (handlers) => {
    const calls = [];
    return {
        calls,
        aggregate: async (pipeline) => {
            calls.push(pipeline);
            return handlers(pipeline);
        },
        find: () => {
            const c = { sort: () => c, limit: () => c, lean: async () => handlers.find || [] };
            return c;
        }
    };
};

const load = (ledger, partners = []) => {
    const Partner = {
        find: () => ({ select: () => ({ lean: async () => partners }) }),
        findById: () => ({ select: () => ({ lean: async () => partners[0] || null }) })
    };
    const stubs = {
        'models/Commission/EarningLedger': ledger,
        'models/Partner/Partner': Partner
    };
    const [queries, controller] = loadFresh(
        ['services/earnings/earningsQueries', 'controllers/admin/earningsDashboardController'],
        stubs
    );
    return { queries, controller };
};

const stage = (pipeline, name) => pipeline.find((s) => s[name]);

test('summary totals, effective rate and compare', async () => {
    const ledger = makeLedger((pipeline) => {
        const group = stage(pipeline, '$group');
        const from = stage(pipeline, '$match').$match.settledAt.$gte;
        const previous = from.toISOString() < '2026-12-01T00:00:00.000Z';
        if (stage(pipeline, '$count')) return [{ n: 2 }];
        if (group.$group._id === '$mode') {
            return previous
                ? [{ _id: 'live', count: 2, grossPaise: 10000, adminPaise: 2000, partnerPaise: 8000 }]
                : [
                    { _id: 'live', count: 3, grossPaise: 30000, adminPaise: 6000, partnerPaise: 24000 },
                    { _id: 'shadow', count: 1, grossPaise: 10000, adminPaise: 2000, partnerPaise: 8000 }
                ];
        }
        return [];
    });
    const { controller } = load(ledger);
    const res = makeRes();
    await controller.summary({ query: { preset: 'custom', from: '2026-12-08', to: '2026-12-14', compare: '1', serviceType: 'chat' } }, res);
    assert.equal(res.statusCode, 200);
    const { totals, change } = res.body.data;
    assert.equal(totals.sessions, 4);
    assert.equal(totals.gross, 400);
    assert.equal(totals.commission, 80);
    assert.equal(totals.effectiveRate, 20);
    assert.equal(totals.avgOrder, 100);
    assert.equal(totals.modes.shadow, 1);
    assert.equal(totals.activePartners, 2);
    assert.equal(change.gross, 300);
    const match = stage(ledger.calls[0], '$match').$match;
    assert.equal(match.serviceType, 'chat');
    assert.equal(match.status, 'settled');
});

test('empty period returns zeros without dividing by zero', async () => {
    const { controller } = load(makeLedger(() => []));
    const res = makeRes();
    await controller.summary({ query: { preset: 'today', compare: '1' } }, res);
    assert.equal(res.body.data.totals.effectiveRate, 0);
    assert.equal(res.body.data.totals.avgOrder, 0);
    assert.equal(res.body.data.change.gross, 0);
});

test('invalid inputs are rejected with 400', async () => {
    const { controller } = load(makeLedger(() => []));
    for (const query of [{ preset: 'nope' }, { preset: 'today', partnerId: 'abc' }, { preset: 'custom', from: 'x', to: 'y' }]) {
        const res = makeRes();
        await controller.summary({ query }, res);
        assert.equal(res.statusCode, 400);
    }
});

test('timeseries fills empty days and rolls days into weeks', async () => {
    const daily = [
        { _id: '2026-12-21', count: 1, grossPaise: 10000, adminPaise: 2000, partnerPaise: 8000 },
        { _id: '2026-12-23', count: 2, grossPaise: 20000, adminPaise: 4000, partnerPaise: 16000 }
    ];
    const { controller } = load(makeLedger(() => daily));
    const dayRes = makeRes();
    await controller.timeseries({ query: { preset: 'custom', from: '2026-12-21', to: '2026-12-24' } }, dayRes);
    assert.equal(dayRes.body.data.granularity, 'day');
    assert.deepEqual(dayRes.body.data.points.map((p) => p.gross), [100, 0, 200, 0]);

    const weekRes = makeRes();
    await controller.timeseries({ query: { preset: 'custom', from: '2026-10-05', to: '2026-12-27' } }, weekRes);
    assert.equal(weekRes.body.data.granularity, 'week');
    const week = weekRes.body.data.points.find((p) => p.key === '2026-12-21');
    assert.equal(week.gross, 300);
    assert.equal(week.sessions, 3);
});

test('by-service always lists every service', async () => {
    const { controller } = load(makeLedger(() => [{ _id: 'chat', count: 1, grossPaise: 5000, adminPaise: 1000, partnerPaise: 4000 }]));
    const res = makeRes();
    await controller.byService({ query: { preset: 'today' } }, res);
    assert.deepEqual(res.body.data.rows.map((r) => r.serviceType), ['chat', 'call', 'video', 'live_gift']);
    assert.equal(res.body.data.rows[1].gross, 0);
});

test('by-partner only sorts on whitelisted fields and names partners', async () => {
    const ledger = makeLedger(() => [{
        rows: [{ _id: '64b000000000000000000001', count: 2, grossPaise: 20000, adminPaise: 4000, partnerPaise: 16000 }],
        total: [{ n: 1 }]
    }]);
    const { controller } = load(ledger, [{ _id: '64b000000000000000000001', fullName: 'Acharya Rao', kind: 'guru' }]);
    const res = makeRes();
    await controller.byPartner({ query: { preset: 'today', sort: '$where', order: 'asc', limit: '9999' } }, res);
    const facet = stage(ledger.calls[0], '$facet').$facet;
    assert.deepEqual(Object.keys(facet.rows[0].$sort), ['grossPaise', '_id']);
    assert.equal(facet.rows[0].$sort.grossPaise, 1);
    assert.equal(res.body.data.limit, 100);
    assert.equal(res.body.data.rows[0].name, 'Acharya Rao');
    assert.equal(res.body.data.rows[0].kind, 'guru');
    assert.equal(res.body.data.rows[0].avgOrder, 100);
});

test('partner detail returns 404 for unknown partner', async () => {
    const { controller } = load(makeLedger(() => []), []);
    const res = makeRes();
    await controller.partnerDetail({ params: { id: '64b000000000000000000009' }, query: { preset: 'today' } }, res);
    assert.equal(res.statusCode, 404);
    const bad = makeRes();
    await controller.partnerDetail({ params: { id: 'zzz' }, query: {} }, bad);
    assert.equal(bad.statusCode, 400);
});

test('csv export escapes quotes and neutralises spreadsheet formulas', async () => {
    const ledger = makeLedger(() => [{
        rows: [{ _id: '64b000000000000000000001', count: 1, grossPaise: 10000, adminPaise: 2000, partnerPaise: 8000 }],
        total: [{ n: 1 }]
    }]);
    const { controller } = load(ledger, [{ _id: '64b000000000000000000001', fullName: '=HYPERLINK("x"),"A"', kind: 'astrologer' }]);
    const res = makeRes();
    await controller.exportCsv({ query: { preset: 'today' } }, res);
    assert.match(res.headers['Content-Type'], /text\/csv/);
    assert.match(res.headers['Content-Disposition'], /earnings-partners-/);
    assert.ok(res.body.includes(`"'=HYPERLINK(""x""),""A"""`));
    assert.ok(res.body.includes(',100,20,80,100'));
});

const named = (label) => Object.assign((req, res, next) => next && next(), { label });

test('every dashboard route requires the finance role', () => {
    const calls = [];
    const stubs = {
        'middleware/auth': {
            verifyToken: named('verify'),
            isAdmin: named('isAdmin'),
            requireAdminRole: (role) => { calls.push(role); return named(`role:${role}`); }
        },
        'controllers/admin/earningsDashboardController': {
            summary: named('s'), timeseries: named('t'), byService: named('b'), byPartner: named('p'), partnerDetail: named('d'), exportCsv: named('e')
        }
    };
    const [router] = loadFresh(['routes/AdminRoutes/earningsDashboardRoutes'], stubs);
    assert.equal(router.stack.length, 6);
    for (const layer of router.stack) {
        const names = layer.route.stack.map((s) => s.handle.label);
        assert.deepEqual(names.slice(0, 3), ['verify', 'isAdmin', 'role:finance']);
    }
});
