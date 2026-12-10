const express = require('express');
const { createGuestSession } = require('../../controllers/Guest/guestController');
const { rateLimit } = require('../../middleware/rateLimit');

const router = express.Router();

router.post(
    '/session',
    rateLimit({ name: 'guest-session', limit: 30, windowMs: 60 * 60 * 1000 }),
    createGuestSession
);

module.exports = router;
