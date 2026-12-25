const mongoose = require('mongoose');
const Partner = require('../../models/Partner/Partner');
const BankAccount = require('../../models/Partner/BankAccount');
const EarningLedger = require('../../models/Commission/EarningLedger');
const PayoutRun = require('../../models/Payout/PayoutRun');
const PayoutItem = require('../../models/Payout/PayoutItem');
const PartnerTaxProfile = require('../../models/Payout/PartnerTaxProfile');
const crypto = require('../../utils/fieldCrypto');
const { getSettings } = require('./payoutSettingsService');
const { computeTds, financialYearOf } = require('./tdsService');
const { parseIstDate } = require('../earnings/dateRange');

const MAX_PARTNERS_PER_RUN = 5000;
const UTR_PATTERN = /^[A-Za-z0-9\-/]{6,30}$/;
const PERIOD_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

const fail = (code, message, status = 400) => ({ error: { code, message, status } });

const toPaiseFloor = (rupees) => Math.floor(Number(rupees || 0) * 100 + 1e-6);

const defaultTransaction = async (work) => {
    const session = await mongoose.startSession();
    try {
        let result;
        await session.withTransaction(async () => {
            result = await work(session);
        });
        return result;
    } finally {
        session.endSession();
    }
};

let runInTransaction = defaultTransaction;
const setTransactionRunner = (runner) => { runInTransaction = runner || defaultTransaction; };

const periodBounds = (period) => {
    const start = parseIstDate(`${period}-01`);
    const [year, month] = period.split('-').map(Number);
    const nextYear = month === 12 ? year + 1 : year;
    const nextMonth = month === 12 ? 1 : month + 1;
    const end = parseIstDate(`${nextYear}-${String(nextMonth).padStart(2, '0')}-01`);
    return { start, end };
};

const recalcRun = async (runId) => {
    const items = await PayoutItem.find({ runId }).lean();
    const totals = { count: 0, grossPaise: 0, tdsPaise: 0, netPaise: 0, paidPaise: 0, held: 0, belowMinimum: 0 };
    for (const item of items) {
        if (item.status === 'held') totals.held += 1;
        if (['pending', 'approved', 'paid'].includes(item.status)) {
            totals.count += 1;
            totals.grossPaise += item.grossPaise;
            totals.tdsPaise += item.tdsPaise;
            totals.netPaise += item.netPaise;
        }
        if (item.status === 'paid') totals.paidPaise += item.netPaise;
    }
    const run = await PayoutRun.findOne({ _id: runId }).lean();
    totals.belowMinimum = run?.totals?.belowMinimum || 0;
    await PayoutRun.findOneAndUpdate({ _id: runId }, { $set: { totals } });
    return totals;
};

const createDraftRun = async ({ adminId = null, period, now = new Date() }) => {
    if (!PERIOD_PATTERN.test(String(period || ''))) return fail('BAD_PERIOD', 'Period must look like 2026-11.');
    const { start, end } = periodBounds(period);
    if (end > now) return fail('PERIOD_NOT_OVER', 'That month is not over yet.');
    if (!crypto.isConfigured()) {
        return fail('ENCRYPTION_NOT_CONFIGURED', 'Set PAYOUT_ENCRYPTION_KEY on the server before creating payout runs.', 503);
    }

    const open = await PayoutRun.findOne({ isOpen: true }).lean();
    if (open) return fail('RUN_ALREADY_OPEN', `Finish or cancel run ${open.code} first.`, 409);

    const settings = await getSettings();
    const minPaise = Math.round(settings.minPayoutRupees * 100);
    const thresholdPaise = Math.round(settings.tdsAnnualThresholdRupees * 100);
    const fy = financialYearOf(now);

    const partners = await Partner.find({ walletBalance: { $gt: 0 } })
        .select('fullName kind walletBalance')
        .limit(MAX_PARTNERS_PER_RUN)
        .lean();
    const ids = partners.map((p) => p._id);

    const [banks, taxProfiles, paidItems, earned] = await Promise.all([
        ids.length ? BankAccount.find({ partnerId: { $in: ids } }).lean() : [],
        ids.length ? PartnerTaxProfile.find({ partnerId: { $in: ids } }).lean() : [],
        ids.length ? PayoutItem.find({ partnerId: { $in: ids }, fy, status: { $in: ['approved', 'paid'] } }).select('partnerId grossPaise').lean() : [],
        ids.length
            ? EarningLedger.aggregate([
                { $match: { partnerId: { $in: ids }, status: 'settled', settledAt: { $gte: start, $lt: end } } },
                { $group: { _id: '$partnerId', paise: { $sum: '$partnerPaise' } } }
            ])
            : []
    ]);

    const bankById = new Map(banks.map((b) => [String(b.partnerId), b]));
    const taxById = new Map(taxProfiles.map((t) => [String(t.partnerId), t]));
    const earnedById = new Map(earned.map((e) => [String(e._id), e.paise]));
    const paidById = new Map();
    for (const item of paidItems) {
        paidById.set(String(item.partnerId), (paidById.get(String(item.partnerId)) || 0) + item.grossPaise);
    }

    const prior = await PayoutRun.find({ period }).select('_id').lean();
    const code = `PO-${period.replace('-', '')}-${prior.length + 1}`;

    let run;
    try {
        run = await PayoutRun.create({
            code,
            period,
            status: 'draft',
            isOpen: true,
            createdBy: adminId,
            settingsSnapshot: settings
        });
    } catch (error) {
        if (error && error.code === 11000) return fail('RUN_ALREADY_OPEN', 'Another payout run is already open.', 409);
        throw error;
    }

    const items = [];
    let belowMinimum = 0;
    let sequence = 0;
    for (const partner of partners) {
        const amountPaise = toPaiseFloor(partner.walletBalance);
        if (amountPaise < minPaise || amountPaise <= 0) {
            belowMinimum += 1;
            continue;
        }
        sequence += 1;
        const key = String(partner._id);
        const bank = bankById.get(key);
        const tax = taxById.get(key);
        const hasPan = !!(tax && tax.panEncrypted);
        const tds = computeTds({
            amountPaise,
            percent: settings.tdsPercent,
            noPanPercent: settings.tdsNoPanPercent,
            hasPan,
            thresholdPaise,
            paidThisFyPaise: paidById.get(key) || 0
        });

        let status = 'pending';
        let holdReason = null;
        if (!bank || !bank.accountNumber || !bank.ifscCode) {
            status = 'held';
            holdReason = 'no_bank_account';
        } else if (settings.requirePan && !hasPan) {
            status = 'held';
            holdReason = 'pan_missing';
        }

        items.push({
            runId: run._id,
            partnerId: partner._id,
            reference: `${code}-${String(sequence).padStart(4, '0')}`,
            period,
            fy,
            partnerName: partner.fullName || '',
            partnerKind: partner.kind === 'guru' ? 'guru' : 'astrologer',
            status,
            holdReason,
            grossPaise: amountPaise,
            tdsPaise: tds.tdsPaise,
            netPaise: tds.netPaise,
            tdsPercent: tds.tdsPercent,
            taxablePaise: tds.taxablePaise,
            hasPan,
            panMasked: hasPan ? tax.panMasked : null,
            periodEarningsPaise: earnedById.get(key) || 0,
            bank: bank
                ? {
                    holderName: bank.accountHolderName,
                    bankName: bank.bankName,
                    accountEncrypted: crypto.encrypt(bank.accountNumber),
                    accountMasked: crypto.maskTail(bank.accountNumber),
                    ifscCode: bank.ifscCode
                }
                : undefined
        });
    }

    try {
        if (items.length) await PayoutItem.insertMany(items);
    } catch (error) {
        await PayoutItem.deleteMany({ runId: run._id });
        await PayoutRun.deleteOne({ _id: run._id });
        throw error;
    }

    await PayoutRun.findOneAndUpdate({ _id: run._id }, { $set: { 'totals.belowMinimum': belowMinimum } });
    await recalcRun(run._id);
    return { run: await PayoutRun.findOne({ _id: run._id }).lean() };
};

const setItemExcluded = async ({ runId, itemId, excluded }) => {
    const run = await PayoutRun.findOne({ _id: runId }).lean();
    if (!run) return fail('NOT_FOUND', 'Run not found.', 404);
    if (run.status !== 'draft') return fail('NOT_DRAFT', 'Only a draft run can be edited.', 409);
    const from = excluded ? 'pending' : 'excluded';
    const to = excluded ? 'excluded' : 'pending';
    const item = await PayoutItem.findOneAndUpdate({ _id: itemId, runId, status: from }, { $set: { status: to } }, { new: true });
    if (!item) return fail('NOT_CHANGEABLE', 'This line cannot be changed.', 409);
    await recalcRun(runId);
    return { item };
};

const debitItem = async (item) => {
    const rupees = item.grossPaise / 100;
    return runInTransaction(async (session) => {
        const claimed = await PayoutItem.findOneAndUpdate(
            { _id: item._id, status: 'pending' },
            { $set: { status: 'approved', debitedAt: new Date() } },
            { new: true, session }
        );
        if (!claimed) return 'skipped';
        const debited = await Partner.findOneAndUpdate(
            { _id: item.partnerId, walletBalance: { $gte: rupees } },
            { $inc: { walletBalance: -rupees } },
            { new: true, session }
        );
        if (!debited) {
            const error = new Error('insufficient_balance');
            error.code = 'INSUFFICIENT_BALANCE';
            throw error;
        }
        return 'debited';
    });
};

const approveRun = async ({ runId, adminId }) => {
    const run = await PayoutRun.findOne({ _id: runId }).lean();
    if (!run) return fail('NOT_FOUND', 'Run not found.', 404);
    if (!['draft', 'approving'].includes(run.status)) return fail('NOT_DRAFT', 'This run is not waiting for approval.', 409);

    const settings = await getSettings();
    if (run.status === 'draft' && settings.requireSecondApprover && run.createdBy && String(run.createdBy) === String(adminId)) {
        return fail('SELF_APPROVAL', 'A different admin must approve this run.', 403);
    }
    if (run.status === 'approving' && run.approvedBy && String(run.approvedBy) !== String(adminId)) {
        return fail('NOT_YOURS', 'Approval was started by another admin. They need to finish it.', 409);
    }

    if (run.status === 'draft') {
        const claimed = await PayoutRun.findOneAndUpdate(
            { _id: runId, status: 'draft' },
            { $set: { status: 'approving', approvedBy: adminId, approvedAt: new Date() } },
            { new: true }
        );
        if (!claimed) return fail('NOT_DRAFT', 'This run was just changed by someone else.', 409);
    }

    const pending = await PayoutItem.find({ runId, status: 'pending' }).lean();
    if (!pending.length && !(await PayoutItem.find({ runId, status: 'approved' }).lean()).length) {
        await PayoutRun.findOneAndUpdate({ _id: runId }, { $set: { status: 'draft', approvedBy: null, approvedAt: null } });
        return fail('NOTHING_TO_PAY', 'There is nothing to pay in this run.', 409);
    }

    let debited = 0;
    const failed = [];
    for (const item of pending) {
        try {
            const outcome = await debitItem(item);
            if (outcome === 'debited') debited += 1;
        } catch (error) {
            if (error.code !== 'INSUFFICIENT_BALANCE') throw error;
            await PayoutItem.findOneAndUpdate(
                { _id: item._id, status: { $in: ['pending', 'approved'] } },
                { $set: { status: 'failed', failureReason: 'insufficient_balance' } }
            );
            failed.push(item.reference);
        }
    }

    await recalcRun(runId);
    const updated = await PayoutRun.findOneAndUpdate(
        { _id: runId, status: 'approving' },
        { $set: { status: 'approved' } },
        { new: true }
    );
    const awaiting = await PayoutItem.find({ runId, status: 'approved' }).select('_id').lean();
    if (!awaiting.length) await closeRunIfFinished(runId);
    return { run: await PayoutRun.findOne({ _id: runId }).lean() || updated, debited, failed };
};

const creditBack = async ({ item, toStatus, reason }) => {
    const rupees = item.grossPaise / 100;
    return runInTransaction(async (session) => {
        const changed = await PayoutItem.findOneAndUpdate(
            { _id: item._id, status: 'approved' },
            { $set: { status: toStatus, failureReason: reason || null } },
            { new: true, session }
        );
        if (!changed) return false;
        await Partner.findOneAndUpdate({ _id: item.partnerId }, { $inc: { walletBalance: rupees } }, { session });
        return true;
    });
};

const closeRunIfFinished = async (runId) => {
    const remaining = await PayoutItem.find({ runId, status: { $in: ['approved', 'pending'] } }).select('_id').lean();
    await recalcRun(runId);
    if (remaining.length) return false;
    await PayoutRun.findOneAndUpdate(
        { _id: runId, status: 'approved' },
        { $set: { status: 'completed', isOpen: false, completedAt: new Date() } }
    );
    return true;
};

const applyResults = async ({ runId, rows, adminId }) => {
    const run = await PayoutRun.findOne({ _id: runId }).lean();
    if (!run) return fail('NOT_FOUND', 'Run not found.', 404);
    if (run.status !== 'approved') return fail('NOT_APPROVED', 'Payments can be recorded only for an approved run.', 409);
    if (!Array.isArray(rows) || !rows.length) return fail('NO_ROWS', 'No rows were sent.');
    if (rows.length > MAX_PARTNERS_PER_RUN) return fail('TOO_MANY_ROWS', 'Too many rows in one upload.');

    const results = [];
    const notify = [];
    for (const row of rows) {
        const reference = String(row.reference || '').trim();
        const status = String(row.status || 'paid').trim().toLowerCase();
        const utr = String(row.utr || '').trim();
        const item = reference ? await PayoutItem.findOne({ runId, reference }).lean() : null;

        if (!item) { results.push({ reference, ok: false, message: 'Reference not found in this run.' }); continue; }
        if (item.status !== 'approved') { results.push({ reference, ok: false, message: `Already ${item.status}.` }); continue; }

        if (status === 'paid') {
            if (!UTR_PATTERN.test(utr)) { results.push({ reference, ok: false, message: 'UTR must be 6 to 30 letters, numbers, - or /.' }); continue; }
            const duplicate = await PayoutItem.findOne({ utr, _id: { $ne: item._id } }).select('_id').lean();
            if (duplicate) { results.push({ reference, ok: false, message: 'This UTR is already used on another payout.' }); continue; }
            const done = await PayoutItem.findOneAndUpdate(
                { _id: item._id, status: 'approved' },
                { $set: { status: 'paid', utr, paidAt: new Date(), paidBy: adminId } },
                { new: true }
            );
            results.push({ reference, ok: !!done, message: done ? 'Paid.' : 'Could not update.' });
            if (done) notify.push({ item: done, outcome: 'paid' });
        } else if (status === 'failed') {
            const reason = String(row.reason || 'Bank rejected the transfer').slice(0, 200);
            const ok = await creditBack({ item, toStatus: 'failed', reason });
            results.push({ reference, ok, message: ok ? 'Marked failed. Amount returned to partner wallet.' : 'Could not update.' });
            if (ok) notify.push({ item, outcome: 'failed' });
        } else {
            results.push({ reference, ok: false, message: 'Status must be paid or failed.' });
        }
    }

    const completed = await closeRunIfFinished(runId);
    return { results, completed, notify };
};

const cancelRun = async ({ runId, reason }) => {
    const run = await PayoutRun.findOne({ _id: runId }).lean();
    if (!run) return fail('NOT_FOUND', 'Run not found.', 404);
    if (!['draft', 'approved'].includes(run.status)) return fail('NOT_CANCELLABLE', 'This run can no longer be cancelled.', 409);

    if (run.status === 'approved') {
        const paid = await PayoutItem.find({ runId, status: 'paid' }).select('_id').lean();
        if (paid.length) return fail('HAS_PAYMENTS', 'Some payments are already recorded. Record the rest instead of cancelling.', 409);
        const approved = await PayoutItem.find({ runId, status: 'approved' }).lean();
        for (const item of approved) await creditBack({ item, toStatus: 'reversed', reason: 'run_cancelled' });
    }

    const cancelled = await PayoutRun.findOneAndUpdate(
        { _id: runId, status: run.status },
        { $set: { status: 'cancelled', isOpen: false, cancelledAt: new Date(), cancelReason: String(reason || '').slice(0, 300) || null } },
        { new: true }
    );
    if (!cancelled) return fail('NOT_CANCELLABLE', 'This run was just changed by someone else.', 409);
    await recalcRun(runId);
    return { run: cancelled };
};

const csvCell = (value) => {
    let text = value === null || value === undefined ? '' : String(value);
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

const buildBankCsv = async ({ runId, includePaid = false }) => {
    const run = await PayoutRun.findOne({ _id: runId }).lean();
    if (!run) return fail('NOT_FOUND', 'Run not found.', 404);
    if (!['approved', 'completed'].includes(run.status)) return fail('NOT_APPROVED', 'Approve the run before downloading the bank file.', 409);

    const statuses = includePaid ? ['approved', 'paid'] : ['approved'];
    const items = await PayoutItem.find({ runId, status: { $in: statuses } }).lean();
    const header = ['Reference', 'Beneficiary name', 'Account number', 'IFSC', 'Bank', 'Amount (INR)', 'Narration'];
    const rows = items.map((item) => [
        item.reference,
        item.bank?.holderName || item.partnerName,
        crypto.decrypt(item.bank?.accountEncrypted),
        item.bank?.ifscCode,
        item.bank?.bankName,
        (item.netPaise / 100).toFixed(2),
        `Namah Astro payout ${item.period}`
    ]);
    const body = [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
    await PayoutRun.findOneAndUpdate({ _id: runId }, { $inc: { exportCount: 1 } });
    return { csv: `\uFEFF${body}\r\n`, count: rows.length, run };
};

module.exports = {
    createDraftRun,
    setItemExcluded,
    approveRun,
    applyResults,
    cancelRun,
    buildBankCsv,
    recalcRun,
    setTransactionRunner,
    periodBounds,
    UTR_PATTERN
};
