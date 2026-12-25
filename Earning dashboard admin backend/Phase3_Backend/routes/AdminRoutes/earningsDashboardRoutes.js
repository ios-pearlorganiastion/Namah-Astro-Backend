const express = require('express');
const { verifyToken, isAdmin, requireAdminRole } = require('../../middleware/auth');
const {
    summary,
    timeseries,
    byService,
    byPartner,
    partnerDetail,
    exportCsv
} = require('../../controllers/admin/earningsDashboardController');

const router = express.Router();
const finance = [verifyToken, isAdmin, requireAdminRole('finance')];

router.get('/summary', ...finance, summary);
router.get('/timeseries', ...finance, timeseries);
router.get('/by-service', ...finance, byService);
router.get('/by-partner', ...finance, byPartner);
router.get('/partner/:id', ...finance, partnerDetail);
router.get('/export.csv', ...finance, exportCsv);

module.exports = router;
