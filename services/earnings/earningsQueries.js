const mongoose = require('mongoose');
const EarningLedger = require('../../models/Commission/EarningLedger');
const Partner = require('../../models/Partner/Partner');
const { bucketKey, bucketKeys } = require('./dateRange');

const SERVICE_TYPES = ['chat', 'call', 'video', 'live_gift'];
const PARTNER_KINDS = ['astrologer', 'guru'];
const MODES = ['shadow', 'live', 'legacy'];
const TIME_ZONE = 'Asia/Kolkata';

const rupees = (paise) => Math.round(Number(paise || 0)) / 100;

const buildMatch = (range, filters = {}) => {
    const match = { status: 'settled', settledAt: { $gte: range.from, $lt: range.to } };
    if (SERVICE_TYPES.includes(filters.serviceType)) match.serviceType = filters.serviceType;
    if (PARTNER_KINDS.includes(filters.partnerKind)) match.partnerKind = filters.partnerKind;
    if (MODES.includes(filters.mode)) match.mode = filters.mode;
    if (filters.partnerId && mongoose.isValidObjectId(filters.partnerId)) {
        match.partnerId = new mongoose.Types.ObjectId(String(filters.partnerId));
    }
    return match;
};

const sums = {
    count: { $sum: 1 },
    grossPaise: { $sum: '$grossPaise' },
    adminPaise: { $sum: '$adminPaise' },
    partnerPaise: { $sum: '$partnerPaise' }
};

const emptyTotals = () => ({
    sessions: 0, gross: 0, commission: 0, partnerShare: 0, avgOrder: 0, activePartners: 0,
    effectiveRate: 0, modes: { shadow: 0, live: 0, legacy: 0 }
});

const getTotals = async (range, filters) => {
    const match = buildMatch(range, filters);
    const [byMode, partners] = await Promise.all([
        EarningLedger.aggregate([{ $match: match }, { $group: { _id: '$mode', ...sums } }]),
        EarningLedger.aggregate([{ $match: match }, { $group: { _id: '$partnerId' } }, { $count: 'n' }])
    ]);
    const totals = emptyTotals();
    let grossPaise = 0;
    let adminPaise = 0;
    let partnerPaise = 0;
    for (const row of byMode) {
        totals.sessions += row.count;
        grossPaise += row.grossPaise;
        adminPaise += row.adminPaise;
        partnerPaise += row.partnerPaise;
        if (totals.modes[row._id] !== undefined) totals.modes[row._id] += row.count;
    }
    totals.gross = rupees(grossPaise);
    totals.commission = rupees(adminPaise);
    totals.partnerShare = rupees(partnerPaise);
    totals.avgOrder = totals.sessions ? rupees(grossPaise / totals.sessions) : 0;
    totals.effectiveRate = grossPaise ? Math.round((adminPaise / grossPaise) * 10000) / 100 : 0;
    totals.activePartners = partners[0]?.n || 0;
    return totals;
};

const getTimeseries = async (range, filters, granularity) => {
    const rows = await EarningLedger.aggregate([
        { $match: buildMatch(range, filters) },
        {
            $group: {
                _id: { $dateToString: { format: '%Y-%m-%d', date: '$settledAt', timezone: TIME_ZONE } },
                ...sums
            }
        }
    ]);
    const buckets = new Map(bucketKeys(range, granularity).map((key) => [key, { key, sessions: 0, grossPaise: 0, adminPaise: 0, partnerPaise: 0 }]));
    for (const row of rows) {
        const bucket = buckets.get(bucketKey(row._id, granularity));
        if (!bucket) continue;
        bucket.sessions += row.count;
        bucket.grossPaise += row.grossPaise;
        bucket.adminPaise += row.adminPaise;
        bucket.partnerPaise += row.partnerPaise;
    }
    return [...buckets.values()].map((b) => ({
        key: b.key,
        sessions: b.sessions,
        gross: rupees(b.grossPaise),
        commission: rupees(b.adminPaise),
        partnerShare: rupees(b.partnerPaise)
    }));
};

const getByService = async (range, filters) => {
    const rows = await EarningLedger.aggregate([
        { $match: buildMatch(range, filters) },
        { $group: { _id: '$serviceType', ...sums } }
    ]);
    const byType = new Map(rows.map((r) => [r._id, r]));
    return SERVICE_TYPES.map((type) => {
        const r = byType.get(type) || { count: 0, grossPaise: 0, adminPaise: 0, partnerPaise: 0 };
        return {
            serviceType: type,
            sessions: r.count,
            gross: rupees(r.grossPaise),
            commission: rupees(r.adminPaise),
            partnerShare: rupees(r.partnerPaise)
        };
    });
};

const SORTS = {
    gross: 'grossPaise',
    commission: 'adminPaise',
    partnerShare: 'partnerPaise',
    sessions: 'count'
};

const getByPartner = async (range, filters, { sort = 'gross', order = 'desc', page = 1, limit = 25 } = {}) => {
    const sortField = SORTS[sort] || SORTS.gross;
    const direction = order === 'asc' ? 1 : -1;
    const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 25, 1), 100);
    const safePage = Math.max(parseInt(page, 10) || 1, 1);

    const [result] = await EarningLedger.aggregate([
        { $match: buildMatch(range, filters) },
        { $group: { _id: '$partnerId', ...sums } },
        {
            $facet: {
                rows: [
                    { $sort: { [sortField]: direction, _id: 1 } },
                    { $skip: (safePage - 1) * safeLimit },
                    { $limit: safeLimit }
                ],
                total: [{ $count: 'n' }]
            }
        }
    ]);

    const rows = result?.rows || [];
    const partners = rows.length
        ? await Partner.find({ _id: { $in: rows.map((r) => r._id) } }).select('fullName kind profilePic').lean()
        : [];
    const byId = new Map(partners.map((p) => [String(p._id), p]));

    return {
        total: result?.total?.[0]?.n || 0,
        page: safePage,
        limit: safeLimit,
        rows: rows.map((r) => {
            const partner = byId.get(String(r._id));
            return {
                partnerId: r._id,
                name: partner?.fullName || 'Deleted partner',
                kind: partner?.kind === 'guru' ? 'guru' : 'astrologer',
                profilePic: partner?.profilePic || null,
                sessions: r.count,
                gross: rupees(r.grossPaise),
                commission: rupees(r.adminPaise),
                partnerShare: rupees(r.partnerPaise),
                avgOrder: r.count ? rupees(r.grossPaise / r.count) : 0
            };
        })
    };
};

module.exports = {
    SERVICE_TYPES, PARTNER_KINDS, MODES, buildMatch, getTotals, getTimeseries, getByService, getByPartner, rupees
};
