const ScheduledLive = require('../models/Agora/ScheduledLive');
const Partner = require('../models/Partner/Partner');
const { GRACE_MS, REMINDER_LEAD_MS, notifyReminder } = require('./liveScheduleService');

const TICK_MS = 60 * 1000;
let timer = null;

const runReminders = async () => {
    const now = new Date();
    const due = await ScheduledLive.find({
        status: 'scheduled',
        reminderSent: false,
        scheduledAt: { $gt: now, $lte: new Date(now.getTime() + REMINDER_LEAD_MS) }
    })
        .select('_id')
        .limit(50)
        .lean();

    for (const row of due) {
        const claimed = await ScheduledLive.findOneAndUpdate(
            { _id: row._id, status: 'scheduled', reminderSent: false },
            { $set: { reminderSent: true } },
            { new: true }
        ).lean();
        if (!claimed) continue;
        const partner = await Partner.findById(claimed.partnerId).select('fullName').lean();
        await notifyReminder(claimed, partner && partner.fullName);
    }
};

const runMissed = async () => {
    await ScheduledLive.updateMany(
        { status: 'scheduled', scheduledAt: { $lt: new Date(Date.now() - GRACE_MS) } },
        { $set: { status: 'missed' } }
    );
};

const tick = async () => {
    try {
        await runReminders();
        await runMissed();
    } catch (error) {
        console.error('Live schedule job error:', error.message);
    }
};

const start = () => {
    if (timer) return timer;
    timer = setInterval(tick, TICK_MS);
    if (timer.unref) timer.unref();
    return timer;
};

module.exports = { start, tick, runReminders, runMissed };
