require('dotenv').config();
const mongoose = require('mongoose');
const EarningLedger = require('../models/Commission/EarningLedger');
const SessionRequest = require('../models/SessionRequest/SessionRequest');
const Booking = require('../models/Booking/Booking');
const GiftTransaction = require('../models/Gift/GiftTransaction');
const Partner = require('../models/Partner/Partner');
const { serviceTypeFromBookingMode } = require('../services/commission/settlementService');

const dryRun = process.argv.includes('--dry-run');
const BATCH = 500;
const paise = (value) => Math.round(Number(value || 0) * 100);

const buildRow = ({ sourceType, sourceId, partnerId, userId, serviceType, gross, partnerAmount, settledAt, kinds }) => {
    const grossPaise = paise(gross);
    const partnerPaise = Math.min(grossPaise, Math.max(0, paise(partnerAmount)));
    const adminPaise = grossPaise - partnerPaise;
    return {
        sourceType,
        sourceId,
        partnerId,
        userId: userId || null,
        serviceType,
        partnerKind: kinds.get(String(partnerId)) || 'astrologer',
        grossPaise,
        commissionPct: grossPaise ? Math.round((adminPaise / grossPaise) * 10000) / 100 : 0,
        adminPaise,
        partnerPaise,
        legacyPartnerPaise: partnerPaise,
        ruleId: null,
        ruleMissing: false,
        mode: 'legacy',
        settledAt: settledAt || new Date()
    };
};

const flush = async (rows, counters) => {
    if (!rows.length) return;
    if (dryRun) {
        counters.inserted += rows.length;
        return;
    }
    try {
        const result = await EarningLedger.insertMany(rows, { ordered: false });
        counters.inserted += result.length;
    } catch (error) {
        const written = error.insertedDocs ? error.insertedDocs.length : (error.result?.insertedCount ?? 0);
        counters.inserted += written;
        counters.skipped += rows.length - written;
    }
};

const run = async (label, cursor, mapper, kinds) => {
    const counters = { inserted: 0, skipped: 0 };
    let batch = [];
    for await (const doc of cursor) {
        const row = mapper(doc, kinds);
        if (!row || !row.partnerId || row.grossPaise === 0) continue;
        batch.push(row);
        if (batch.length >= BATCH) {
            await flush(batch, counters);
            batch = [];
        }
    }
    await flush(batch, counters);
    console.log(`${label}: ${dryRun ? 'would insert' : 'inserted'} ${counters.inserted}, already present ${counters.skipped}`);
};

const main = async () => {
    await mongoose.connect(process.env.MONGODB_URI);
    const guruIds = await Partner.find({ kind: 'guru' }).select('_id').lean();
    const kinds = new Map(guruIds.map((p) => [String(p._id), 'guru']));

    await run(
        'Chat and call sessions',
        SessionRequest.find({ status: 'completed', totalDeductedAmount: { $gt: 0 } }).select('partner user type totalDeductedAmount endTime').lean().cursor(),
        (d, k) => buildRow({
            sourceType: 'session', sourceId: d._id, partnerId: d.partner, userId: d.user,
            serviceType: d.type === 'call' ? 'call' : 'chat',
            gross: d.totalDeductedAmount, partnerAmount: d.totalDeductedAmount, settledAt: d.endTime, kinds: k
        }),
        kinds
    );

    await run(
        'Bookings',
        Booking.find({ status: 'completed', totalFee: { $gt: 0 } }).select('partner user mode totalFee partnerEarning endTime updatedAt').lean().cursor(),
        (d, k) => buildRow({
            sourceType: 'booking', sourceId: d._id, partnerId: d.partner, userId: d.user,
            serviceType: serviceTypeFromBookingMode(d.mode),
            gross: d.totalFee, partnerAmount: d.partnerEarning > 0 ? d.partnerEarning : d.totalFee,
            settledAt: d.endTime || d.updatedAt, kinds: k
        }),
        kinds
    );

    await run(
        'Live gifts',
        GiftTransaction.find({ amount: { $gt: 0 } }).select('senderId receiverId amount partnerEarning createdAt').lean().cursor(),
        (d, k) => buildRow({
            sourceType: 'gift', sourceId: d._id, partnerId: d.receiverId, userId: d.senderId,
            serviceType: 'live_gift', gross: d.amount, partnerAmount: d.partnerEarning ?? d.amount,
            settledAt: d.createdAt, kinds: k
        }),
        kinds
    );

    await mongoose.disconnect();
};

main().catch((error) => {
    console.error(error.message);
    process.exit(1);
});
