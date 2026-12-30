const express = require('express');
const { rateLimit } = require('../middleware/rateLimit');
const {
    openLink,
    resolve,
    assetLinks,
    appleAppSiteAssociation
} = require('../controllers/appLinkController');

const router = express.Router();

router.get('/.well-known/assetlinks.json', assetLinks);
router.get('/.well-known/apple-app-site-association', appleAppSiteAssociation);
router.get('/open/:code', openLink);
router.post(
    '/api/links/resolve',
    rateLimit({ name: 'link-resolve', limit: 30, windowMs: 60 * 1000 }),
    resolve
);

module.exports = router;
