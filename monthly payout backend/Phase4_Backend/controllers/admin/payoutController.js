const mongoose = require('mongoose');
const PayoutRun = require('../../models/Payout/PayoutRun');
const PayoutItem = require('../../models/Payout/PayoutItem');
const PartnerTaxProfile = require('../../models/Payout/PartnerTaxProfile');
const Partner = require('../../models/Partner/Partner');
const crypto = require('../../utils/fieldCrypto');
const sendPushNotification = require('../../utils/notificationService');
const { logAdminAction } = require('../../services/auditService');
const settingsService = require('../../services/payout/payoutSettingsService');
const payouts = require('../../services/payout/payoutService');

const PAN_PATTERN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const rupees = (paise) => Math.round(Number(paise || 0)) / 100;

const send = (res, outcome, successStatus = 200) => {
    if (outcome.error) {
        return res.status(outcome.error.status).json({ success: false, code: outcome.error.code, message: outcome.error.message });
    }
    return res.status(successStatus).json({ success: true, data: outcome });
};

const describeRun = (run) => ({
    id: run._id,
    code: run.code,
    period: run.period,
    status: run.status,
    createdAt: run.createdAt,
    approvedAt: run.approvedAt,
    completedAt: run.completedAt,
    cancelledAt: run.cancelledAt,
    cancelReason: run.cancelReason,
    createdBy: run.createdBy || null,
    approvedBy: run.approvedBy || null,
    exportCount: run.exportCount || 0,
    totals: {
        count: run.totals?.count || 0,
        gross: rupees(run.totals?.grossPaise),
        tds: rupees(run.totals?.tdsPaise),
        net: rupees(run.totals?.netPaise),
        paid: rupees(run.totals?.paidPaise),
        held: run.totals?.held || 0,
        belowMinimum: run.totals?.belowMinimum || 0
    }
});

const describeItem = (item) => ({
    id: item._id,
    reference: item.reference,
    partnerId: item.partnerId,
    name: item.partnerName,
    kind: item.partnerKind,
    status: item.status,
    holdReason: item.holdReason,
    failureReason: item.failureReason,
    gross: rupees(item.grossPaise),
    tds: rupees(item.tdsPaise),
    tdsPercent: item.tdsPercent,
    net: rupees(item.netPaise),
    hasPan: !!item.hasPan,
    panMasked: item.panMasked,
    periodEarnings: rupees(item.periodEarningsPaise),
    bank: item.bank?.accountMasked
        ? { holderName: item.bank.holderName, bankName: item.bank.bankName, accountMasked: item.bank.accountMasked, ifscCode: item.bank.ifscCode }
        : null,
    utr: item.utr,
    paidAt: item.paidAt
});

const handle = (fn) => async (req, res) => {
    try {
        return await fn(req, res);
    } catch (error) {
        console.error('Payout error:', error.message);
        return res.status(500).json({ success: false, message: error.message });
    }
};

const validId = (id) => mongoose.isValidObjectId(id);

const getSettings = handle(async (req, res) => {
    const settings = await settingsService.getSettings();
    return res.status(200).json({ success: true, data: { settings, encryptionConfigured: crypto.isConfigured() } });
});

const updateSettings = handle(async (req, res) => {
    const result = await settingsService.updateSettings(req.body, req.user.id);
    if (result.error) return res.status(400).json({ success: false, message: result.error });
    await logAdminAction(req, { action: 'payout_settings_change', targetModel: 'PayoutSettings', meta: { before: result.before, after: result.after } });
    return res.status(200).json({ success: true, data: { settings: result.after } });
});

const overview = handle(async (req, res) => {
    const settings = await settingsService.getSettings();
    const period = settingsService.previousPeriod();
    const [open, lastRuns, existing] = await Promise.all([
        PayoutRun.findOne({ isOpen: true }).lean(),
        PayoutRun.find({}).sort({ createdAt: -1 }).limit(1).lean(),
        PayoutRun.findOne({ period, status: { $ne: 'cancelled' } }).select('code').lean()
    ]);
    const owed = await Partner.aggregate([
        { $match: { walletBalance: { $gte: settings.minPayoutRupees || 0.01, $gt: 0 } } },
        { $group: { _id: null, total: { $sum: '$walletBalance' }, partners: { $sum: 1 } } }
    ]);
    return res.status(200).json({
        success: true,
        data: {
            settings,
            encryptionConfigured: crypto.isConfigured(),
            nextPayoutDate: settingsService.nextPayoutDate(settings),
            duePeriod: !existing && settingsService.isRunDue(settings) ? period : null,
            suggestedPeriod: period,
            openRun: open ? describeRun(open) : null,
            lastRun: lastRuns[0] ? describeRun(lastRuns[0]) : null,
            owedToPartners: Math.round((owed[0]?.total || 0) * 100) / 100,
            partnersOwed: owed[0]?.partners || 0
        }
    });
});

const listRuns = handle(async (req, res) => {
    const runs = await PayoutRun.find({}).sort({ createdAt: -1 }).limit(60).lean();
    return res.status(200).json({ success: true, data: runs.map(describeRun) });
});

const createRun = handle(async (req, res) => {
    const outcome = await payouts.createDraftRun({ adminId: req.user.id, period: req.body?.period });
    if (outcome.error) return send(res, outcome);
    await logAdminAction(req, { action: 'payout_run_create', targetModel: 'PayoutRun', targetId: outcome.run._id, meta: { code: outcome.run.code, period: outcome.run.period } });
    return res.status(201).json({ success: true, data: describeRun(outcome.run) });
});

const getRun = handle(async (req, res) => {
    if (!validId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid run id.' });
    const run = await PayoutRun.findOne({ _id: req.params.id }).lean();
    if (!run) return res.status(404).json({ success: false, message: 'Run not found.' });
    const filter = { runId: run._id };
    if (req.query.status) filter.status = String(req.query.status);
    const items = await PayoutItem.find(filter).sort({ reference: 1 }).limit(5000).lean();
    return res.status(200).json({ success: true, data: { run: describeRun(run), items: items.map(describeItem) } });
});

const toggleItem = handle(async (req, res) => {
    const { id, itemId } = req.params;
    if (!validId(id) || !validId(itemId) || typeof req.body?.excluded !== 'boolean') {
        return res.status(400).json({ success: false, message: 'Invalid request.' });
    }
    const outcome = await payouts.setItemExcluded({ runId: id, itemId, excluded: req.body.excluded });
    if (outcome.error) return send(res, outcome);
    await logAdminAction(req, { action: 'payout_item_update', targetModel: 'PayoutItem', targetId: itemId, meta: { excluded: req.body.excluded } });
    return res.status(200).json({ success: true, data: describeItem(outcome.item) });
});

const approveRun = handle(async (req, res) => {
    if (!validId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid run id.' });
    if (req.body?.confirm !== true) {
        return res.status(400).json({ success: false, message: 'Approving moves money out of partner wallets. Send confirm: true.' });
    }
    const outcome = await payouts.approveRun({ runId: req.params.id, adminId: req.user.id });
    if (outcome.error) return send(res, outcome);
    await logAdminAction(req, { action: 'payout_run_approve', targetModel: 'PayoutRun', targetId: req.params.id, meta: { debited: outcome.debited, failed: outcome.failed } });
    return res.status(200).json({ success: true, data: { run: describeRun(outcome.run), debited: outcome.debited, failed: outcome.failed } });
});

const cancelRun = handle(async (req, res) => {
    if (!validId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid run id.' });
    const outcome = await payouts.cancelRun({ runId: req.params.id, reason: req.body?.reason });
    if (outcome.error) return send(res, outcome);
    await logAdminAction(req, { action: 'payout_run_cancel', targetModel: 'PayoutRun', targetId: req.params.id, meta: { reason: req.body?.reason || null } });
    return res.status(200).json({ success: true, data: describeRun(outcome.run) });
});

const notifyPartners = async (entries, period) => {
    for (const { item, outcome } of entries) {
        try {
            const partner = await Partner.findById(item.partnerId).select('fcmToken').lean();
            if (!partner?.fcmToken) continue;
            const amount = rupees(item.netPaise).toFixed(2);
            const title = outcome === 'paid' ? 'Payout sent' : 'Payout returned to wallet';
            const body = outcome === 'paid'
                ? `Your payout of Rs ${amount} for ${period} has been sent to your bank account.`
                : `Your payout of Rs ${rupees(item.grossPaise).toFixed(2)} could not be completed and was returned to your wallet.`;
            await sendPushNotification(partner.fcmToken, { type: 'payout', outcome, reference: item.reference }, { title, body });
        } catch (error) {
            console.error('Payout notification failed:', error.message);
        }
    }
};

const recordResults = handle(async (req, res) => {
    if (!validId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid run id.' });
    const outcome = await payouts.applyResults({ runId: req.params.id, rows: req.body?.rows, adminId: req.user.id });
    if (outcome.error) return send(res, outcome);
    const okCount = outcome.results.filter((r) => r.ok).length;
    await logAdminAction(req, { action: 'payout_item_update', targetModel: 'PayoutRun', targetId: req.params.id, meta: { recorded: okCount, rejected: outcome.results.length - okCount } });
    const run = await PayoutRun.findOne({ _id: req.params.id }).lean();
    notifyPartners(outcome.notify, run?.period).catch(() => { });
    return res.status(200).json({ success: true, data: { results: outcome.results, completed: outcome.completed, run: describeRun(run) } });
});

const exportBankCsv = handle(async (req, res) => {
    if (!validId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid run id.' });
    let outcome;
    try {
        outcome = await payouts.buildBankCsv({ runId: req.params.id, includePaid: req.query.all === '1' });
    } catch (error) {
        if (error.code === 'ENCRYPTION_NOT_CONFIGURED') {
            return res.status(503).json({ success: false, message: error.message });
        }
        throw error;
    }
    if (outcome.error) return send(res, outcome);
    await logAdminAction(req, { action: 'payout_export', targetModel: 'PayoutRun', targetId: req.params.id, meta: { rows: outcome.count } });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${outcome.run.code}-bank-file.csv"`);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).send(outcome.csv);
});

const getTaxProfile = handle(async (req, res) => {
    if (!validId(req.params.partnerId)) return res.status(400).json({ success: false, message: 'Invalid partner id.' });
    const profile = await PartnerTaxProfile.findOne({ partnerId: req.params.partnerId }).lean();
    return res.status(200).json({ success: true, data: { panMasked: profile?.panMasked || null, nameOnPan: profile?.nameOnPan || null, hasPan: !!profile?.panEncrypted } });
});

const saveTaxProfile = handle(async (req, res) => {
    const { partnerId } = req.params;
    if (!validId(partnerId)) return res.status(400).json({ success: false, message: 'Invalid partner id.' });
    const pan = String(req.body?.pan || '').trim().toUpperCase();
    if (!PAN_PATTERN.test(pan)) return res.status(400).json({ success: false, message: 'PAN must look like ABCDE1234F.' });
    if (!crypto.isConfigured()) return res.status(503).json({ success: false, message: 'PAYOUT_ENCRYPTION_KEY is not configured on the server.' });
    const exists = await Partner.exists({ _id: partnerId });
    if (!exists) return res.status(404).json({ success: false, message: 'Partner not found.' });

    const masked = crypto.maskPan(pan);
    await PartnerTaxProfile.findOneAndUpdate(
        { partnerId },
        { $set: { panEncrypted: crypto.encrypt(pan), panMasked: masked, nameOnPan: String(req.body?.nameOnPan || '').trim().slice(0, 120) || null, updatedBy: req.user.id } },
        { upsert: true, new: true }
    );
    await logAdminAction(req, { action: 'partner_tax_update', targetModel: 'Partner', targetId: partnerId, meta: { panMasked: masked } });
    return res.status(200).json({ success: true, data: { panMasked: masked, hasPan: true } });
});

module.exports = {
    getSettings, updateSettings, overview, listRuns, createRun, getRun, toggleItem,
    approveRun, cancelRun, recordResults, exportBankCsv, getTaxProfile, saveTaxProfile
};


//backend