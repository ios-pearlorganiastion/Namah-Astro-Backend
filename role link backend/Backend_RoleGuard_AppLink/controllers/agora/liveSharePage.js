const mongoose = require('mongoose');
const ScheduledLive = require('../../models/Agora/ScheduledLive');

const escapeHtml = (value) =>
    String(value == null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

const safeHttps = (value) => {
    try {
        const url = new URL(String(value));
        return url.protocol === 'https:' ? url.toString() : '';
    } catch (error) {
        return '';
    }
};

const formatFull = (date) =>
    new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        weekday: 'short',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true
    }).format(date) + ' IST';

const STATUS_TEXT = {
    scheduled: 'Upcoming',
    live: 'Live now',
    ended: 'This live has ended',
    missed: 'This live did not take place',
    cancelled: 'This live was cancelled'
};

const render = ({ title, description, image, heading, host, when, statusText, links, canonical }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${escapeHtml(description)}">
${canonical ? `<meta property="og:url" content="${escapeHtml(canonical)}">` : ''}
${image ? `<meta property="og:image" content="${escapeHtml(image)}">` : ''}
<meta name="twitter:card" content="summary">
<meta name="robots" content="noindex">
<style>
body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f7f3fb;color:#1f1b2e;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:16px;box-sizing:border-box}
.card{background:#fff;border-radius:20px;max-width:440px;width:100%;padding:28px;box-shadow:0 8px 30px rgba(75,0,130,.12)}
.badge{display:inline-block;background:#4b0082;color:#fff;border-radius:999px;font-size:12px;font-weight:600;padding:4px 12px}
h1{font-size:22px;margin:14px 0 6px}
.host{color:#5b5470;margin:0 0 16px}
.when{font-weight:600;margin:0 0 16px}
.desc{color:#4a4560;line-height:1.5;margin:0 0 20px}
.btn{display:block;text-align:center;background:#e8b94a;color:#2a1a00;text-decoration:none;font-weight:700;border-radius:12px;padding:13px;margin-top:10px}
body .btn.app{background:#4b0082;color:#fff}
.hint{font-size:13px;color:#7a7390;margin-top:16px;text-align:center}
</style>
</head>
<body>
<main class="card">
<span class="badge">${escapeHtml(statusText)}</span>
<h1>${escapeHtml(heading)}</h1>
<p class="host">${escapeHtml(host)}</p>
${when ? `<p class="when">${escapeHtml(when)}</p>` : ''}
${description ? `<p class="desc">${escapeHtml(description)}</p>` : ''}
${links.map((l) => `<a class="btn${l.primary ? ' app' : ''}" href="${escapeHtml(l.href)}" rel="noopener">${escapeHtml(l.label)}</a>`).join('\n')}
<p class="hint">Open the Namah Astro app and find this live under Upcoming Lives.</p>
</main>
</body>
</html>`;

const send = (res, status, html) => {
    res.status(status);
    res.set({
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src https:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
        'Cache-Control': 'public, max-age=60'
    });
    res.send(html);
};

const storeLinks = () => {
    const links = [];
    const play = safeHttps(process.env.PLAY_STORE_URL);
    const apple = safeHttps(process.env.APP_STORE_URL);
    if (play) links.push({ href: play, label: 'Get it on Google Play' });
    if (apple) links.push({ href: apple, label: 'Download on the App Store' });
    return links;
};

const APP_SCHEME_PATTERN = /^[a-z][a-z0-9+.-]*$/;

const openInAppLink = (req, id) => {
    const scheme = String(process.env.APP_SCHEME || '').trim().toLowerCase();
    if (!APP_SCHEME_PATTERN.test(scheme)) return null;

    const userAgent = String(req.get('user-agent') || '');
    const label = 'Open in Namah Astro app';
    const fallback = safeHttps(process.env.PLAY_STORE_URL);
    const androidPackage = String(process.env.ANDROID_PACKAGE || '').trim();

    if (/android/i.test(userAgent) && /^[A-Za-z0-9_.]+$/.test(androidPackage)) {
        const fallbackPart = fallback ? `;S.browser_fallback_url=${encodeURIComponent(fallback)}` : '';
        return {
            href: `intent://live/${id}#Intent;scheme=${scheme};package=${androidPackage}${fallbackPart};end`,
            label,
            primary: true
        };
    }

    if (/iphone|ipad|ipod/i.test(userAgent)) {
        return { href: `${scheme}://live/${id}`, label, primary: true };
    }

    return null;
};

exports.sharePage = async (req, res) => {
    const notFound = () =>
        send(res, 404, render({
            title: 'Live not found',
            description: '',
            image: '',
            heading: 'Live not found',
            host: 'This link is not valid any more.',
            when: '',
            statusText: 'Not found',
            links: storeLinks(),
            canonical: ''
        }));

    try {
        if (!mongoose.isValidObjectId(req.params.id)) return notFound();
        const doc = await ScheduledLive.findById(req.params.id)
            .populate('partnerId', 'fullName profilePic')
            .lean();
        if (!doc) return notFound();

        const appLink = openInAppLink(req, String(doc._id));
        const host = (doc.partnerId && doc.partnerId.fullName) || 'Namah Astro';
        const description = doc.description || `Join ${host} live on Namah Astro.`;
        send(res, 200, render({
            title: `${doc.topic} | Live on Namah Astro`,
            description,
            image: safeHttps(doc.partnerId && doc.partnerId.profilePic),
            heading: doc.topic,
            host: `with ${host}`,
            when: formatFull(doc.scheduledAt),
            statusText: STATUS_TEXT[doc.status] || 'Live',
            links: appLink ? [appLink, ...storeLinks()] : storeLinks(),
            canonical: process.env.PUBLIC_WEB_URL ? `${process.env.PUBLIC_WEB_URL.replace(/\/+$/, '')}/l/${doc._id}` : ''
        }));
    } catch (error) {
        notFound();
    }
};

exports.escapeHtml = escapeHtml;
