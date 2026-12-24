const mongoose = require('mongoose');
const User = require('../../models/User');
const AdminAuditLog = require('../../models/Admin/AdminAuditLog');
const { logAdminAction } = require('../../services/auditService');

const ADMIN_ROLES = ['super_admin', 'finance', 'support'];
const MOBILE_PATTERN = /^\+\d{10,15}$/;

const effectiveRole = (admin) => admin.adminRole || 'super_admin';

const toPublicAdmin = (admin) => ({
    id: admin._id,
    name: admin.name || null,
    mobile: admin.mobile,
    adminRole: effectiveRole(admin),
    isActive: admin.isActive !== false,
    createdAt: admin.createdAt
});

const normalizeMobile = (value) => {
    const cleaned = String(value || '').replace(/[\s-]/g, '');
    if (/^\d{10}$/.test(cleaned)) return `+91${cleaned}`;
    return cleaned;
};

const activeSuperAdminCount = async (excludeId = null) => {
    const query = {
        role: 'admin',
        isActive: { $ne: false },
        $or: [{ adminRole: 'super_admin' }, { adminRole: null }, { adminRole: { $exists: false } }]
    };
    if (excludeId) query._id = { $ne: excludeId };
    return User.countDocuments(query);
};

const getMe = async (req, res) => {
    try {
        const admin = await User.findById(req.user.id).select('name mobile adminRole isActive createdAt').lean();
        if (!admin) return res.status(404).json({ success: false, message: 'Admin not found.' });
        return res.status(200).json({ success: true, data: toPublicAdmin(admin) });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

const listAdmins = async (req, res) => {
    try {
        const admins = await User.find({ role: 'admin' })
            .select('name mobile adminRole isActive createdAt')
            .sort({ createdAt: 1 })
            .lean();
        return res.status(200).json({ success: true, data: admins.map(toPublicAdmin) });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

const createAdmin = async (req, res) => {
    try {
        const mobile = normalizeMobile(req.body?.mobile);
        const name = String(req.body?.name || '').trim();
        const adminRole = req.body?.adminRole || 'support';

        if (!MOBILE_PATTERN.test(mobile)) {
            return res.status(400).json({ success: false, message: 'Enter a valid mobile number with country code, e.g. +919876543210.' });
        }
        if (!name) {
            return res.status(400).json({ success: false, message: 'Name is required.' });
        }
        if (!ADMIN_ROLES.includes(adminRole)) {
            return res.status(400).json({ success: false, message: `adminRole must be one of: ${ADMIN_ROLES.join(', ')}` });
        }

        const existing = await User.findOne({ mobile });
        if (existing && existing.role !== 'admin') {
            return res.status(409).json({
                success: false,
                message: 'This number already belongs to an app account. Use a different number for the admin.'
            });
        }

        let admin = existing;
        if (admin) {
            admin.name = name;
            admin.adminRole = adminRole;
            admin.isActive = true;
            await admin.save();
        } else {
            admin = await User.create({ mobile, name, role: 'admin', adminRole, isActive: true });
        }

        await logAdminAction(req, {
            action: 'admin_create',
            targetModel: 'User',
            targetId: admin._id,
            meta: { adminRole, mobileLast4: mobile.slice(-4) }
        });

        return res.status(201).json({ success: true, data: toPublicAdmin(admin) });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

const updateAdmin = async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({ success: false, message: 'Invalid admin id.' });
        }

        const admin = await User.findOne({ _id: id, role: 'admin' });
        if (!admin) return res.status(404).json({ success: false, message: 'Admin not found.' });

        const isSelf = String(admin._id) === String(req.user.id);
        const { name, adminRole, isActive } = req.body || {};
        const before = { adminRole: effectiveRole(admin), isActive: admin.isActive !== false };

        if (adminRole !== undefined) {
            if (!ADMIN_ROLES.includes(adminRole)) {
                return res.status(400).json({ success: false, message: `adminRole must be one of: ${ADMIN_ROLES.join(', ')}` });
            }
            if (isSelf && adminRole !== before.adminRole) {
                return res.status(400).json({ success: false, message: 'You cannot change your own role.' });
            }
        }
        if (isActive !== undefined) {
            if (typeof isActive !== 'boolean') {
                return res.status(400).json({ success: false, message: 'isActive must be true or false.' });
            }
            if (isSelf && isActive === false) {
                return res.status(400).json({ success: false, message: 'You cannot deactivate your own account.' });
            }
        }

        const demotesSuper =
            before.adminRole === 'super_admin' &&
            ((adminRole !== undefined && adminRole !== 'super_admin') || isActive === false);
        if (demotesSuper && (await activeSuperAdminCount(admin._id)) < 1) {
            return res.status(400).json({ success: false, message: 'At least one active Super Admin must remain.' });
        }

        if (name !== undefined) admin.name = String(name).trim() || admin.name;
        if (adminRole !== undefined) admin.adminRole = adminRole;
        if (isActive !== undefined) admin.isActive = isActive;
        await admin.save();

        await logAdminAction(req, {
            action: 'admin_update',
            targetModel: 'User',
            targetId: admin._id,
            meta: { before, after: { adminRole: effectiveRole(admin), isActive: admin.isActive !== false } }
        });

        return res.status(200).json({ success: true, data: toPublicAdmin(admin) });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

const listAuditLog = async (req, res) => {
    try {
        const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
        const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 25, 1), 100);
        const filter = {};
        if (AdminAuditLog.ACTIONS.includes(req.query.action)) filter.action = req.query.action;
        if (req.query.adminId && mongoose.isValidObjectId(req.query.adminId)) filter.adminId = String(req.query.adminId);

        const [items, total] = await Promise.all([
            AdminAuditLog.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
            AdminAuditLog.countDocuments(filter)
        ]);

        const adminIds = [...new Set(items.map((item) => item.adminId).filter((v) => mongoose.isValidObjectId(v)))];
        const admins = adminIds.length
            ? await User.find({ _id: { $in: adminIds } }).select('name mobile').lean()
            : [];
        const byId = new Map(admins.map((a) => [String(a._id), a]));

        const data = items.map((item) => ({
            id: item._id,
            action: item.action,
            targetModel: item.targetModel,
            targetId: item.targetId,
            meta: item.meta,
            ip: item.ip,
            createdAt: item.createdAt,
            admin: byId.has(item.adminId)
                ? { id: item.adminId, name: byId.get(item.adminId).name || null }
                : { id: item.adminId, name: null }
        }));

        return res.status(200).json({ success: true, data, page, limit, total, actions: AdminAuditLog.ACTIONS });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

module.exports = { getMe, listAdmins, createAdmin, updateAdmin, listAuditLog, ADMIN_ROLES };
