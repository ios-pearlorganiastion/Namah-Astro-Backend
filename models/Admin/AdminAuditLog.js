const mongoose = require('mongoose');

const ACTIONS = [
    'view_chat_user',
    'reveal_contact',
    'admin_login',
    'admin_create',
    'admin_update',
    'partner_approval',
    'partner_status_toggle',
    'partner_document_review',
    'profile_change_review',
    'commission_rule_change',
    'commission_mode_change',
    'payout_settings_change',
    'payout_run_create',
    'payout_run_approve',
    'payout_run_cancel',
    'payout_item_update',
    'payout_export',
    'partner_tax_update'
];

const adminAuditLogSchema = new mongoose.Schema({
    adminId: {
        type: String,
        required: true,
        index: true
    },
    action: {
        type: String,
        required: true,
        enum: ACTIONS
    },
    targetModel: {
        type: String,
        default: null
    },
    targetId: {
        type: String,
        default: null
    },
    lookupId: {
        type: String,
        default: null
    },
    meta: {
        type: mongoose.Schema.Types.Mixed,
        default: null
    },
    ip: {
        type: String,
        default: null
    }
}, { timestamps: { createdAt: true, updatedAt: false } });

adminAuditLogSchema.index({ createdAt: -1 });
adminAuditLogSchema.index({ action: 1, createdAt: -1 });

module.exports = mongoose.model('AdminAuditLog', adminAuditLogSchema);
module.exports.ACTIONS = ACTIONS;
