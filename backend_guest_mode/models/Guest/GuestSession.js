const mongoose = require('mongoose');

const GUEST_LIFETIME_DAYS = 90;

const guestSessionSchema = new mongoose.Schema(
    {
        deviceId: {
            type: String,
            required: true,
            unique: true,
            trim: true
        },
        lastSeenAt: {
            type: Date,
            default: Date.now
        },
        expiresAt: {
            type: Date,
            required: true,
            index: { expires: 0 }
        }
    },
    { timestamps: true }
);

guestSessionSchema.statics.lifetimeDays = GUEST_LIFETIME_DAYS;

module.exports = mongoose.model('GuestSession', guestSessionSchema);
