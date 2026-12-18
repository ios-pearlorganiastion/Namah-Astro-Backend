const express = require('express');
const router = express.Router();
const upload = require('../../middleware/upload');
const { verifyToken, isAdmin } = require('../../middleware/auth');
const {
    createTicket,
    getMyTickets,
    getTicketById,
    getAllTicketsAdmin,
    updateTicketStatusAdmin,
    getTicketSummaryAdmin,
    markTicketsSeenAdmin
} = require('../../controllers/ticketController/ticketController');

router.post(
    '/create',
    verifyToken,
    upload.array('attachments', 5),
    createTicket
);

router.get(
    '/my-tickets',
    verifyToken,
    getMyTickets
);

router.get(
    '/:id',
    verifyToken,
    getTicketById
);

router.get(
    '/admin/all',
    verifyToken,
    isAdmin,
    getAllTicketsAdmin
);

router.put(
    '/admin/update/:id',
    verifyToken,
    isAdmin,
    updateTicketStatusAdmin
);

router.get(
    '/admin/summary',
    verifyToken,
    isAdmin,
    getTicketSummaryAdmin
);

router.post(
    '/admin/seen',
    verifyToken,
    isAdmin,
    markTicketsSeenAdmin
);

module.exports = router;