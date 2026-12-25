const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');

process.env.JWT_SECRET = 'phase4-test-secret-value-1234567890';
process.env.PAYOUT_ENCRYPTION_KEY = '11'.repeat(32);

const root = path.resolve(__dirname, '..');
const abs = (p) => path.join(root, p);

const loadFresh = (modulePaths, stubs) => {
    const original = Module._load;
    const resolvedStubs = Object.entries(stubs).map(([p, v]) => [require.resolve(abs(p)), v]);
    for (const p of modulePaths) delete require.cache[require.resolve(abs(p))];
    for (const key of Object.keys(require.cache)) {
        if (key.includes(`${path.sep}services${path.sep}payout${path.sep}`)) delete require.cache[key];
    }
    Module._load = function (request, parent, isMain) {
        if (request.startsWith('.') && parent) {
            try {
                const key = require.resolve(path.resolve(path.dirname(parent.filename), request));
                const hit = resolvedStubs.find(([p]) => p === key);
                if (hit) return hit[1];
            } catch (error) {
                // fall through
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

const getPath = (doc, key) => key.split('.').reduce((o, k) => (o == null ? undefined : o[k]), doc);
const setPath = (doc, key, value) => {
    const parts = key.split('.');
    let o = doc;
    while (parts.length > 1) {
        const k = parts.shift();
        if (o[k] == null || typeof o[k] !== 'object') o[k] = {};
        o = o[k];
    }
    o[parts[0]] = value;
};

const matches = (doc, filter) => Object.entries(filter || {}).every(([key, cond]) => {
    const value = getPath(doc, key);
    if (cond && typeof cond === 'object' && !(cond instanceof Date) && Object.keys(cond).some((k) => k.startsWith('$'))) {
        return Object.entries(cond).every(([op, arg]) => {
            if (op === '$in') return arg.map(String).includes(String(value));
            if (op === '$nin') return !arg.map(String).includes(String(value));
            if (op === '$ne') return String(value) !== String(arg);
            if (op === '$gt') return value > arg;
            if (op === '$gte') return value >= arg;
            if (op === '$lt') return value < arg;
            if (op === '$lte') return value <= arg;
            throw new Error(`unsupported operator ${op}`);
        });
    }
    return String(value) === String(cond);
});

const applyUpdate = (doc, update) => {
    for (const [k, v] of Object.entries(update.$set || {})) setPath(doc, k, v);
    for (const [k, v] of Object.entries(update.$inc || {})) setPath(doc, k, Math.round(((getPath(doc, k) || 0) + v) * 1e6) / 1e6);
};

const makeModel = (name, { unique = [], defaults = {} } = {}) => {
    const rows = [];
    let counter = 0;
    const chain = (list, single) => {
        let result = list;
        const c = {
            select: () => c,
            sort: (spec) => {
                const [[k, dir]] = Object.entries(spec || { _id: 1 });
                result = [...result].sort((a, b) => (a[k] > b[k] ? 1 : -1) * (dir < 0 ? -1 : 1));
                return c;
            },
            limit: (n) => { result = result.slice(0, n); return c; },
            lean: async () => (single ? result[0] || null : result.map((r) => ({ ...r }))),
            then: (resolve, reject) => c.lean().then(resolve, reject)
        };
        return c;
    };
    const insert = (data) => {
        const doc = { ...defaults, ...JSON.parse(JSON.stringify(data)), _id: data._id || `${name}${++counter}`, createdAt: new Date() };
        for (const field of unique) {
            if (doc[field] !== undefined && doc[field] !== null && doc[field] !== false && rows.some((r) => String(r[field]) === String(doc[field]))) {
                const error = new Error('duplicate key');
                error.code = 11000;
                throw error;
            }
        }
        rows.push(doc);
        return doc;
    };
    return {
        rows,
        find: (filter) => chain(rows.filter((r) => matches(r, filter)), false),
        findOne: (filter) => chain(rows.filter((r) => matches(r, filter)).slice(0, 1), true),
        findById: (id) => chain(rows.filter((r) => String(r._id) === String(id)), true),
        exists: async (filter) => rows.some((r) => matches(r, filter)),
        findOneAndUpdate: async (filter, update, opts = {}) => {
            let doc = rows.find((r) => matches(r, filter));
            if (!doc && opts.upsert) {
                doc = insert(Object.fromEntries(Object.entries(filter).filter(([, v]) => typeof v !== 'object')));
            }
            if (!doc) return null;
            applyUpdate(doc, update);
            return { ...doc };
        },
        create: async (data) => ({ ...insert(data) }),
        insertMany: async (list) => list.map((d) => ({ ...insert(d) })),
        deleteMany: async (filter) => { for (let i = rows.length - 1; i >= 0; i -= 1) if (matches(rows[i], filter)) rows.splice(i, 1); },
        deleteOne: async (filter) => { const i = rows.findIndex((r) => matches(r, filter)); if (i >= 0) rows.splice(i, 1); },
        aggregate: async () => []
    };
};

const snapshotRunner = (models) => async (work) => {
    const before = models.map((m) => JSON.parse(JSON.stringify(m.rows)));
    try {
        return await work(null);
    } catch (error) {
        models.forEach((m, i) => { m.rows.length = 0; before[i].forEach((r) => m.rows.push(r)); });
        throw error;
    }
};

const NOW = new Date('2026-12-10T08:00:00Z');

const setup = ({ settings = {} } = {}) => {
    const models = {
        Partner: makeModel('p'),
        BankAccount: makeModel('b'),
        EarningLedger: makeModel('l'),
        PayoutRun: makeModel('r', { unique: ['code'], defaults: { isOpen: true } }),
        PayoutItem: makeModel('i', { unique: ['reference'] }),
        PartnerTaxProfile: makeModel('t'),
        PayoutSettings: makeModel('s')
    };
    const runOpenGuard = models.PayoutRun.create;
    models.PayoutRun.create = async (data) => {
        if (data.isOpen !== false && models.PayoutRun.rows.some((r) => r.isOpen)) {
            const error = new Error('duplicate key');
            error.code = 11000;
            throw error;
        }
        return runOpenGuard(data);
    };
    if (Object.keys(settings).length) models.PayoutSettings.rows.push({ key: 'main', ...settings });
    const stubs = {
        'models/Partner/Partner': models.Partner,
        'models/Partner/BankAccount': models.BankAccount,
        'models/Commission/EarningLedger': models.EarningLedger,
        'models/Payout/PayoutRun': models.PayoutRun,
        'models/Payout/PayoutItem': models.PayoutItem,
        'models/Payout/PartnerTaxProfile': models.PartnerTaxProfile,
        'models/Payout/PayoutSettings': models.PayoutSettings
    };
    const [service] = loadFresh(['services/payout/payoutService'], stubs);
    service.setTransactionRunner(snapshotRunner([models.Partner, models.PayoutItem, models.PayoutRun]));
    return { models, service, stubs };
};

const fx = require('../utils/fieldCrypto');

const addPartner = (models, id, wallet, { bank = true, pan = false, kind = 'astrologer' } = {}) => {
    models.Partner.rows.push({ _id: id, fullName: `Partner ${id}`, kind, walletBalance: wallet });
    if (bank) {
        models.BankAccount.rows.push({ _id: `b${id}`, partnerId: id, accountHolderName: `Holder ${id}`, bankName: 'Test Bank', accountNumber: `0012345678${id.slice(-1)}`, ifscCode: 'TEST0001234' });
    }
    if (pan) {
        models.PartnerTaxProfile.rows.push({ _id: `t${id}`, partnerId: id, panEncrypted: fx.encrypt('ABCDE1234F'), panMasked: 'XXXXX1234F' });
    }
};

const wallet = (models, id) => models.Partner.rows.find((p) => p._id === id).walletBalance;
const item = (models, id) => models.PayoutItem.rows.find((i) => i.partnerId === id);

const scenario = async () => {
    const ctx = setup();
    addPartner(ctx.models, 'p1', 1000.5, { pan: true });
    addPartner(ctx.models, 'p2', 300);
    addPartner(ctx.models, 'p3', 800, { bank: false });
    addPartner(ctx.models, 'p4', 900);
    const created = await ctx.service.createDraftRun({ adminId: 'maker', period: '2026-11', now: NOW });
    return { ...ctx, created };
};

const { computeTds, financialYearOf } = require('../services/payout/tdsService');

test('TDS: with PAN, without PAN and threshold crossing', () => {
    assert.deepEqual(computeTds({ amountPaise: 100000, percent: 10, noPanPercent: 20, hasPan: true }), { tdsPaise: 10000, netPaise: 90000, tdsPercent: 10, taxablePaise: 100000 });
    assert.equal(computeTds({ amountPaise: 100000, percent: 10, noPanPercent: 20, hasPan: false }).tdsPaise, 20000);
    const below = computeTds({ amountPaise: 100000, percent: 10, noPanPercent: 20, hasPan: true, thresholdPaise: 3000000, paidThisFyPaise: 0 });
    assert.equal(below.tdsPaise, 0);
    const crossing = computeTds({ amountPaise: 1000000, percent: 10, noPanPercent: 20, hasPan: true, thresholdPaise: 3000000, paidThisFyPaise: 2500000 });
    assert.equal(crossing.taxablePaise, 3500000);
    assert.equal(crossing.tdsPaise, 350000);
    const after = computeTds({ amountPaise: 1000000, percent: 10, noPanPercent: 20, hasPan: true, thresholdPaise: 3000000, paidThisFyPaise: 3500000 });
    assert.equal(after.tdsPaise, 100000);
    assert.equal(financialYearOf(new Date('2027-02-01T00:00:00Z')), '2026-27');
    assert.equal(financialYearOf(new Date('2026-04-01T00:00:00Z')), '2026-27');
});

test('field encryption round trips and masks', () => {
    const sealed = fx.encrypt('00123456789');
    assert.ok(!sealed.includes('00123456789'));
    assert.equal(fx.decrypt(sealed), '00123456789');
    assert.equal(fx.maskTail('00123456789'), '*******6789');
    assert.equal(fx.maskPan('ABCDE1234F'), 'XXXXX1234F');
    const tampered = sealed.slice(0, -4) + 'AAAA';
    assert.throws(() => fx.decrypt(tampered));
});

test('draft run builds items, tax, holds and below-minimum count', async () => {
    const { models, created } = await scenario();
    assert.equal(created.error, undefined);
    assert.equal(created.run.code, 'PO-202611-1');
    const a = item(models, 'p1');
    assert.equal(a.grossPaise, 100050);
    assert.equal(a.tdsPaise, 10005);
    assert.equal(a.netPaise, 90045);
    assert.equal(a.status, 'pending');
    assert.equal(a.panMasked, 'XXXXX1234F');
    assert.ok(!JSON.stringify(a).includes('00123456781'));
    assert.equal(fx.decrypt(a.bank.accountEncrypted), '00123456781');
    assert.equal(item(models, 'p2'), undefined);
    assert.equal(item(models, 'p3').status, 'held');
    assert.equal(item(models, 'p3').holdReason, 'no_bank_account');
    const d = item(models, 'p4');
    assert.equal(d.tdsPercent, 20);
    assert.equal(d.tdsPaise, 18000);
    const totals = models.PayoutRun.rows[0].totals;
    assert.equal(totals.count, 2);
    assert.equal(totals.grossPaise, 100050 + 90000);
    assert.equal(totals.held, 1);
    assert.equal(totals.belowMinimum, 1);
    assert.equal(wallet(models, 'p1'), 1000.5);
});

test('draft creation guards: unfinished month, open run, bad period, missing key', async () => {
    const { service, models } = setup();
    addPartner(models, 'p1', 1000);
    assert.equal((await service.createDraftRun({ adminId: 'a', period: '2026-12', now: NOW })).error.code, 'PERIOD_NOT_OVER');
    assert.equal((await service.createDraftRun({ adminId: 'a', period: '2026-13', now: NOW })).error.code, 'BAD_PERIOD');
    assert.equal((await service.createDraftRun({ adminId: 'a', period: '2026-11', now: NOW })).error, undefined);
    assert.equal((await service.createDraftRun({ adminId: 'a', period: '2026-10', now: NOW })).error.code, 'RUN_ALREADY_OPEN');
    const saved = process.env.PAYOUT_ENCRYPTION_KEY;
    delete process.env.PAYOUT_ENCRYPTION_KEY;
    try {
        const fresh = setup();
        addPartner(fresh.models, 'p1', 1000);
        const missing = await fresh.service.createDraftRun({ adminId: 'a', period: '2026-11', now: NOW });
        assert.equal(missing.error.code, 'ENCRYPTION_NOT_CONFIGURED');
        assert.equal(fresh.models.PayoutRun.rows.length, 0);
    } finally {
        process.env.PAYOUT_ENCRYPTION_KEY = saved;
    }
});

test('maker cannot approve; checker approval debits wallets once', async () => {
    const { service, models, created } = await scenario();
    const runId = created.run._id;
    assert.equal((await service.approveRun({ runId, adminId: 'maker' })).error.code, 'SELF_APPROVAL');
    assert.equal(wallet(models, 'p1'), 1000.5);

    const done = await service.approveRun({ runId, adminId: 'checker' });
    assert.equal(done.error, undefined);
    assert.equal(done.debited, 2);
    assert.equal(done.run.status, 'approved');
    assert.equal(wallet(models, 'p1'), 0);
    assert.equal(wallet(models, 'p4'), 0);
    assert.equal(wallet(models, 'p3'), 800);
    assert.equal(wallet(models, 'p2'), 300);

    const again = await service.approveRun({ runId, adminId: 'checker' });
    assert.equal(again.error.code, 'NOT_DRAFT');
    assert.equal(wallet(models, 'p1'), 0);
});

test('self approval is allowed only when the setting is switched off', async () => {
    const ctx = setup({ settings: { requireSecondApprover: false } });
    addPartner(ctx.models, 'p1', 1000);
    const created = await ctx.service.createDraftRun({ adminId: 'solo', period: '2026-11', now: NOW });
    const approved = await ctx.service.approveRun({ runId: created.run._id, adminId: 'solo' });
    assert.equal(approved.error, undefined);
});

test('a wallet that dropped below the amount fails that line and never goes negative', async () => {
    const { service, models, created } = await scenario();
    models.Partner.rows.find((p) => p._id === 'p1').walletBalance = 200;
    const done = await service.approveRun({ runId: created.run._id, adminId: 'checker' });
    assert.equal(done.debited, 1);
    assert.equal(done.failed.length, 1);
    assert.equal(wallet(models, 'p1'), 200);
    assert.equal(item(models, 'p1').status, 'failed');
    assert.equal(item(models, 'p1').failureReason, 'insufficient_balance');
    assert.equal(item(models, 'p4').status, 'approved');
});

test('excluded lines are not paid and totals update', async () => {
    const { service, models, created } = await scenario();
    const runId = created.run._id;
    const target = item(models, 'p4');
    assert.equal((await service.setItemExcluded({ runId, itemId: target._id, excluded: true })).error, undefined);
    assert.equal(models.PayoutRun.rows[0].totals.count, 1);
    await service.approveRun({ runId, adminId: 'checker' });
    assert.equal(wallet(models, 'p4'), 900);
    assert.equal((await service.setItemExcluded({ runId, itemId: target._id, excluded: false })).error.code, 'NOT_DRAFT');
});

const approved = async () => {
    const ctx = await scenario();
    await ctx.service.approveRun({ runId: ctx.created.run._id, adminId: 'checker' });
    return ctx;
};

test('recording UTRs: validation, duplicates, failures refund, run completes', async () => {
    const { service, models, created } = await approved();
    const runId = created.run._id;
    const refA = item(models, 'p1').reference;
    const refD = item(models, 'p4').reference;

    const bad = await service.applyResults({ runId, adminId: 'checker', rows: [{ reference: refA, status: 'paid', utr: 'x' }, { reference: 'NOPE', status: 'paid', utr: 'UTR123456' }] });
    assert.deepEqual(bad.results.map((r) => r.ok), [false, false]);
    assert.equal(item(models, 'p1').status, 'approved');

    const first = await service.applyResults({ runId, adminId: 'checker', rows: [{ reference: refA, status: 'paid', utr: 'UTR123456' }] });
    assert.equal(first.results[0].ok, true);
    assert.equal(first.completed, false);
    assert.equal(models.PayoutRun.rows[0].totals.paidPaise, 90045);

    const dup = await service.applyResults({ runId, adminId: 'checker', rows: [{ reference: refD, status: 'paid', utr: 'UTR123456' }] });
    assert.equal(dup.results[0].ok, false);
    assert.match(dup.results[0].message, /already used/);

    const repeat = await service.applyResults({ runId, adminId: 'checker', rows: [{ reference: refA, status: 'paid', utr: 'UTR999999' }] });
    assert.match(repeat.results[0].message, /Already paid/);
    assert.equal(item(models, 'p1').utr, 'UTR123456');

    const failedRow = await service.applyResults({ runId, adminId: 'checker', rows: [{ reference: refD, status: 'failed', reason: 'Account closed' }] });
    assert.equal(failedRow.results[0].ok, true);
    assert.equal(failedRow.completed, true);
    assert.equal(wallet(models, 'p4'), 900);
    assert.equal(wallet(models, 'p1'), 0);
    assert.equal(models.PayoutRun.rows[0].status, 'completed');
    assert.equal(models.PayoutRun.rows[0].isOpen, false);
    assert.equal(failedRow.notify[0].outcome, 'failed');
});

test('cancel: draft moves nothing, approved reverses, paid blocks', async () => {
    const draft = await scenario();
    assert.equal((await draft.service.cancelRun({ runId: draft.created.run._id, reason: 'test' })).run.status, 'cancelled');
    assert.equal(wallet(draft.models, 'p1'), 1000.5);
    assert.equal(draft.models.PayoutRun.rows[0].isOpen, false);

    const live = await approved();
    const out = await live.service.cancelRun({ runId: live.created.run._id, reason: 'wrong month' });
    assert.equal(out.error, undefined);
    assert.equal(wallet(live.models, 'p1'), 1000.5);
    assert.equal(wallet(live.models, 'p4'), 900);
    assert.equal(item(live.models, 'p1').status, 'reversed');

    const partial = await approved();
    await partial.service.applyResults({ runId: partial.created.run._id, adminId: 'c', rows: [{ reference: item(partial.models, 'p1').reference, status: 'paid', utr: 'UTR123456' }] });
    assert.equal((await partial.service.cancelRun({ runId: partial.created.run._id })).error.code, 'HAS_PAYMENTS');
    assert.equal(wallet(partial.models, 'p4'), 0);
});

test('bank file: only approved rows, decrypted account, net amount, not before approval', async () => {
    const draft = await scenario();
    assert.equal((await draft.service.buildBankCsv({ runId: draft.created.run._id })).error.code, 'NOT_APPROVED');

    const { service, models, created } = await approved();
    models.PayoutItem.rows.find((i) => i.partnerId === 'p4').partnerName = '=cmd|x';
    models.PayoutItem.rows.find((i) => i.partnerId === 'p4').bank.holderName = '=SUM(1)';
    await service.applyResults({ runId: created.run._id, adminId: 'c', rows: [{ reference: item(models, 'p1').reference, status: 'paid', utr: 'UTR123456' }] });
    const file = await service.buildBankCsv({ runId: created.run._id });
    assert.equal(file.count, 1);
    assert.ok(file.csv.includes('00123456784'));
    assert.ok(file.csv.includes('720.00'));
    assert.ok(file.csv.includes("'=SUM(1)"));
    assert.ok(!file.csv.includes('900.45'));
    const all = await service.buildBankCsv({ runId: created.run._id, includePaid: true });
    assert.equal(all.count, 2);
});

test('settings validation and payout dates', () => {
    const [svc] = loadFresh(['services/payout/payoutSettingsService'], { 'models/Payout/PayoutSettings': makeModel('s') });
    assert.ok(svc.validate({ payoutDay: 31 }).error);
    assert.ok(svc.validate({ minPayoutRupees: -1 }).error);
    assert.ok(svc.validate({ requirePan: 'yes' }).error);
    assert.equal(svc.validate({ payoutDay: 7.4, tdsPercent: 10 }).clean.payoutDay, 7);
    const settings = { ...svc.DEFAULTS, payoutDay: 5 };
    assert.equal(svc.nextPayoutDate(settings, new Date('2026-12-03T10:00:00Z')), '2026-12-05');
    assert.equal(svc.nextPayoutDate(settings, new Date('2026-12-20T10:00:00Z')), '2027-01-05');
    assert.equal(svc.previousPeriod(new Date('2026-12-20T10:00:00Z')), '2026-11');
    assert.equal(svc.isRunDue(settings, new Date('2026-12-03T10:00:00Z')), false);
    assert.equal(svc.isRunDue(settings, new Date('2026-12-05T10:00:00Z')), true);
});

const named = (label) => Object.assign((req, res, next) => next && next(), { label });

test('payout routes: finance for everything, super admin for settings changes', () => {
    const roles = [];
    const handlers = ['getSettings', 'updateSettings', 'overview', 'listRuns', 'createRun', 'getRun', 'toggleItem', 'approveRun', 'cancelRun', 'recordResults', 'exportBankCsv', 'getTaxProfile', 'saveTaxProfile']
        .reduce((o, k) => ({ ...o, [k]: named(k) }), {});
    const [router] = loadFresh(['routes/AdminRoutes/payoutRoutes'], {
        'middleware/auth': {
            verifyToken: named('verify'),
            isAdmin: named('isAdmin'),
            requireAdminRole: (role) => { roles.push(role); return named(`role:${role}`); }
        },
        'controllers/admin/payoutController': handlers
    });
    assert.equal(router.stack.length, 13);
    for (const layer of router.stack) {
        const labels = layer.route.stack.map((s) => s.handle.label);
        const needed = layer.route.path === '/settings' && layer.route.methods.put ? 'role:super_admin' : 'role:finance';
        assert.deepEqual(labels.slice(0, 3), ['verify', 'isAdmin', needed], layer.route.path);
    }
});

test('partner payout list shows only own processed items', async () => {
    const { models, stubs } = setup();
    models.PayoutItem.rows.push(
        { _id: 'x1', partnerId: 'p1', status: 'paid', reference: 'R1', period: '2026-11', grossPaise: 100000, tdsPaise: 10000, netPaise: 90000, utr: 'UTR1', createdAt: new Date() },
        { _id: 'x2', partnerId: 'p1', status: 'pending', reference: 'R2', period: '2026-11', grossPaise: 5000, tdsPaise: 0, netPaise: 5000, createdAt: new Date() },
        { _id: 'x3', partnerId: 'p2', status: 'paid', reference: 'R3', period: '2026-11', grossPaise: 7000, tdsPaise: 0, netPaise: 7000, utr: 'UTR2', createdAt: new Date() },
        { _id: 'x4', partnerId: 'p1', status: 'failed', reference: 'R4', period: '2026-10', grossPaise: 60000, tdsPaise: 6000, netPaise: 54000, utr: null, createdAt: new Date() }
    );
    models.Partner.rows.push({ _id: 'p1', walletBalance: 12.5 });
    const [controller] = loadFresh(['controllers/Patner/partnerPayoutController'], stubs);
    const res = { statusCode: 200, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } };
    await controller.getMyPayouts({ user: { id: 'p1' } }, res);
    const { payouts } = res.body.data;
    assert.deepEqual(payouts.map((p) => p.reference).sort(), ['R1', 'R4']);
    assert.equal(payouts.find((p) => p.reference === 'R4').status, 'returned');
    assert.equal(payouts.find((p) => p.reference === 'R4').net, 0);
    assert.equal(payouts.find((p) => p.reference === 'R1').utr, 'UTR1');
    assert.equal(res.body.data.walletBalance, 12.5);
});
