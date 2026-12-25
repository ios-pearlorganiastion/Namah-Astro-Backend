const PayoutItem = require('../../models/Payout/PayoutItem');
const Partner = require('../../models/Partner/Partner');
const { getSettings, nextPayoutDate } = require('../../services/payout/payoutSettingsService');

const rupees = (paise) => Math.round(Number(paise || 0)) / 100;

const LABELS = { approved: 'processing', paid: 'paid', failed: 'returned' };

const getMyPayouts = async (req, res) => {
    try {
        const partnerId = req.user.id;
        const [items, partner, settings] = await Promise.all([
            PayoutItem.find({ partnerId, status: { $in: ['approved', 'paid', 'failed'] } }).sort({ createdAt: -1 }).limit(60).lean(),
            Partner.findById(partnerId).select('walletBalance').lean(),
            getSettings()
        ]);
        return res.status(200).json({
            success: true,
            data: {
                walletBalance: Math.round((partner?.walletBalance || 0) * 100) / 100,
                minPayout: settings.minPayoutRupees,
                nextPayoutDate: nextPayoutDate(settings),
                payouts: items.map((item) => ({
                    id: item._id,
                    reference: item.reference,
                    period: item.period,
                    status: LABELS[item.status],
                    gross: rupees(item.grossPaise),
                    tds: rupees(item.tdsPaise),
                    net: rupees(item.status === 'failed' ? 0 : item.netPaise),
                    utr: item.status === 'paid' ? item.utr : null,
                    paidAt: item.paidAt
                }))
            }
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

module.exports = { getMyPayouts };
