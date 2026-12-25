const express = require('express');
const { verifyToken, isPartner } = require('../../middleware/auth');
const { getMyPayouts } = require('../../controllers/Patner/partnerPayoutController');

const router = express.Router();

router.get('/', verifyToken, isPartner, getMyPayouts);

module.exports = router;
