const mongoose = require('mongoose');
const User = require('../../models/User');
const Partner = require('../../models/Partner/Partner');
const Pandit = require('../../models/Pandit/Pandit');
const Ticket = require('../../models/Ticket/Ticket');
const AdminAuditLog = require('../../models/Admin/AdminAuditLog');

const MODELS = { user: User, partner: Partner, pandit: Pandit };
const HEX_ID = /^[a-f0-9]{24}$/i;

const maskMobile = (value) => {
    if (!value) return null;
    const s = String(value);
    if (s.length <= 4) return '*'.repeat(s.length);
    return `${s.slice(0, 2)}${'*'.repeat(s.length - 4)}${s.slice(-2)}`;
};

const maskEmail = (value) => {
    if (!value) return null;
    const [local, domain] = String(value).split('@');
    if (!domain) return '*'.repeat(String(value).length);
    return `${local.slice(0, 1)}${'*'.repeat(Math.max(local.length - 1, 2))}@${domain}`;
};

const pick = (doc, fields) => {
    const out = {};
    fields.forEach((f) => {
        if (doc[f] !== undefined && doc[f] !== null && doc[f] !== '') out[f] = doc[f];
    });
    return out;
};

const COMMON_FIELDS = [
    'fullName', 'name', 'profilePic', 'gender', 'dateOfBirth', 'city',
    'isActive', 'deactivatedBy', 'deactivatedAt', 'deactivationReason',
    'reactivateAt', 'walletBalance', 'createdAt'
];
const USER_FIELDS = ['zodiac', 'timeOfBirth', 'placeOfBirth', 'hasClaimedFirstCoupon'];
const PARTNER_FIELDS = [
    'kind', 'categories', 'specialties', 'languages', 'experience',
    'averageRating', 'totalReviews', 'kycStatus', 'profileApprovalStatus',
    'isVerified', 'isOnline'
];

const findByLookup = async (Model, lookupId) => {
    let doc = await Model.findOne({ firebaseUid: lookupId });
    if (!doc && HEX_ID.test(lookupId)) {
        doc = await Model.findById(lookupId);
    }
    return doc;
};

const resolveTarget = async (lookupId, roleHint) => {
    const order = MODELS[roleHint] ? [roleHint] : ['user', 'partner', 'pandit'];
    for (const key of order) {
        const doc = await findByLookup(MODELS[key], lookupId);
        if (doc) return { key, doc };
    }
    return null;
};

const audit = (req, action, target, lookupId) =>
    AdminAuditLog.create({
        adminId: String(req.user?._id || req.user?.id || 'unknown'),
        action,
        targetModel: target ? target.key : null,
        targetId: target ? String(target.doc._id) : null,
        lookupId,
        ip: req.ip || null
    }).catch((e) => console.error('Audit log failed:', e.message));

exports.getChatUserProfile = async (req, res) => {
    try {
        const lookupId = String(req.params.id || '').trim();
        if (!lookupId || lookupId.length > 128) {
            return res.status(400).json({ success: false, message: 'Invalid id' });
        }

        const roleHint = String(req.query.role || '').toLowerCase();
        const reveal = req.query.reveal === '1' || req.query.reveal === 'true';

        const target = await resolveTarget(lookupId, roleHint);

        if (!target) {
            await audit(req, 'view_chat_user', null, lookupId);
            return res.status(200).json({ success: true, found: false, lookupId });
        }

        const { key, doc } = target;
        const plain = typeof doc.toObject === 'function' ? doc.toObject() : doc;

        const fields = [...COMMON_FIELDS, ...(key === 'user' ? USER_FIELDS : PARTNER_FIELDS)];
        const profile = pick(plain, fields);

        const mobile = plain.mobile || null;
        const email = plain.email || null;

        profile.id = String(plain._id);
        profile.role = key;
        profile.mobile = reveal ? mobile : maskMobile(mobile);
        profile.email = reveal ? email : maskEmail(email);
        profile.contactMasked = !reveal;
        profile.hasFirebaseUid = !!plain.firebaseUid;

        await audit(req, reveal ? 'reveal_contact' : 'view_chat_user', target, lookupId);

        let stats = null;
        if (key === 'user' || key === 'partner') {
            const base = { raisedBy: plain._id };
            const [tickets, openTickets] = await Promise.all([
                Ticket.countDocuments(base),
                Ticket.countDocuments({ ...base, status: { $in: ['Pending', 'In Progress'] } })
            ]);
            stats = { tickets, openTickets };
        }

        res.status(200).json({ success: true, found: true, profile, stats });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports._internal = { maskMobile, maskEmail };
