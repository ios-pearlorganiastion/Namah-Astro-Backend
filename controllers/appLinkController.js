const { createLink, resolveLink, CODE_PATTERN } = require('../services/appLinkService');

const androidPackage = () => process.env.ANDROID_PACKAGE_NAME || 'com.astroshriyam.namah';

const playStoreUrl = () => process.env.APP_PLAY_STORE_URL ||
    `https://play.google.com/store/apps/details?id=${androidPackage()}`;

const websiteUrl = () => process.env.APP_WEBSITE_URL || 'https://namahastro.com';

const openLink = (req, res) => {
    const { code } = req.params;
    const agent = String(req.get('user-agent') || '');

    if (/android/i.test(agent)) {
        const url = new URL(playStoreUrl());
        if (CODE_PATTERN.test(code)) url.searchParams.set('referrer', `link_code=${code}`);
        return res.redirect(302, url.toString());
    }
    if (/iphone|ipad|ipod/i.test(agent) && process.env.APP_STORE_URL) {
        return res.redirect(302, process.env.APP_STORE_URL);
    }
    return res.redirect(302, websiteUrl());
};

const resolve = async (req, res) => {
    try {
        const result = await resolveLink(req.body?.code, { needsSession: Boolean(req.body?.needsSession) });
        if (!result) {
            return res.status(404).json({ success: false, message: 'This link has expired or is not valid.' });
        }
        return res.status(200).json({ success: true, data: result });
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Could not open this link.' });
    }
};

const MAX_BULK = 500;

const createCrmLink = async (req, res) => {
    try {
        const { phone, phones, target, autoLogin, ttlHours, source } = req.body || {};
        const options = {
            target,
            autoLogin: autoLogin !== false,
            ttlHours: Number(ttlHours) || null,
            source: source || 'crm'
        };

        if (Array.isArray(phones)) {
            if (!phones.length || phones.length > MAX_BULK) {
                return res.status(400).json({ success: false, message: `phones must contain 1 to ${MAX_BULK} numbers` });
            }
            const links = [];
            for (const number of phones) {
                const link = await createLink({ ...options, phone: number });
                links.push({ phone: number, code: link.code, url: link.url });
            }
            return res.status(201).json({ success: true, data: links });
        }

        if (!phone) {
            return res.status(400).json({ success: false, message: 'phone or phones is required' });
        }
        const link = await createLink({ ...options, phone });
        return res.status(201).json({ success: true, data: link });
    } catch (error) {
        return res.status(error.status || 500).json({ success: false, message: error.message });
    }
};

const assetLinks = (req, res) => {
    const fingerprints = String(process.env.ANDROID_SHA256_CERT_FINGERPRINTS || '')
        .split(',').map((value) => value.trim()).filter(Boolean);
    res.json([{
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
            namespace: 'android_app',
            package_name: androidPackage(),
            sha256_cert_fingerprints: fingerprints
        }
    }]);
};

const appleAppSiteAssociation = (req, res) => {
    const appId = process.env.IOS_APP_ID;
    res.type('application/json').json({
        applinks: {
            apps: [],
            details: appId ? [{ appID: appId, paths: ['/open/*', '/l/*'] }] : []
        }
    });
};

module.exports = { openLink, resolve, createCrmLink, assetLinks, appleAppSiteAssociation };
