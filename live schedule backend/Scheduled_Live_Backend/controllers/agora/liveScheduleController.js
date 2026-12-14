const mongoose = require('mongoose');
const ScheduledLive = require('../../models/Agora/ScheduledLive');
const LiveSession = require('../../models/Agora/LiveSession');
const Partner = require('../../models/Partner/Partner');
const {
    MIN_LEAD_MS,
    MAX_LEAD_MS,
    GRACE_MS,
    MAX_UPCOMING_PER_PARTNER,
    MAX_SUBSCRIBERS,
    notifyLiveNow,
    notifyCancelled,
    notifyRescheduled
} = require('../../services/liveScheduleService');

const EARLY_START_MS = 15 * 60 * 1000;
const MAX_LIST = 50;
const PARTNER_FIELDS = 'fullName profilePic specialties averageRating kind';

const isId = (value) => typeof value === 'string' && mongoose.isValidObjectId(value);

const cleanText = (value, max) => {
    if (typeof value !== 'string') return null;
    return value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
};

const baseUrl = (req) => {
    if (process.env.PUBLIC_WEB_URL) return process.env.PUBLIC_WEB_URL.replace(/\/+$/, '');
    const forwarded = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
    const proto = forwarded === 'http' || forwarded === 'https' ? forwarded : req.protocol;
    return `${proto}://${req.get('host')}`;
};

const toPublic = (req, doc, userId) => {
    const partner = doc.partnerId && doc.partnerId._id ? doc.partnerId : null;
    const subscribers = Array.isArray(doc.subscribers) ? doc.subscribers : [];
    return {
        _id: doc._id,
        topic: doc.topic,
        category: doc.category,
        description: doc.description,
        scheduledAt: doc.scheduledAt,
        durationMins: doc.durationMins,
        status: doc.status,
        sessionId: doc.status === 'live' ? doc.sessionId : null,
        subscriberCount: doc.subscriberCount || 0,
        isReminded: userId ? subscribers.some((id) => String(id) === String(userId)) : false,
        shareUrl: `${baseUrl(req)}/l/${doc._id}`,
        partner: partner
            ? {
                  _id: partner._id,
                  fullName: partner.fullName,
                  profilePic: partner.profilePic,
                  specialties: partner.specialties,
                  averageRating: partner.averageRating,
                  kind: partner.kind
              }
            : { _id: doc.partnerId }
    };
};

const parseSchedule = (body, { partial }) => {
    const out = {};
    const errors = [];

    if (!partial || body.topic !== undefined) {
        const topic = cleanText(body.topic, 100);
        if (!topic || topic.length < 3) errors.push('Topic must be 3 to 100 characters');
        else out.topic = topic;
    }
    if (body.category !== undefined) {
        const category = cleanText(body.category, 60);
        if (category === null) errors.push('Invalid category');
        else out.category = category;
    }
    if (body.description !== undefined) {
        const description = cleanText(body.description, 500);
        if (description === null) errors.push('Invalid description');
        else out.description = description;
    }
    if (body.durationMins !== undefined) {
        const mins = Number(body.durationMins);
        if (!Number.isInteger(mins) || mins < 15 || mins > 240) errors.push('Duration must be 15 to 240 minutes');
        else out.durationMins = mins;
    }
    if (!partial || body.scheduledAt !== undefined) {
        const when = typeof body.scheduledAt === 'string' ? new Date(body.scheduledAt) : null;
        if (!when || Number.isNaN(when.getTime())) errors.push('scheduledAt must be a valid date');
        else {
            const lead = when.getTime() - Date.now();
            if (lead < MIN_LEAD_MS) errors.push('Schedule at least 10 minutes from now');
            else if (lead > MAX_LEAD_MS) errors.push('Schedule within the next 30 days');
            else out.scheduledAt = when;
        }
    }
    return { out, errors };
};

const hasOverlap = async (partnerId, start, durationMins, excludeId) => {
    const windowStart = new Date(start.getTime() - 240 * 60 * 1000);
    const windowEnd = new Date(start.getTime() + durationMins * 60 * 1000);
    const query = {
        partnerId,
        status: 'scheduled',
        scheduledAt: { $gt: windowStart, $lt: windowEnd }
    };
    if (excludeId) query._id = { $ne: excludeId };
    const rows = await ScheduledLive.find(query).select('scheduledAt durationMins').lean();
    const end = start.getTime() + durationMins * 60 * 1000;
    return rows.some((row) => {
        const rowStart = row.scheduledAt.getTime();
        const rowEnd = rowStart + (row.durationMins || 60) * 60 * 1000;
        return rowStart < end && start.getTime() < rowEnd;
    });
};

const loadOwned = async (req, res) => {
    const id = req.params.id;
    if (!isId(id)) {
        res.status(400).json({ success: false, message: 'Invalid schedule id' });
        return null;
    }
    const doc = await ScheduledLive.findById(id);
    if (!doc || String(doc.partnerId) !== String(req.user.id)) {
        res.status(404).json({ success: false, message: 'Scheduled live not found' });
        return null;
    }
    return doc;
};

const partnerName = async (partnerId) => {
    const partner = await Partner.findById(partnerId).select('fullName').lean();
    return partner && partner.fullName;
};

exports.createSchedule = async (req, res) => {
    try {
        const partner = await Partner.findById(req.user.id).select('profileApprovalStatus isActive').lean();
        if (!partner || partner.profileApprovalStatus !== 'Approved' || partner.isActive === false) {
            return res.status(403).json({ success: false, message: 'Your profile must be approved to schedule a live' });
        }

        const { out, errors } = parseSchedule(req.body || {}, { partial: false });
        if (errors.length) return res.status(400).json({ success: false, message: errors[0], errors });

        const durationMins = out.durationMins || 60;

        const upcoming = await ScheduledLive.countDocuments({ partnerId: req.user.id, status: 'scheduled' });
        if (upcoming >= MAX_UPCOMING_PER_PARTNER) {
            return res.status(409).json({
                success: false,
                code: 'LIMIT_REACHED',
                message: `You can have at most ${MAX_UPCOMING_PER_PARTNER} upcoming lives`
            });
        }

        if (await hasOverlap(req.user.id, out.scheduledAt, durationMins)) {
            return res.status(409).json({
                success: false,
                code: 'OVERLAP',
                message: 'You already have a live scheduled around that time'
            });
        }

        const doc = await ScheduledLive.create({
            partnerId: req.user.id,
            topic: out.topic,
            category: out.category || '',
            description: out.description || '',
            scheduledAt: out.scheduledAt,
            durationMins
        });

        res.status(201).json({ success: true, data: toPublic(req, doc.toObject ? doc.toObject() : doc) });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Could not schedule live' });
    }
};

exports.getMySchedules = async (req, res) => {
    try {
        const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        const rows = await ScheduledLive.find({
            partnerId: req.user.id,
            $or: [{ status: { $in: ['scheduled', 'live'] } }, { scheduledAt: { $gte: since } }]
        })
            .sort({ scheduledAt: 1 })
            .limit(MAX_LIST)
            .lean();

        res.status(200).json({
            success: true,
            serverTime: new Date().toISOString(),
            data: rows.map((row) => ({ ...toPublic(req, row), sessionId: row.sessionId || null }))
        });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Could not load schedules' });
    }
};

exports.updateSchedule = async (req, res) => {
    try {
        const doc = await loadOwned(req, res);
        if (!doc) return;
        if (doc.status !== 'scheduled') {
            return res.status(409).json({ success: false, message: 'Only upcoming lives can be edited' });
        }

        const body = req.body || {};
        const { out, errors } = parseSchedule(body, { partial: true });
        if (errors.length) return res.status(400).json({ success: false, message: errors[0], errors });

        const durationMins = out.durationMins || doc.durationMins;
        const timeChanged = out.scheduledAt && out.scheduledAt.getTime() !== doc.scheduledAt.getTime();

        if ((timeChanged || out.durationMins) &&
            (await hasOverlap(req.user.id, out.scheduledAt || doc.scheduledAt, durationMins, doc._id))) {
            return res.status(409).json({
                success: false,
                code: 'OVERLAP',
                message: 'You already have a live scheduled around that time'
            });
        }

        Object.assign(doc, out);
        if (timeChanged) doc.reminderSent = false;
        await doc.save();

        if (timeChanged && doc.subscribers.length) {
            notifyRescheduled(doc, await partnerName(doc.partnerId)).catch(() => null);
        }

        res.status(200).json({ success: true, data: toPublic(req, doc.toObject ? doc.toObject() : doc) });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Could not update live' });
    }
};

exports.cancelSchedule = async (req, res) => {
    try {
        const doc = await loadOwned(req, res);
        if (!doc) return;

        const cancelled = await ScheduledLive.findOneAndUpdate(
            { _id: doc._id, status: 'scheduled' },
            { $set: { status: 'cancelled' } },
            { new: true }
        );
        if (!cancelled) {
            return res.status(409).json({ success: false, message: 'Only upcoming lives can be cancelled' });
        }

        if (cancelled.subscribers && cancelled.subscribers.length) {
            notifyCancelled(cancelled, await partnerName(cancelled.partnerId)).catch(() => null);
        }

        res.status(200).json({ success: true, message: 'Live cancelled' });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Could not cancel live' });
    }
};

exports.linkSession = async (req, res) => {
    try {
        const doc = await loadOwned(req, res);
        if (!doc) return;

        const sessionId = req.body && req.body.sessionId;
        if (!isId(sessionId)) {
            return res.status(400).json({ success: false, message: 'sessionId is required' });
        }

        if (doc.status === 'live' && String(doc.sessionId) === sessionId) {
            return res.status(200).json({ success: true, data: toPublic(req, doc.toObject ? doc.toObject() : doc) });
        }
        if (doc.status !== 'scheduled') {
            return res.status(409).json({ success: false, message: 'This live can no longer be started' });
        }
        if (doc.scheduledAt.getTime() - Date.now() > EARLY_START_MS) {
            return res.status(409).json({
                success: false,
                code: 'TOO_EARLY',
                message: 'You can start up to 15 minutes before the scheduled time'
            });
        }

        const session = await LiveSession.findById(sessionId).select('partnerId status').lean();
        if (!session || String(session.partnerId) !== String(req.user.id) || session.status !== 'Active') {
            return res.status(400).json({ success: false, message: 'Live session not found for this partner' });
        }

        const started = await ScheduledLive.findOneAndUpdate(
            { _id: doc._id, status: 'scheduled' },
            { $set: { status: 'live', sessionId, startedAt: new Date() } },
            { new: true }
        );
        if (!started) {
            return res.status(409).json({ success: false, message: 'This live can no longer be started' });
        }

        if (started.subscribers && started.subscribers.length) {
            notifyLiveNow(started, await partnerName(started.partnerId)).catch(() => null);
        }

        res.status(200).json({ success: true, data: toPublic(req, started.toObject ? started.toObject() : started) });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Could not start live' });
    }
};

exports.endSchedule = async (req, res) => {
    try {
        const doc = await loadOwned(req, res);
        if (!doc) return;
        await ScheduledLive.updateOne(
            { _id: doc._id, status: 'live' },
            { $set: { status: 'ended', endedAt: new Date() } }
        );
        res.status(200).json({ success: true, message: 'Live schedule closed' });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Could not close live' });
    }
};

const closeEndedSessions = async (rows) => {
    const withSession = rows.filter((row) => row.status === 'live' && row.sessionId);
    if (!withSession.length) return new Set();
    const sessions = await LiveSession.find({ _id: { $in: withSession.map((r) => r.sessionId) } })
        .select('status')
        .lean();
    const activeIds = new Set(sessions.filter((s) => s.status === 'Active').map((s) => String(s._id)));
    const stale = withSession.filter((row) => !activeIds.has(String(row.sessionId)));
    if (stale.length) {
        await ScheduledLive.updateMany(
            { _id: { $in: stale.map((r) => r._id) }, status: 'live' },
            { $set: { status: 'ended', endedAt: new Date() } }
        );
    }
    return new Set(stale.map((r) => String(r._id)));
};

const isUserRole = (req) => req.user && req.user.role === 'user';

exports.listUpcoming = async (req, res) => {
    try {
        const now = Date.now();
        const query = {
            $or: [
                { status: 'scheduled', scheduledAt: { $gte: new Date(now - GRACE_MS) } },
                { status: 'live' }
            ]
        };
        const { category, partnerId } = req.query;
        if (typeof category === 'string' && category.trim()) {
            query.category = category.trim().slice(0, 60);
        }
        if (typeof partnerId === 'string' && isId(partnerId)) {
            query.partnerId = partnerId;
        }
        let limit = parseInt(req.query.limit, 10);
        if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIST) limit = 20;

        const rows = await ScheduledLive.find(query)
            .populate('partnerId', PARTNER_FIELDS)
            .sort({ scheduledAt: 1 })
            .limit(limit)
            .lean();

        const stale = await closeEndedSessions(rows);
        const userId = isUserRole(req) ? req.user.id : null;
        const data = rows.filter((row) => !stale.has(String(row._id))).map((row) => toPublic(req, row, userId));

        res.status(200).json({ success: true, total: data.length, serverTime: new Date().toISOString(), data });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Could not load upcoming lives' });
    }
};

exports.getUpcomingDetail = async (req, res) => {
    try {
        if (!isId(req.params.id)) {
            return res.status(400).json({ success: false, message: 'Invalid schedule id' });
        }
        const doc = await ScheduledLive.findById(req.params.id).populate('partnerId', PARTNER_FIELDS).lean();
        if (!doc || doc.status === 'cancelled') {
            return res.status(404).json({ success: false, message: 'Scheduled live not found' });
        }
        const userId = isUserRole(req) ? req.user.id : null;
        res.status(200).json({ success: true, data: toPublic(req, doc, userId) });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Could not load live' });
    }
};

exports.remind = async (req, res) => {
    try {
        if (!isId(req.params.id)) {
            return res.status(400).json({ success: false, message: 'Invalid schedule id' });
        }
        const updated = await ScheduledLive.findOneAndUpdate(
            {
                _id: req.params.id,
                status: 'scheduled',
                subscribers: { $ne: req.user.id },
                subscriberCount: { $lt: MAX_SUBSCRIBERS }
            },
            { $addToSet: { subscribers: req.user.id }, $inc: { subscriberCount: 1 } },
            { new: true }
        ).select('subscriberCount');

        if (updated) {
            return res.status(200).json({ success: true, isReminded: true, subscriberCount: updated.subscriberCount });
        }

        const existing = await ScheduledLive.findById(req.params.id).select('status subscribers subscriberCount').lean();
        if (!existing || existing.status !== 'scheduled') {
            return res.status(404).json({ success: false, message: 'This live is no longer upcoming' });
        }
        const already = existing.subscribers.some((id) => String(id) === String(req.user.id));
        if (already) {
            return res.status(200).json({ success: true, isReminded: true, subscriberCount: existing.subscriberCount });
        }
        res.status(409).json({ success: false, message: 'Reminders are full for this live' });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Could not set reminder' });
    }
};

exports.unremind = async (req, res) => {
    try {
        if (!isId(req.params.id)) {
            return res.status(400).json({ success: false, message: 'Invalid schedule id' });
        }
        const updated = await ScheduledLive.findOneAndUpdate(
            { _id: req.params.id, subscribers: req.user.id },
            { $pull: { subscribers: req.user.id }, $inc: { subscriberCount: -1 } },
            { new: true }
        ).select('subscriberCount');
        res.status(200).json({
            success: true,
            isReminded: false,
            subscriberCount: updated ? Math.max(0, updated.subscriberCount) : 0
        });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Could not remove reminder' });
    }
};
