const express = require('express');
const router = express.Router();
const { verifyToken, isAdmin } = require('../../middleware/auth');
const { getChatUserProfile } = require('../../controllers/admin/chatUserController');

router.get('/:id', verifyToken, isAdmin, getChatUserProfile);

module.exports = router;
