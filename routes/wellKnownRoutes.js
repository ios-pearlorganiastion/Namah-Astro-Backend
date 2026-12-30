const express = require('express');

const router = express.Router();

const splitList = (value) =>
    String(value || '')
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);

router.get('/assetlinks.json', (req, res) => {
    const packageName = String(process.env.ANDROID_PACKAGE || process.env.ANDROID_PACKAGE_NAME || '').trim();
    const fingerprints = splitList(process.env.ANDROID_SHA256 || process.env.ANDROID_SHA256_CERT_FINGERPRINTS);
    if (!packageName || fingerprints.length === 0) return res.status(404).json({ success: false });

    res.set('Cache-Control', 'public, max-age=3600');
    return res.json([
        {
            relation: ['delegate_permission/common.handle_all_urls'],
            target: {
                namespace: 'android_app',
                package_name: packageName,
                sha256_cert_fingerprints: fingerprints
            }
        }
    ]);
});

router.get('/apple-app-site-association', (req, res) => {
    const appId = String(process.env.IOS_APP_ID || '').trim();
    if (!appId) return res.status(404).json({ success: false });

    res.set('Cache-Control', 'public, max-age=3600');
    res.type('application/json');
    return res.send(JSON.stringify({
        applinks: {
            apps: [],
            details: [{ appID: appId, paths: ['/l/*', '/open/*'] }]
        }
    }));
});

module.exports = router;
