const express = require('express');
const { verifyToken, isAdmin, requireAdminRole } = require('../../middleware/auth');
const {
    listRules,
    saveRule,
    deactivateRule,
    previewSplit,
    getMode,
    setMode,
    shadowReport,
    listLedger
} = require('../../controllers/admin/commissionEngineController');

const router = express.Router();
const finance = [verifyToken, isAdmin, requireAdminRole('finance')];
const superOnly = [verifyToken, isAdmin, requireAdminRole('super_admin')];

router.get('/rules', ...finance, listRules);
router.post('/rules', ...finance, saveRule);
router.patch('/rules/:id/deactivate', ...finance, deactivateRule);
router.get('/preview', ...finance, previewSplit);
router.get('/mode', ...finance, getMode);
router.put('/mode', ...superOnly, setMode);
router.get('/shadow-report', ...finance, shadowReport);
router.get('/ledger', ...finance, listLedger);

module.exports = router;
