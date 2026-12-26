const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');

const stubModule = (relativePath, exports) => {
    const resolved = require.resolve(relativePath);
    require.cache[resolved] = { id: resolved, filename: resolved, loaded: true, exports };
};

const LIVE_ID = '65f0000000000000000000a1';

stubModule('../models/Agora/ScheduledLive', {
    findById: () => ({
        populate: () => ({
            lean: async () => ({
                _id: LIVE_ID,
                topic: 'Navratri Special',
                description: '',
                status: 'scheduled',
                scheduledAt: new Date('2027-01-05T10:00:00Z'),
                partnerId: { fullName: 'Guru Ji', profilePic: '' }
            })
        })
    })
});

const { sharePage } = require('../controllers/agora/liveSharePage');
const wellKnown = require('../routes/wellKnownRoutes');

const app = express();
app.get('/l/:id', sharePage);
app.use('/.well-known', wellKnown);

let server;
let base;
test.before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => server.close());

const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/120';
const IOS_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/605';

const withEnv = async (vars, fn) => {
    const saved = {};
    Object.keys(vars).forEach((key) => {
        saved[key] = process.env[key];
        if (vars[key] === undefined) delete process.env[key];
        else process.env[key] = vars[key];
    });
    try {
        return await fn();
    } finally {
        Object.keys(saved).forEach((key) => {
            if (saved[key] === undefined) delete process.env[key];
            else process.env[key] = saved[key];
        });
    }
};

const page = async (ua) => (await fetch(`${base}/l/${LIVE_ID}`, { headers: { 'user-agent': ua } })).text();

test('android visitors get an intent link into the app', async () => {
    await withEnv({ APP_SCHEME: 'namahastro', ANDROID_PACKAGE: 'com.namah.astro', PLAY_STORE_URL: 'https://play.google.com/store/apps/details?id=com.namah.astro' }, async () => {
        const html = await page(ANDROID_UA);
        assert.match(html, /intent:\/\/live\/65f0000000000000000000a1#Intent;scheme=namahastro;package=com\.namah\.astro;S\.browser_fallback_url=/);
        assert.match(html, /Open in Namah Astro app/);
    });
});

test('iphone visitors get the custom scheme link', async () => {
    await withEnv({ APP_SCHEME: 'namahastro' }, async () => {
        const html = await page(IOS_UA);
        assert.match(html, /href="namahastro:\/\/live\/65f0000000000000000000a1"/);
    });
});

test('no open-in-app button when the scheme is not configured or invalid', async () => {
    await withEnv({ APP_SCHEME: undefined }, async () => {
        assert.doesNotMatch(await page(ANDROID_UA), /Open in Namah Astro app/);
    });
    await withEnv({ APP_SCHEME: 'javascript:alert(1)//', ANDROID_PACKAGE: 'com.namah.astro' }, async () => {
        const html = await page(ANDROID_UA);
        assert.doesNotMatch(html, /Open in Namah Astro app/);
        assert.doesNotMatch(html, /javascript:/);
    });
});

test('android package with unsafe characters is ignored', async () => {
    await withEnv({ APP_SCHEME: 'namahastro', ANDROID_PACKAGE: 'com.x;end;S.evil=1' }, async () => {
        assert.doesNotMatch(await page(ANDROID_UA), /intent:/);
    });
});

test('assetlinks and apple association are served only when configured', async () => {
    await withEnv({ ANDROID_PACKAGE: undefined, ANDROID_SHA256: undefined, IOS_APP_ID: undefined }, async () => {
        assert.equal((await fetch(`${base}/.well-known/assetlinks.json`)).status, 404);
        assert.equal((await fetch(`${base}/.well-known/apple-app-site-association`)).status, 404);
    });
    await withEnv({ ANDROID_PACKAGE: 'com.namah.astro', ANDROID_SHA256: 'AA:BB, CC:DD', IOS_APP_ID: 'TEAM123.com.namah.astro' }, async () => {
        const links = await (await fetch(`${base}/.well-known/assetlinks.json`)).json();
        assert.equal(links[0].target.package_name, 'com.namah.astro');
        assert.deepEqual(links[0].target.sha256_cert_fingerprints, ['AA:BB', 'CC:DD']);
        const aasa = await (await fetch(`${base}/.well-known/apple-app-site-association`)).json();
        assert.equal(aasa.applinks.details[0].appID, 'TEAM123.com.namah.astro');
    });
});
