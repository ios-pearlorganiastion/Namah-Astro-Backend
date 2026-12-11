const express = require('express');
const { verifyToken, isAdmin } = require('../../middleware/auth');
const { listGurus, setPartnerKind } = require('../../controllers/admin/adminGuruController');

const router = express.Router();

router.use(verifyToken, isAdmin);

router.get('/', listGurus);
router.patch('/:id/kind', setPartnerKind);

module.exports = router;
