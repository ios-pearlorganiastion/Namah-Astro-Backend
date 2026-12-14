const User = require('../models/User');
const sendPushNotification = require('../utils/notificationService');

const CHANNEL_ID = 'high_importance_channel';
const BATCH_SIZE = 50;
const MIN_LEAD_MS = 10 * 60 * 1000;
const MAX_LEAD_MS = 30 * 24 * 60 * 60 * 1000;
const GRACE_MS = 30 * 60 * 1000;
const REMINDER_LEAD_MS = 15 * 60 * 1000;
const MAX_UPCOMING_PER_PARTNER = 10;
const MAX_SUBSCRIBERS = 20000;

const formatTime = (date) =>
    new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true
    }).format(date);

const sendToUsers = async (userIds, data, notification) => {
    if (!userIds || userIds.length === 0) return 0;
    const users = await User.find({ _id: { $in: userIds }, fcmToken: { $ne: null } })
        .select('fcmToken')
        .lean();
    const tokens = [...new Set(users.map((u) => u.fcmToken).filter(Boolean))];
    let sent = 0;
    for (let i = 0; i < tokens.length; i += BATCH_SIZE) {
        const batch = tokens.slice(i, i + BATCH_SIZE);
        const results = await Promise.allSettled(
            batch.map((token) =>
                sendPushNotification(token, data, { ...notification, channelId: CHANNEL_ID })
            )
        );
        sent += results.filter((r) => r.status === 'fulfilled' && r.value).length;
    }
    return sent;
};

const buildData = (schedule, type) => ({
    type: 'live_schedule',
    event: type,
    scheduleId: schedule._id.toString(),
    sessionId: schedule.sessionId ? schedule.sessionId.toString() : ''
});

const notifyReminder = (schedule, hostName) =>
    sendToUsers(schedule.subscribers, buildData(schedule, 'reminder'), {
        title: 'Live starts soon',
        body: `${hostName || 'Your host'} goes live on "${schedule.topic}" at ${formatTime(schedule.scheduledAt)}`
    });

const notifyLiveNow = (schedule, hostName) =>
    sendToUsers(schedule.subscribers, buildData(schedule, 'live'), {
        title: `${hostName || 'Your host'} is live now`,
        body: schedule.topic
    });

const notifyCancelled = (schedule, hostName) =>
    sendToUsers(schedule.subscribers, buildData(schedule, 'cancelled'), {
        title: 'Live cancelled',
        body: `"${schedule.topic}" by ${hostName || 'the host'} has been cancelled`
    });

const notifyRescheduled = (schedule, hostName) =>
    sendToUsers(schedule.subscribers, buildData(schedule, 'rescheduled'), {
        title: 'Live rescheduled',
        body: `"${schedule.topic}" is now at ${formatTime(schedule.scheduledAt)}`
    });

module.exports = {
    MIN_LEAD_MS,
    MAX_LEAD_MS,
    GRACE_MS,
    REMINDER_LEAD_MS,
    MAX_UPCOMING_PER_PARTNER,
    MAX_SUBSCRIBERS,
    formatTime,
    sendToUsers,
    notifyReminder,
    notifyLiveNow,
    notifyCancelled,
    notifyRescheduled
};
