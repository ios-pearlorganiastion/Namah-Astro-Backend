const mongoose = require('mongoose');

const scheduledLiveSchema = new mongoose.Schema(
    {
        partnerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Partner', required: true, index: true },
        topic: { type: String, required: true, trim: true, maxlength: 100 },
        category: { type: String, trim: true, maxlength: 60, default: '' },
        description: { type: String, trim: true, maxlength: 500, default: '' },
        scheduledAt: { type: Date, required: true, index: true },
        durationMins: { type: Number, min: 15, max: 240, default: 60 },
        status: {
            type: String,
            enum: ['scheduled', 'live', 'ended', 'cancelled', 'missed'],
            default: 'scheduled',
            index: true
        },
        sessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'LiveSession', default: null },
        subscribers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
        subscriberCount: { type: Number, default: 0 },
        reminderSent: { type: Boolean, default: false },
        startedAt: { type: Date, default: null },
        endedAt: { type: Date, default: null }
    },
    { timestamps: true }
);

scheduledLiveSchema.index({ status: 1, scheduledAt: 1 });

module.exports = mongoose.models.ScheduledLive || mongoose.model('ScheduledLive', scheduledLiveSchema);
