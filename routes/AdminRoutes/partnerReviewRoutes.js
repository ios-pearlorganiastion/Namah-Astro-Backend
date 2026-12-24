const express = require('express');
const { verifyToken, isAdmin } = require('../../middleware/auth');
const {
    listProfileChanges,
    reviewProfileChange,
    integrityReport
} = require('../../controllers/admin/partnerReviewController');

const router = express.Router();

router.get('/changes', verifyToken, isAdmin, listProfileChanges);
router.post('/changes/:id/decision', verifyToken, isAdmin, reviewProfileChange);
router.get('/integrity', verifyToken, isAdmin, integrityReport);

module.exports = router;
