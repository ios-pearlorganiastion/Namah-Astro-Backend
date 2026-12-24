const mongoose = require('mongoose');
const CommissionRule = require('../../models/Commission/CommissionRule');
const CommissionSettings = require('../../models/Commission/CommissionSettings');
const EarningLedger = require('../../models/Commission/EarningLedger');
const SessionRequest = require('../../models/SessionRequest/SessionRequest');
const Booking = require('../../models/Booking/Booking');
const Partner = require('../../models/Partner/Partner');
const { logAdminAction } = require('../../services/auditService');
const { getEngineMode, resolveRule, computeSplit, toPaise, invalidateCache } = require('../../services/commission/commissionService');

const MAX_FUTURE_DAYS = 90;

const parsePercentage = (value) => {
    const number = Number(value);
    if (!Number.isFinite(number) || number < 0 || number > 100) return null;
    return Math.round(number * 100) / 100;
};

const describeRule = (rule) => ({
    id: rule._id,
    serviceType: rule.serviceType || null,
    partnerKind: rule.partnerKind || null,
    partnerId: rule.partnerId || null,
    percentage: rule.percentage,
    effectiveFrom: rule.effectiveFrom,
    active: rule.active,
    note: rule.note || null,
    createdAt: rule.createdAt
});

const listRules = async (req, res) => {
    try {
        const filter = req.query.history === '1' ? {} : { active: true };
        const rules = await CommissionRule.find(filter).sort({ createdAt: -1 }).limit(300).lean();
        const partnerIds = [...new Set(rules.filter((r) => r.partnerId).map((r) => String(r.partnerId)))];
        const partners = partnerIds.length
            ? await Partner.find({ _id: { $in: partnerIds } }).select('fullName mobile').lean()
            : [];
        const byId = new Map(partners.map((p) => [String(p._id), p]));
        const data = rules.map((rule) => ({
            ...describeRule(rule),
            partner: rule.partnerId ? byId.get(String(rule.partnerId)) || null : null
        }));
        return res.status(200).json({
            success: true,
            data,
            serviceTypes: CommissionRule.SERVICE_TYPES,
            partnerKinds: CommissionRule.PARTNER_KINDS
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

const saveRule = async (req, res) => {
    try {
        const body = req.body || {};
        const percentage = parsePercentage(body.percentage);
        const serviceType = body.serviceType || null;
        const partnerKind = body.partnerKind || null;
        const partnerId = body.partnerId || null;

        if (percentage === null) {
            return res.status(400).json({ success: false, message: 'Percentage must be a number between 0 and 100.' });
        }
        if (serviceType && !CommissionRule.SERVICE_TYPES.includes(serviceType)) {
            return res.status(400).json({ success: false, message: 'Unknown service type.' });
        }
        if (partnerKind && !CommissionRule.PARTNER_KINDS.includes(partnerKind)) {
            return res.status(400).json({ success: false, message: 'Unknown partner kind.' });
        }
        if (partnerId) {
            if (!mongoose.isValidObjectId(partnerId)) {
                return res.status(400).json({ success: false, message: 'Invalid partner id.' });
            }
            if (partnerKind) {
                return res.status(400).json({ success: false, message: 'Choose either one partner or a partner kind, not both.' });
            }
            const exists = await Partner.exists({ _id: partnerId });
            if (!exists) return res.status(404).json({ success: false, message: 'Partner not found.' });
        }

        const now = new Date();
        let effectiveFrom = body.effectiveFrom ? new Date(body.effectiveFrom) : now;
        if (Number.isNaN(effectiveFrom.getTime())) {
            return res.status(400).json({ success: false, message: 'Invalid effective date.' });
        }
        if (effectiveFrom < now) effectiveFrom = now;
        if (effectiveFrom > new Date(now.getTime() + MAX_FUTURE_DAYS * 86400000)) {
            return res.status(400).json({ success: false, message: `Effective date can be at most ${MAX_FUTURE_DAYS} days ahead.` });
        }

        const scope = { serviceType, partnerKind, partnerId };
        const previous = await CommissionRule.find({ active: true, ...scope }).lean();
        if (previous.length) {
            await CommissionRule.updateMany(
                { _id: { $in: previous.map((r) => r._id) } },
                { $set: { active: false, supersededAt: now } }
            );
        }

        const rule = await CommissionRule.create({
            ...scope,
            percentage,
            effectiveFrom,
            note: String(body.note || '').trim().slice(0, 300) || null,
            createdBy: req.user.id
        });
        invalidateCache();

        await logAdminAction(req, {
            action: 'commission_rule_change',
            targetModel: 'CommissionRule',
            targetId: rule._id,
            meta: { ...scope, before: previous[0]?.percentage ?? null, after: percentage, effectiveFrom }
        });

        return res.status(201).json({ success: true, data: describeRule(rule) });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

const deactivateRule = async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({ success: false, message: 'Invalid rule id.' });
        }
        const rule = await CommissionRule.findOneAndUpdate(
            { _id: id, active: true },
            { $set: { active: false, supersededAt: new Date() } },
            { new: true }
        );
        if (!rule) return res.status(404).json({ success: false, message: 'Active rule not found.' });
        invalidateCache();
        await logAdminAction(req, {
            action: 'commission_rule_change',
            targetModel: 'CommissionRule',
            targetId: rule._id,
            meta: { removed: true, percentage: rule.percentage }
        });
        return res.status(200).json({ success: true, data: describeRule(rule) });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

const previewSplit = async (req, res) => {
    try {
        const gross = Number(req.query.gross);
        const serviceType = req.query.serviceType;
        if (!Number.isFinite(gross) || gross < 0) {
            return res.status(400).json({ success: false, message: 'gross must be a positive number.' });
        }
        if (!CommissionRule.SERVICE_TYPES.includes(serviceType)) {
            return res.status(400).json({ success: false, message: 'Unknown service type.' });
        }
        let partnerKind = req.query.partnerKind === 'guru' ? 'guru' : 'astrologer';
        const partnerId = mongoose.isValidObjectId(req.query.partnerId) ? req.query.partnerId : null;
        if (partnerId) {
            const partner = await Partner.findById(partnerId).select('kind').lean();
            if (partner) partnerKind = partner.kind === 'guru' ? 'guru' : 'astrologer';
        }
        const rule = await resolveRule({ partnerId, partnerKind, serviceType });
        const percentage = rule ? rule.percentage : 0;
        const { adminPaise, partnerPaise } = computeSplit(toPaise(gross), percentage);
        return res.status(200).json({
            success: true,
            data: {
                percentage,
                ruleFound: !!rule,
                gross,
                admin: adminPaise / 100,
                partner: partnerPaise / 100
            }
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

const getMode = async (req, res) => {
    try {
        return res.status(200).json({ success: true, data: { engineMode: await getEngineMode(), forcedByEnv: !!process.env.COMMISSION_ENGINE_MODE } });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

const setMode = async (req, res) => {
    try {
        const engineMode = req.body?.engineMode;
        if (!['off', 'shadow', 'live'].includes(engineMode)) {
            return res.status(400).json({ success: false, message: "engineMode must be 'off', 'shadow' or 'live'." });
        }
        if (process.env.COMMISSION_ENGINE_MODE) {
            return res.status(409).json({ success: false, message: 'The mode is fixed by the COMMISSION_ENGINE_MODE server setting.' });
        }
        if (engineMode === 'live' && req.body?.confirm !== true) {
            return res.status(400).json({ success: false, message: 'Going live changes what astrologers are paid. Send confirm: true.' });
        }
        const before = await getEngineMode();
        await CommissionSettings.findOneAndUpdate(
            { key: 'main' },
            { $set: { engineMode, updatedBy: req.user.id } },
            { upsert: true, new: true }
        );
        invalidateCache();
        await logAdminAction(req, {
            action: 'commission_mode_change',
            targetModel: 'CommissionSettings',
            targetId: null,
            meta: { before, after: engineMode }
        });
        return res.status(200).json({ success: true, data: { engineMode } });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

const shadowReport = async (req, res) => {
    try {
        const days = Math.min(Math.max(parseInt(req.query.days, 10) || 7, 1), 90);
        const since = new Date(Date.now() - days * 86400000);

        const [byService, missingRule] = await Promise.all([
            EarningLedger.aggregate([
                { $match: { settledAt: { $gte: since }, mode: { $in: ['shadow', 'live'] } } },
                {
                    $group: {
                        _id: '$serviceType',
                        count: { $sum: 1 },
                        grossPaise: { $sum: '$grossPaise' },
                        adminPaise: { $sum: '$adminPaise' },
                        enginePartnerPaise: { $sum: '$partnerPaise' },
                        legacyPartnerPaise: { $sum: { $ifNull: ['$legacyPartnerPaise', '$partnerPaise'] } }
                    }
                },
                { $sort: { _id: 1 } }
            ]),
            EarningLedger.countDocuments({ settledAt: { $gte: since }, ruleMissing: true, mode: { $in: ['shadow', 'live'] } })
        ]);

        const rows = byService.map((r) => ({
            serviceType: r._id,
            count: r.count,
            gross: r.grossPaise / 100,
            adminCommission: r.adminPaise / 100,
            enginePartner: r.enginePartnerPaise / 100,
            legacyPartner: r.legacyPartnerPaise / 100,
            difference: (r.enginePartnerPaise - r.legacyPartnerPaise) / 100
        }));

        const [sessions, bookings] = await Promise.all([
            SessionRequest.find({ status: 'completed', totalDeductedAmount: { $gt: 0 }, endTime: { $gte: since } }).select('_id').limit(5000).lean(),
            Booking.find({ status: 'completed', totalFee: { $gt: 0 }, updatedAt: { $gte: since } }).select('_id').limit(5000).lean()
        ]);
        const ids = [...sessions, ...bookings].map((d) => d._id);
        const settled = ids.length ? await EarningLedger.find({ sourceId: { $in: ids } }).select('sourceId').lean() : [];
        const settledSet = new Set(settled.map((d) => String(d.sourceId)));
        const unsettled = ids.filter((id) => !settledSet.has(String(id))).length;

        return res.status(200).json({
            success: true,
            data: {
                days,
                engineMode: await getEngineMode(),
                rows,
                totals: {
                    count: rows.reduce((a, r) => a + r.count, 0),
                    gross: rows.reduce((a, r) => a + r.gross, 0),
                    adminCommission: rows.reduce((a, r) => a + r.adminCommission, 0),
                    difference: rows.reduce((a, r) => a + r.difference, 0)
                },
                earningsWithoutRule: missingRule,
                completedWithoutLedger: unsettled
            }
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

const listLedger = async (req, res) => {
    try {
        const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
        const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 25, 1), 100);
        const filter = {};
        if (mongoose.isValidObjectId(req.query.partnerId)) filter.partnerId = req.query.partnerId;
        if (CommissionRule.SERVICE_TYPES.includes(req.query.serviceType)) filter.serviceType = req.query.serviceType;
        const [items, total] = await Promise.all([
            EarningLedger.find(filter).sort({ settledAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
            EarningLedger.countDocuments(filter)
        ]);
        return res.status(200).json({ success: true, data: items, page, limit, total });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

module.exports = { listRules, saveRule, deactivateRule, previewSplit, getMode, setMode, shadowReport, listLedger };
