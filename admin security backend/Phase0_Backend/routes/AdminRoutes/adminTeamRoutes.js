const express = require('express');
const { verifyToken, isAdmin, requireAdminRole } = require('../../middleware/auth');
const {
    getMe,
    listAdmins,
    createAdmin,
    updateAdmin,
    listAuditLog
} = require('../../controllers/admin/adminTeamController');

const router = express.Router();

router.get('/me', verifyToken, isAdmin, getMe);
router.get('/', verifyToken, isAdmin, requireAdminRole('super_admin'), listAdmins);
router.post('/', verifyToken, isAdmin, requireAdminRole('super_admin'), createAdmin);
router.patch('/:id', verifyToken, isAdmin, requireAdminRole('super_admin'), updateAdmin);
router.get('/audit-log', verifyToken, isAdmin, requireAdminRole('super_admin'), listAuditLog);

module.exports = router;
