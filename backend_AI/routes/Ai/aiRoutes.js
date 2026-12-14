const express = require('express');
const { verifyTokenOrGuest, isUserOrGuest } = require('../../middleware/auth');
const { rateLimit } = require('../../middleware/rateLimit');
const { getQuota, recordConsent, chat, getHistory } = require('../../controllers/Ai/aiController');

const router = express.Router();

const ownerKey = (req) => (req.user ? `${req.user.role}:${req.user.id}` : req.ip);

router.use(verifyTokenOrGuest, isUserOrGuest);

router.get('/quota', getQuota);
router.post('/consent', recordConsent);
router.get('/history', getHistory);
router.post(
    '/chat',
    rateLimit({ name: 'ai-chat', limit: 10, windowMs: 60 * 1000, keyFn: ownerKey }),
    chat
);

module.exports = router;
