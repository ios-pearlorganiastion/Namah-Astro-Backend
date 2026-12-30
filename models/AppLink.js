const mongoose = require('mongoose');

const appLinkSchema = new mongoose.Schema({
    code: { type: String, required: true, unique: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    phone: { type: String, default: null },
    target: {
        type: { type: String, required: true },
        id: { type: String, default: null }
    },
    source: { type: String, default: 'whatsapp' },
    autoLogin: { type: Boolean, default: false },
    loginUsedAt: { type: Date, default: null },
    opens: { type: Number, default: 0 },
    lastOpenedAt: { type: Date, default: null },
    expiresAt: { type: Date, required: true },
    purgeAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } }
}, { timestamps: true });

module.exports = mongoose.models.AppLink || mongoose.model('AppLink', appLinkSchema);
