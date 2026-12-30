const express = require('express');
const { rateLimit } = require('../middleware/rateLimit');
const { openLink, resolve } = require('../controllers/appLinkController');

const router = express.Router();

// /.well-known/assetlinks.json and /.well-known/apple-app-site-association
// are served by routes/wellKnownRoutes.js (covering both /l/* and /open/*).
router.get('/open/:code', openLink);
router.post(
    '/api/links/resolve',
    rateLimit({ name: 'link-resolve', limit: 30, windowMs: 60 * 1000 }),
    resolve
);

module.exports = router;
