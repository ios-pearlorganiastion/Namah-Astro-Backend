const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');

process.env.JWT_SECRET = 'role-guard-test-secret-1234567890';

const root = path.resolve(__dirname, '..');
const abs = (p) => path.join(root, p);

const loadFresh = (modulePath, stubs) => {
    const target = require.resolve(abs(modulePath));
    delete require.cache[target];
    const original = Module._load;
    const resolvedStubs = Object.entries(stubs).map(([p, v]) => [require.resolve(abs(p)), v]);
    Module._load = function (request, parent, isMain) {
        if (request.startsWith('.') && parent) {
            try {
                const key = require.resolve(path.resolve(path.dirname(parent.filename), request));
                const hit = resolvedStubs.find(([p]) => p === key);
                if (hit) return hit[1];
            } catch (e) {}
        }
        return original.call(this, request, parent, isMain);
    };
    try {
        return require(target);
    } finally {
        Module._load = original;
    }
};

const makeRes = () => ({
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
});

const chain = (result) => {
    const c = { select: () => c, lean: async () => result };
    return c;
};

const firebase = { auth: () => ({ verifyIdToken: async () => ({ phone_number: '+915550001111', uid: 'u1' }) }) };

const partnerCtl = ({ partner, pandit }) => loadFresh('controllers/Patner/partnerAuth.js', {
    'models/Partner/Partner': {
        findOne: async () => partner,
        create: async (doc) => ({ _id: 'new', kind: 'astrologer', ...doc })
    },
    'models/Pandit/Pandit': { findOne: () => chain(pandit || null) },
    'models/User.js': {},
    'models/Booking/Booking': {},
    'config/cloudinary': { uploader: {} },
    'config/firebase': firebase
});

const panditCtl = ({ partner, pandit }) => loadFresh('controllers/Pandit/panditAuthController.js', {
    'models/Pandit/Pandit': {
        findOne: async () => pandit || null,
        create: async (doc) => ({ _id: 'pn', ...doc })
    },
    'models/Partner/Partner': { findOne: () => chain(partner || null) },
    'config/cloudinary': { uploader: {} },
    'config/firebase': firebase
});

const doneGuru = () => ({ _id: 'p1', mobile: '+915550001111', role: 'partner', kind: 'guru', isProfileComplete: true, isActive: true, save: async () => {} });

test('a completed guru cannot sign in as astrologer', async () => {
    const { verifyOtp } = partnerCtl({ partner: doneGuru() });
    const res = makeRes();
    await verifyOtp({ body: { idToken: 't', kind: 'astrologer' } }, res);
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.code, 'ROLE_MISMATCH');
    assert.equal(res.body.actualKind, 'guru');
    assert.equal(res.body.token, undefined);
});

test('a completed astrologer cannot sign in as guru', async () => {
    const partner = { ...doneGuru(), kind: 'astrologer' };
    const { verifyOtp } = partnerCtl({ partner });
    const res = makeRes();
    await verifyOtp({ body: { idToken: 't', kind: 'guru' } }, res);
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.actualKind, 'astrologer');
});

test('matching kind signs in and returns kind', async () => {
    const { verifyOtp } = partnerCtl({ partner: doneGuru() });
    const res = makeRes();
    await verifyOtp({ body: { idToken: 't', kind: 'guru' } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data.kind, 'guru');
    assert.ok(res.body.token);
});

test('older app builds that send no kind keep working', async () => {
    const { verifyOtp } = partnerCtl({ partner: doneGuru() });
    const res = makeRes();
    await verifyOtp({ body: { idToken: 't' } }, res);
    assert.equal(res.statusCode, 200);
});

test('incomplete partner can still pick a kind and register', async () => {
    const partner = { ...doneGuru(), isProfileComplete: false, kind: 'astrologer' };
    const { verifyOtp } = partnerCtl({ partner });
    const res = makeRes();
    await verifyOtp({ body: { idToken: 't', kind: 'guru' } }, res);
    assert.equal(res.statusCode, 200);
});

test('a number registered as pandit cannot log in as astrologer or guru', async () => {
    const { verifyOtp } = partnerCtl({ partner: null, pandit: { _id: 'pd' } });
    const res = makeRes();
    await verifyOtp({ body: { idToken: 't', kind: 'guru' } }, res);
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.actualKind, 'pandit');
});

test('a number registered as astrologer or guru cannot log in as pandit', async () => {
    const { verifyOtp } = panditCtl({ partner: { kind: 'guru' } });
    const res = makeRes();
    await verifyOtp({ body: { idToken: 't' } }, res);
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.code, 'ROLE_MISMATCH');
    assert.equal(res.body.actualKind, 'guru');
});

test('pandit login works for a number with no completed partner account', async () => {
    const { verifyOtp } = panditCtl({ partner: null, pandit: null });
    const res = makeRes();
    await verifyOtp({ body: { idToken: 't' } }, res);
    assert.equal(res.statusCode, 200);
    assert.ok(res.body.token);
});

test('existing completed pandit still logs in', async () => {
    const pandit = { _id: 'pd', mobile: '+915550001111', role: 'pandit', isProfileComplete: true };
    const { verifyOtp } = panditCtl({ partner: { kind: 'guru' }, pandit });
    const res = makeRes();
    await verifyOtp({ body: { idToken: 't' } }, res);
    assert.equal(res.statusCode, 200);
});
