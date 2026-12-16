const mongoose = require('mongoose');
const InboxNotification = require('../../models/Notification/InboxNotification');

const ROLE_TO_MODEL = { user: 'User', partner: 'Partner', pandit: 'Pandit' };
const MAX_LIMIT = 50;

const isId = (value) => typeof value === 'string' && mongoose.isValidObjectId(value);

const requireRecipient = (req, res, next) => {
    const model = req.user && ROLE_TO_MODEL[req.user.role];
    if (!model || !isId(String(req.user.id))) {
        return res.status(403).json({ success: false, message: 'Notifications are not available for this account' });
    }
    req.inboxModel = model;
    next();
};

const scope = (req) => ({ recipientId: req.user.id, recipientModel: req.inboxModel });

const toPublic = (doc) => ({
    _id: doc._id,
    title: doc.title,
    body: doc.body,
    type: doc.type,
    imageUrl: doc.imageUrl || null,
    data: doc.data instanceof Map ? Object.fromEntries(doc.data) : doc.data || {},
    isRead: !!doc.isRead,
    createdAt: doc.createdAt
});

const list = async (req, res) => {
    try {
        let limit = parseInt(req.query.limit, 10);
        if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) limit = 20;

        const query = scope(req);
        if (typeof req.query.before === 'string' && req.query.before) {
            if (!isId(req.query.before)) {
                return res.status(400).json({ success: false, message: 'Invalid cursor' });
            }
            query._id = { $lt: req.query.before };
        }

        const [rows, unreadCount] = await Promise.all([
            InboxNotification.find(query).sort({ _id: -1 }).limit(limit + 1).lean(),
            InboxNotification.countDocuments({ ...scope(req), isRead: false })
        ]);

        const hasMore = rows.length > limit;
        const page = hasMore ? rows.slice(0, limit) : rows;

        res.status(200).json({
            success: true,
            unreadCount,
            nextCursor: hasMore ? String(page[page.length - 1]._id) : null,
            data: page.map(toPublic)
        });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Could not load notifications' });
    }
};

const unreadCount = async (req, res) => {
    try {
        const count = await InboxNotification.countDocuments({ ...scope(req), isRead: false });
        res.status(200).json({ success: true, unreadCount: count });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Could not load unread count' });
    }
};

const markRead = async (req, res) => {
    try {
        if (!isId(req.params.id)) {
            return res.status(400).json({ success: false, message: 'Invalid notification id' });
        }
        await InboxNotification.updateOne(
            { _id: req.params.id, ...scope(req), isRead: false },
            { $set: { isRead: true, readAt: new Date() } }
        );
        const count = await InboxNotification.countDocuments({ ...scope(req), isRead: false });
        res.status(200).json({ success: true, unreadCount: count });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Could not update notification' });
    }
};

const markAllRead = async (req, res) => {
    try {
        await InboxNotification.updateMany(
            { ...scope(req), isRead: false },
            { $set: { isRead: true, readAt: new Date() } }
        );
        res.status(200).json({ success: true, unreadCount: 0 });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Could not update notifications' });
    }
};

const remove = async (req, res) => {
    try {
        if (!isId(req.params.id)) {
            return res.status(400).json({ success: false, message: 'Invalid notification id' });
        }
        await InboxNotification.deleteOne({ _id: req.params.id, ...scope(req) });
        const count = await InboxNotification.countDocuments({ ...scope(req), isRead: false });
        res.status(200).json({ success: true, unreadCount: count });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Could not delete notification' });
    }
};

const clearAll = async (req, res) => {
    try {
        await InboxNotification.deleteMany(scope(req));
        res.status(200).json({ success: true, unreadCount: 0 });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Could not clear notifications' });
    }
};

module.exports = { requireRecipient, list, unreadCount, markRead, markAllRead, remove, clearAll };
