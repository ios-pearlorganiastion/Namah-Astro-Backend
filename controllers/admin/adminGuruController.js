const mongoose = require('mongoose');
const Partner = require('../../models/Partner/Partner');

const KINDS = ['astrologer', 'guru'];
const STATUSES = ['Pending', 'Approved', 'Rejected'];
const MAX_PAGE_SIZE = 100;

const listGurus = async (req, res) => {
    try {
        const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
        const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), MAX_PAGE_SIZE);
        const filter = { kind: 'guru' };

        if (STATUSES.includes(req.query.status)) filter.profileApprovalStatus = req.query.status;

        const [items, total] = await Promise.all([
            Partner.find(filter)
                .select('fullName mobile profilePic city specialties languages experience qualification minRate profileApprovalStatus kycStatus isProfileComplete isActive isOnline createdAt')
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .lean(),
            Partner.countDocuments(filter)
        ]);

        return res.status(200).json({ success: true, data: items, page, limit, total });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

const setPartnerKind = async (req, res) => {
    try {
        const { kind } = req.body;

        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, message: 'Invalid partner id.' });
        }
        if (!KINDS.includes(kind)) {
            return res.status(400).json({ success: false, message: `kind must be one of: ${KINDS.join(', ')}` });
        }

        const partner = await Partner.findByIdAndUpdate(
            req.params.id,
            { $set: { kind } },
            { returnDocument: 'after' }
        ).select('fullName kind profileApprovalStatus');

        if (!partner) {
            return res.status(404).json({ success: false, message: 'Partner not found.' });
        }

        return res.status(200).json({ success: true, data: partner });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

module.exports = { listGurus, setPartnerKind };
