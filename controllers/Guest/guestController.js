const jwt = require('jsonwebtoken');
const GuestSession = require('../../models/Guest/GuestSession');

const DEVICE_ID_PATTERN = /^[A-Za-z0-9_-]{8,128}$/;
const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_AI_FREE_MESSAGES = 2;

const guestLimits = () => ({
    aiFreeMessages: Number(process.env.GUEST_AI_FREE_MESSAGES) || DEFAULT_AI_FREE_MESSAGES
});

const createGuestSession = async (req, res) => {
    try {
        const deviceId = typeof req.body.deviceId === 'string' ? req.body.deviceId.trim() : '';

        if (!DEVICE_ID_PATTERN.test(deviceId)) {
            return res.status(400).json({
                success: false,
                message: 'A valid deviceId is required.'
            });
        }

        const now = Date.now();
        const expiresAt = new Date(now + GuestSession.lifetimeDays * DAY_MS);

        const session = await GuestSession.findOneAndUpdate(
            { deviceId },
            { $set: { lastSeenAt: new Date(now), expiresAt }, $setOnInsert: { deviceId } },
            { upsert: true, returnDocument: 'after' }
        );

        const token = jwt.sign(
            { id: session._id, role: 'guest', deviceId },
            process.env.JWT_SECRET || 'SECRET_KEY_123',
            { expiresIn: `${GuestSession.lifetimeDays}d` }
        );

        return res.status(200).json({
            success: true,
            token,
            data: {
                guestId: session._id,
                expiresAt,
                limits: guestLimits()
            }
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

module.exports = { createGuestSession, DEVICE_ID_PATTERN };
