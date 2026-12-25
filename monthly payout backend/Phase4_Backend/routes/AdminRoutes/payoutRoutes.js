const express = require('express');
const { verifyToken, isAdmin, requireAdminRole } = require('../../middleware/auth');
const c = require('../../controllers/admin/payoutController');

const router = express.Router();
const finance = [verifyToken, isAdmin, requireAdminRole('finance')];
const superOnly = [verifyToken, isAdmin, requireAdminRole('super_admin')];

router.get('/overview', ...finance, c.overview);
router.get('/settings', ...finance, c.getSettings);
router.put('/settings', ...superOnly, c.updateSettings);
router.get('/runs', ...finance, c.listRuns);
router.post('/runs', ...finance, c.createRun);
router.get('/runs/:id', ...finance, c.getRun);
router.patch('/runs/:id/items/:itemId', ...finance, c.toggleItem);
router.post('/runs/:id/approve', ...finance, c.approveRun);
router.post('/runs/:id/cancel', ...finance, c.cancelRun);
router.post('/runs/:id/results', ...finance, c.recordResults);
router.get('/runs/:id/export.csv', ...finance, c.exportBankCsv);
router.get('/tax/:partnerId', ...finance, c.getTaxProfile);
router.put('/tax/:partnerId', ...finance, c.saveTaxProfile);

module.exports = router;
