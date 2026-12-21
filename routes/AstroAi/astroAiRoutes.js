const express = require('express');
const { verifyToken, verifyTokenOrGuest, isUser, isUserOrGuest } = require('../../middleware/auth');
const { rateLimit } = require('../../middleware/rateLimit');
const controller = require('../../controllers/AstroAi/astroAiController');

const router = express.Router();

const ownerKey = (req) => (req.user ? `${req.user.role}:${req.user.id}` : req.ip);

router.get(
    '/horoscope',
    verifyTokenOrGuest,
    isUserOrGuest,
    rateLimit({ name: 'astro-horoscope', limit: 60, windowMs: 60 * 1000, keyFn: ownerKey }),
    controller.getAllHoroscopes
);
router.get(
    '/horoscope/:sign',
    verifyTokenOrGuest,
    isUserOrGuest,
    rateLimit({ name: 'astro-horoscope', limit: 60, windowMs: 60 * 1000, keyFn: ownerKey }),
    controller.getHoroscope
);

router.get('/quota', verifyToken, isUser, controller.getQuota);
router.get('/suggestions', verifyToken, isUser, controller.getSuggestions);
router.post(
    '/kundli-reading',
    verifyToken,
    isUser,
    rateLimit({ name: 'astro-kundli', limit: 6, windowMs: 60 * 1000, keyFn: ownerKey }),
    controller.kundliReading
);
router.post(
    '/ask',
    verifyToken,
    isUser,
    rateLimit({ name: 'astro-ask', limit: 6, windowMs: 60 * 1000, keyFn: ownerKey }),
    controller.ask
);

module.exports = router;
