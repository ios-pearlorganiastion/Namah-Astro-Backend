const express = require('express');
const { verifyTokenOrGuest, isUserOrGuest } = require('../../middleware/auth');
const { getGurus, getGuruById } = require('../../controllers/User/guruController');

const router = express.Router();

router.get('/', verifyTokenOrGuest, isUserOrGuest, getGurus);
router.get('/:id', verifyTokenOrGuest, isUserOrGuest, getGuruById);

module.exports = router;
