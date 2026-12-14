const mongoose = require('mongoose');

const RETENTION_DAYS = 90;

const aiMessageSchema = new mongoose.Schema(
    {
        ownerType: { type: String, enum: ['user', 'guest'], required: true },
        ownerId: { type: mongoose.Schema.Types.ObjectId, required: true },
        role: { type: String, enum: ['user', 'assistant'], required: true },
        content: { type: String, required: true, maxlength: 4000 },
        source: { type: String, enum: ['llm', 'cache', 'faq', 'safety'], default: 'llm' },
        model: { type: String },
        tokensIn: { type: Number, default: 0 },
        tokensOut: { type: Number, default: 0 },
        costUsd: { type: Number, default: 0 },
        flagged: { type: Boolean, default: false },
        flagReason: { type: String },
        createdAt: { type: Date, default: Date.now, expires: RETENTION_DAYS * 24 * 60 * 60 }
    },
    { versionKey: false }
);

aiMessageSchema.index({ ownerType: 1, ownerId: 1, createdAt: -1 });
aiMessageSchema.index({ flagged: 1, createdAt: -1 });

module.exports = mongoose.model('AiMessage', aiMessageSchema);
