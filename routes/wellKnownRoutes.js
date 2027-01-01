const express = require('express');

const router = express.Router();

const splitList = (value) =>
    String(value || '')
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);

const ANDROID_PACKAGE_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)+$/;
const SHA256_FINGERPRINT_PATTERN = /^(?:[A-Fa-f0-9]{2}:){31}[A-Fa-f0-9]{2}$/;

router.get('/assetlinks.json', (req, res) => {
    const packageName = String(process.env.ANDROID_PACKAGE || process.env.ANDROID_PACKAGE_NAME || '').trim();
    const fingerprints = splitList(process.env.ANDROID_SHA256 || process.env.ANDROID_SHA256_CERT_FINGERPRINTS);
    if (!ANDROID_PACKAGE_PATTERN.test(packageName) ||
        fingerprints.length === 0 ||
        fingerprints.some((fingerprint) => !SHA256_FINGERPRINT_PATTERN.test(fingerprint))) {
        return res.status(404).json({ success: false });
    }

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
