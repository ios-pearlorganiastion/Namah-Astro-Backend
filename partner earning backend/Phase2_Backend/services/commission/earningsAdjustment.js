const EarningLedger = require('../../models/Commission/EarningLedger');
const SessionRequest = require('../../models/SessionRequest/SessionRequest');

const emptyTotals = () => ({ lifetime: 0, today: 0, weekly: 0, monthly: 0 });

const sessionJoin = () => [
    {
        $lookup: {
            from: SessionRequest.collection.name,
            localField: 'sourceId',
            foreignField: '_id',
            as: 'session'
        }
    },
    { $unwind: '$session' }
];

const getLiveCommissionTotals = async (partnerObjId, bounds) => {
    if (!partnerObjId) return emptyTotals();
    try {
        const sumAdmin = { $group: { _id: null, paise: { $sum: '$adminPaise' } } };
        const within = (from, to) => ({ $match: { 'session.createdAt': { $gte: from, $lte: to } } });
        const result = await EarningLedger.aggregate([
            { $match: { partnerId: partnerObjId, sourceType: 'session', mode: 'live', status: 'settled' } },
            ...sessionJoin(),
            {
                $facet: {
                    lifetime: [sumAdmin],
                    today: [within(bounds.startOfToday, bounds.endOfToday), sumAdmin],
                    weekly: [within(bounds.startOfWeek, bounds.endOfWeek), sumAdmin],
                    monthly: [within(bounds.startOfMonth, bounds.endOfMonth), sumAdmin]
                }
            }
        ]);
        const facet = result[0] || {};
        const rupees = (key) => ((facet[key] && facet[key][0] && facet[key][0].paise) || 0) / 100;
        return {
            lifetime: rupees('lifetime'),
            today: rupees('today'),
            weekly: rupees('weekly'),
            monthly: rupees('monthly')
        };
    } catch (error) {
        console.error('Commission totals failed:', error.message);
        return emptyTotals();
    }
};

const getLiveCommissionByBucket = async (partnerObjId, dateFormat, type) => {
    const buckets = new Map();
    if (!partnerObjId) return buckets;
    try {
        const match = { partnerId: partnerObjId, sourceType: 'session', mode: 'live', status: 'settled' };
        if (type === 'chat' || type === 'call') match.serviceType = type;
        const rows = await EarningLedger.aggregate([
            { $match: match },
            ...sessionJoin(),
            {
                $group: {
                    _id: { $dateToString: { format: dateFormat, date: '$session.createdAt' } },
                    paise: { $sum: '$adminPaise' }
                }
            }
        ]);
        rows.forEach((row) => buckets.set(row._id, row.paise / 100));
    } catch (error) {
        console.error('Commission buckets failed:', error.message);
    }
    return buckets;
};

const getLiveLedgerBySource = async (partnerObjId, sourceIds) => {
    const rows = new Map();
    if (!partnerObjId || !sourceIds.length) return rows;
    try {
        const found = await EarningLedger.find({
            partnerId: partnerObjId,
            sourceType: 'session',
            mode: 'live',
            sourceId: { $in: sourceIds }
        }).select('sourceId grossPaise adminPaise partnerPaise commissionPct').lean();
        found.forEach((row) => rows.set(String(row.sourceId), row));
    } catch (error) {
        console.error('Ledger lookup failed:', error.message);
    }
    return rows;
};

const applyLedgerRow = (item, row) => {
    if (!row) return item;
    return {
        ...item,
        grossAmount: row.grossPaise / 100,
        commissionPercent: row.commissionPct,
        commissionAmount: row.adminPaise / 100,
        earnedAmount: row.partnerPaise / 100
    };
};

module.exports = {
    getLiveCommissionTotals,
    getLiveCommissionByBucket,
    getLiveLedgerBySource,
    applyLedgerRow
};
