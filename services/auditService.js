const AdminAuditLog = require('../models/Admin/AdminAuditLog');

const logAdminAction = async (req, { action, targetModel = null, targetId = null, meta = null }) => {
    try {
        await AdminAuditLog.create({
            adminId: String(req.user?.id || req.user?._id || ''),
            action,
            targetModel,
            targetId: targetId ? String(targetId) : null,
            meta,
            ip: req.ip || null
        });
    } catch (error) {
        console.error('Audit log write failed:', error.message);
    }
};

module.exports = { logAdminAction };
