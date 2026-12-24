const mongoose = require('mongoose');
const Partner = require('../../models/Partner/Partner');
const { logAdminAction } = require('../../services/auditService');
const { applyPendingChanges } = require('../../services/partnerReviewService');
const sendPushNotification = require('../../utils/notificationService');
const { publicVisibleFilter } = require('../../utils/partnerVisibility');

const listProfileChanges = async (req, res) => {
    try {
        const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
        const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
        const filter = { 'pendingChanges.status': 'pending' };

        const [items, total] = await Promise.all([
            Partner.find(filter)
                .select('fullName mobile profilePic experience bio specialties languages pendingChanges kind')
                .sort({ 'pendingChanges.submittedAt': 1 })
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

const reviewProfileChange = async (req, res) => {
    try {
        const { id } = req.params;
        const decision = req.body?.decision;
        const reason = String(req.body?.reason || '').trim().slice(0, 300) || null;

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({ success: false, message: 'Invalid partner id.' });
        }
        if (!['approve', 'reject'].includes(decision)) {
            return res.status(400).json({ success: false, message: "decision must be 'approve' or 'reject'." });
        }
        if (decision === 'reject' && !reason) {
            return res.status(400).json({ success: false, message: 'A reason is required to reject changes.' });
        }

        const partner = await Partner.findById(id);
        if (!partner || partner.pendingChanges?.status !== 'pending') {
            return res.status(404).json({ success: false, message: 'No pending changes for this partner.' });
        }

        const fields = Object.keys(partner.pendingChanges.data || {});

        if (decision === 'approve') {
            applyPendingChanges(partner);
            partner.pendingChanges = null;
        } else {
            partner.pendingChanges = { status: 'rejected', data: {}, submittedAt: partner.pendingChanges.submittedAt, reason };
        }
        partner.markModified('pendingChanges');
        partner.approvalHistory.push({
            status: decision === 'approve' ? 'ChangesApproved' : 'ChangesRejected',
            by: req.user.id,
            at: new Date(),
            note: reason
        });
        await partner.save();

        await logAdminAction(req, {
            action: 'profile_change_review',
            targetModel: 'Partner',
            targetId: partner._id,
            meta: { decision, fields }
        });

        if (partner.fcmToken) {
            try {
                await sendPushNotification(
                    partner.fcmToken,
                    { type: 'PROFILE_CHANGE_REVIEW', decision },
                    {
                        title: decision === 'approve' ? 'Profile changes approved' : 'Profile changes not approved',
                        body: decision === 'approve'
                            ? 'Your profile updates are now live.'
                            : `Your profile updates were not approved. ${reason}`
                    }
                );
            } catch (error) {
                console.error('Profile change push failed:', error.message);
            }
        }

        return res.status(200).json({ success: true, message: `Changes ${decision === 'approve' ? 'approved' : 'rejected'}.` });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

const integrityReport = async (req, res) => {
    try {
        const visible = publicVisibleFilter();
        const [onlineNotApproved, activeNotApproved, nonPartnerRole] = await Promise.all([
            Partner.find({ isOnline: true, profileApprovalStatus: { $ne: 'Approved' } })
                .select('fullName mobile profileApprovalStatus kycStatus isOnline')
                .limit(100)
                .lean(),
            Partner.countDocuments({ isActive: true, profileApprovalStatus: { $ne: 'Approved' } }),
            Partner.find({ role: { $ne: 'partner' } }).select('fullName mobile role').limit(100).lean()
        ]);
        const visibleCount = await Partner.countDocuments(visible);

        return res.status(200).json({
            success: true,
            data: { visibleCount, activeNotApproved, onlineNotApproved, nonPartnerRole }
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

module.exports = { listProfileChanges, reviewProfileChange, integrityReport };
