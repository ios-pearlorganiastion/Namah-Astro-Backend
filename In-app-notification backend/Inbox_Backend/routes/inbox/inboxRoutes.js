const express = require('express');
const { verifyToken } = require('../../middleware/auth');
const { rateLimit } = require('../../middleware/rateLimit');
const controller = require('../../controllers/Notification/inboxController');

const router = express.Router();
const keyByUser = (req) => (req.user && req.user.id ? String(req.user.id) : req.ip);
const limiter = rateLimit({ name: 'inbox', limit: 240, windowMs: 60 * 1000, keyFn: keyByUser });

router.use(verifyToken, controller.requireRecipient, limiter);
router.get('/', controller.list);
router.get('/unread-count', controller.unreadCount);
router.post('/read-all', controller.markAllRead);
router.post('/:id/read', controller.markRead);
router.delete('/', controller.clearAll);
router.delete('/:id', controller.remove);

module.exports = router;
