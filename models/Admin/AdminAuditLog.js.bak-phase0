const mongoose = require('mongoose');

const adminAuditLogSchema = new mongoose.Schema({
    adminId: {
        type: String,
        required: true,
        index: true
    },
    action: {
        type: String,
        required: true,
        enum: ['view_chat_user', 'reveal_contact']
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
    ip: {
        type: String,
        default: null
    }
}, { timestamps: { createdAt: true, updatedAt: false } });

adminAuditLogSchema.index({ createdAt: -1 });

module.exports = mongoose.model('AdminAuditLog', adminAuditLogSchema);
