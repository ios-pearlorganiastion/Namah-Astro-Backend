const express = require('express');
const { verifyToken, isAdmin } = require('../../middleware/auth');
const controller = require('../../controllers/admin/adminAstroAiController');

const router = express.Router();

router.use(verifyToken, isAdmin);

router.get('/config', controller.getConfig);
router.put('/config', controller.updateConfig);
router.get('/stats', controller.getStats);
router.post('/horoscope/generate', controller.generateHoroscopes);

module.exports = router;
