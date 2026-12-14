const express = require('express');
const { verifyToken, isAdmin } = require('../../middleware/auth');
const {
    getConfig,
    updateConfig,
    getUsageSummary,
    getFlagged
} = require('../../controllers/admin/adminAiController');

const router = express.Router();

router.use(verifyToken, isAdmin);

router.get('/config', getConfig);
router.put('/config', updateConfig);
router.get('/usage', getUsageSummary);
router.get('/flagged', getFlagged);

module.exports = router;
