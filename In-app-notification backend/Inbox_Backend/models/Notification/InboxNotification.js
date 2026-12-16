const mongoose = require('mongoose');

const inboxNotificationSchema = new mongoose.Schema(
    {
        recipientId: { type: mongoose.Schema.Types.ObjectId, required: true },
        recipientModel: { type: String, enum: ['User', 'Partner', 'Pandit'], required: true },
        title: { type: String, required: true, trim: true, maxlength: 200 },
        body: { type: String, default: '', trim: true, maxlength: 1000 },
        type: { type: String, default: 'general', maxlength: 40 },
        imageUrl: { type: String, default: null },
        data: { type: Map, of: String, default: undefined },
        isRead: { type: Boolean, default: false },
        readAt: { type: Date, default: null }
    },
    { timestamps: { createdAt: true, updatedAt: false } }
);

inboxNotificationSchema.index({ recipientId: 1, _id: -1 });
inboxNotificationSchema.index({ recipientId: 1, isRead: 1 });
inboxNotificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 24 * 60 * 60 });

module.exports =
    mongoose.models.InboxNotification || mongoose.model('InboxNotification', inboxNotificationSchema);
