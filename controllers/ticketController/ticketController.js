const mongoose = require('mongoose');
const Ticket = require('../../models/Ticket/Ticket');
const User = require('../../models/User');
const Partner = require('../../models/Partner/Partner');
const sendPushNotification = require('../../utils/notificationService');

const OPEN_STATUSES = ['Pending', 'In Progress'];

const notifyOwner = async (ticket, { statusChanged, responded }) => {
    try {
        const Model = ticket.raisedByModel === 'Partner' ? Partner : User;
        const owner = await Model.findById(ticket.raisedBy).select('fcmToken');
        if (!owner || !owner.fcmToken) return;

        let body;
        if (responded) {
            body = 'Support has replied to your ticket.';
        } else if (statusChanged) {
            body = `Your ticket is now ${ticket.status}.`;
        } else {
            return;
        }

        await sendPushNotification(
            owner.fcmToken,
            { type: 'ticket', ticketId: ticket._id.toString(), status: ticket.status },
            { title: `Ticket: ${ticket.subject}`.slice(0, 80), body, channelId: 'high_importance_channel' }
        );
    } catch (error) {
        console.error('Ticket notification failed:', error.message);
    }
};

exports.createTicket = async (req, res) => {
    try {
        const { subject, description, category, priority } = req.body;

        const userId = req.user?._id || req.user?.id;
        
        if (!userId) {
            return res.status(401).json({
                success: false,
                message: 'User authentication failed'
            });
        }

        const userRole = req.user?.role?.toLowerCase();
        const raisedByModel = userRole === 'partner' ? 'Partner' : 'User';

        let attachments = [];
        if (req.files && req.files.length > 0) {
            attachments = req.files.map(file => file.path);
        }

        const newTicket = new Ticket({
            raisedBy: userId,
            raisedByModel,
            subject,
            description,
            category,
            priority,
            attachments
        });

        await newTicket.save();

        res.status(201).json({
            success: true,
            message: 'Ticket created successfully',
            ticket: newTicket
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

exports.getMyTickets = async (req, res) => {
    try {
        const userId = req.user?._id || req.user?.id;
        const tickets = await Ticket.find({ raisedBy: userId }).sort({ createdAt: -1 });

        res.status(200).json({
            success: true,
            count: tickets.length,
            tickets
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

exports.getTicketById = async (req, res) => {
    try {
        const { id } = req.params;
        const ticket = await Ticket.findById(id).populate('raisedBy', 'fullName name mobile email profilePic');

        if (!ticket) {
            return res.status(404).json({
                success: false,
                message: 'Ticket not found'
            });
        }

        const userId = req.user?._id || req.user?.id;
        if (req.user.role !== 'admin' && ticket.raisedBy._id.toString() !== userId.toString()) {
            return res.status(403).json({
                success: false,
                message: 'Unauthorized access'
            });
        }

        res.status(200).json({
            success: true,
            ticket
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

exports.getAllTicketsAdmin = async (req, res) => {
    try {
        const { status, category, priority, userType } = req.query;
        let filter = {};

        if (status) filter.status = status;
        if (category) filter.category = category;
        if (priority) filter.priority = priority;
        if (userType) filter.raisedByModel = userType;

        const tickets = await Ticket.find(filter)
            .populate('raisedBy', 'fullName name mobile email profilePic')
            .sort({ createdAt: -1 });

        res.status(200).json({
            success: true,
            count: tickets.length,
            tickets
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

exports.updateTicketStatusAdmin = async (req, res) => {
    try {
        const { id } = req.params;
        const { status, adminResponse } = req.body;

        const ticket = await Ticket.findById(id);

        if (!ticket) {
            return res.status(404).json({
                success: false,
                message: 'Ticket not found'
            });
        }

        const previousStatus = ticket.status;
        const previousResponse = ticket.adminResponse;

        if (status) ticket.status = status;
        if (adminResponse !== undefined) ticket.adminResponse = adminResponse;

        if (status === 'Resolved' || status === 'Closed') {
            ticket.resolvedAt = new Date();
        }

        if (!ticket.adminSeenAt) ticket.adminSeenAt = new Date();

        await ticket.save();

        const responded = adminResponse !== undefined
            && String(adminResponse || '').trim() !== ''
            && adminResponse !== previousResponse;
        const statusChanged = !!status && status !== previousStatus;

        await notifyOwner(ticket, { statusChanged, responded });

        res.status(200).json({
            success: true,
            message: 'Ticket updated successfully',
            ticket
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

exports.getTicketSummaryAdmin = async (req, res) => {
    try {
        const newFilter = { adminSeenAt: null, status: 'Pending' };

        const [newCount, openCount, urgentCount, latest] = await Promise.all([
            Ticket.countDocuments(newFilter),
            Ticket.countDocuments({ status: { $in: OPEN_STATUSES } }),
            Ticket.countDocuments({ status: { $in: OPEN_STATUSES }, priority: 'High' }),
            Ticket.find(newFilter)
                .sort({ createdAt: -1 })
                .limit(5)
                .populate('raisedBy', 'fullName name profilePic')
        ]);

        res.status(200).json({
            success: true,
            summary: {
                new: newCount,
                open: openCount,
                urgent: urgentCount,
                latest: latest.map((t) => ({
                    _id: t._id,
                    subject: t.subject,
                    priority: t.priority,
                    category: t.category,
                    raisedByModel: t.raisedByModel,
                    raisedByName: t.raisedBy ? (t.raisedBy.fullName || t.raisedBy.name || null) : null,
                    createdAt: t.createdAt
                }))
            }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

exports.markTicketsSeenAdmin = async (req, res) => {
    try {
        const { ids } = req.body || {};
        const filter = { adminSeenAt: null };

        if (Array.isArray(ids)) {
            const valid = ids.filter((id) => mongoose.Types.ObjectId.isValid(id));
            if (valid.length === 0) {
                return res.status(200).json({ success: true, modified: 0 });
            }
            filter._id = { $in: valid };
        }

        const result = await Ticket.updateMany(filter, { $set: { adminSeenAt: new Date() } });

        res.status(200).json({
            success: true,
            modified: result.modifiedCount ?? result.nModified ?? 0
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};
