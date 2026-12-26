const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'phase0-test-secret-value-1234567890';

const root = path.resolve(__dirname, '..');
const abs = (p) => path.join(root, p);

const loadFresh = (modulePath, stubs) => {
    const target = require.resolve(abs(modulePath));
    delete require.cache[target];
    const original = Module._load;
    Module._load = function (request, parent, isMain) {
        let key = request;
        if (request.startsWith('.') && parent) {
            try {
                key = require.resolve(path.resolve(path.dirname(parent.filename), request));
            } catch (error) {
                key = request;
            }
        }
        for (const [stubPath, value] of Object.entries(stubs)) {
            const resolved = stubPath.startsWith('.') || stubPath.includes('/') && !stubPath.startsWith('firebase')
                ? (() => { try { return require.resolve(abs(stubPath)); } catch (e) { return stubPath; } })()
                : stubPath;
            if (key === resolved || request === stubPath) return value;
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
    const c = { select: () => c, lean: async () => result, then: (resolve) => resolve(result) };
    return c;
};

const firebaseStub = (claims) => ({
    auth: () => ({ verifyIdToken: async () => claims })
});

const withEnv = async (vars, fn) => {
    const saved = {};
    for (const key of Object.keys(vars)) {
        saved[key] = process.env[key];
        if (vars[key] === undefined) delete process.env[key];
        else process.env[key] = vars[key];
    }
    try {
        return await fn();
    } finally {
        for (const key of Object.keys(saved)) {
            if (saved[key] === undefined) delete process.env[key];
            else process.env[key] = saved[key];
        }
    }
};

const partnerAuthStubs = (Partner, claims) => ({
    'models/Partner/Partner': Partner,
    'models/Pandit/Pandit': { findOne: () => chain(null) },
    'models/User': {},
    'models/Booking/Booking': {},
    'config/cloudinary': { uploader: {} },
    'config/firebase': firebaseStub(claims || { phone_number: '+911111111111', uid: 'uid-1' })
});

test('partner login without a Firebase token is rejected and touches nothing', async () => {
    let touched = false;
    const Partner = { findOne: async () => { touched = true; return null; }, create: async () => { touched = true; } };
    const { verifyOtp } = loadFresh('controllers/Patner/partnerAuth.js', partnerAuthStubs(Partner));
    const res = makeRes();
    await verifyOtp({ body: { mobile: '+919999999999', role: 'admin' } }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(touched, false);
});

test('partner token role is always partner and body role is ignored', async () => {
    const partner = { _id: 'p1', mobile: '+911111111111', role: 'admin', isActive: true, save: async () => {} };
    const Partner = { findOne: async () => partner };
    const { verifyOtp } = loadFresh('controllers/Patner/partnerAuth.js', partnerAuthStubs(Partner));
    const res = makeRes();
    await verifyOtp({ body: { idToken: 'tok', role: 'superuser' } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(jwt.decode(res.body.token).role, 'partner');
    assert.equal(partner.role, 'admin');
});

test('new partners are created with role partner even if the body asks for admin', async () => {
    let created = null;
    const Partner = { findOne: async () => null, create: async (doc) => { created = doc; return { _id: 'p2', ...doc }; } };
    const { verifyOtp } = loadFresh('controllers/Patner/partnerAuth.js', partnerAuthStubs(Partner));
    const res = makeRes();
    await verifyOtp({ body: { idToken: 'tok', role: 'admin' } }, res);
    assert.equal(created.role, 'partner');
});

test('mobile-only login works only when DEV_LOGIN_ENABLED is on outside production', async () => {
    const partner = { _id: 'p1', mobile: '+912222222222', role: 'partner', isActive: true, save: async () => {} };
    const Partner = { findOne: async () => partner };
    const { verifyOtp } = loadFresh('controllers/Patner/partnerAuth.js', partnerAuthStubs(Partner));

    await withEnv({ DEV_LOGIN_ENABLED: 'true', NODE_ENV: 'development' }, async () => {
        const res = makeRes();
        await verifyOtp({ body: { mobile: '+912222222222' } }, res);
        assert.equal(res.statusCode, 200);
    });
    await withEnv({ DEV_LOGIN_ENABLED: 'true', NODE_ENV: 'production' }, async () => {
        const res = makeRes();
        await verifyOtp({ body: { mobile: '+912222222222' } }, res);
        assert.equal(res.statusCode, 400);
    });
    await withEnv({ DEV_LOGIN_ENABLED: undefined, NODE_ENV: 'development' }, async () => {
        const res = makeRes();
        await verifyOtp({ body: { mobile: '+912222222222' } }, res);
        assert.equal(res.statusCode, 400);
    });
});

test('user and pandit logins reject mobile-only requests', async () => {
    let touched = false;
    const User = { findOne: async () => { touched = true; return null; }, create: async () => { touched = true; } };
    const Pandit = { findOne: async () => { touched = true; return null; }, create: async () => { touched = true; } };
    const userCtl = loadFresh('controllers/User/userAuth.js', {
        'models/User': User,
        'config/firebase': firebaseStub({}),
        'config/cloudinary': { uploader: {} }
    });
    const res1 = makeRes();
    await userCtl.verifyOTP({ body: { mobile: '+913333333333' } }, res1);
    assert.equal(res1.statusCode, 400);

    const panditCtl = loadFresh('controllers/Pandit/panditAuthController.js', {
        'models/Pandit/Pandit': Pandit,
        'models/Partner/Partner': {},
        'config/firebase': firebaseStub({}),
        'config/cloudinary': { uploader: {} }
    });
    const res2 = makeRes();
    await panditCtl.verifyOtp({ body: { mobile: '+913333333333' } }, res2);
    assert.equal(res2.statusCode, 400);
    assert.equal(touched, false);
});

const adminAuthStubs = (User, auditCalls) => ({
    'models/User.js': User,
    'models/User': User,
    'models/Partner/Partner': {},
    'models/Pandit/Pandit': {},
    'config/cloudinary': { uploader: {} },
    'config/firebase': firebaseStub({ phone_number: '+914444444444', uid: 'a-uid' }),
    'utils/notificationService': async () => {},
    'services/auditService': { logAdminAction: async (req, entry) => { if (auditCalls) auditCalls.push(entry); } }
});

test('admin login no longer creates admins automatically', async () => {
    let created = false;
    const User = { findOne: async () => null, create: async () => { created = true; }, countDocuments: async () => 0 };
    const { verifyOtp } = loadFresh('controllers/admin/adminAuth.js', adminAuthStubs(User));
    const res = makeRes();
    await verifyOtp({ body: { idToken: 'tok' } }, res);
    assert.equal(res.statusCode, 403);
    assert.equal(created, false);
});

test('admin login rejects mobile-only requests and inactive admins', async () => {
    const User = { findOne: async () => ({ _id: 'a1', role: 'admin', isActive: false, mobile: '+914444444444' }) };
    const { verifyOtp } = loadFresh('controllers/admin/adminAuth.js', adminAuthStubs(User));

    const res1 = makeRes();
    await verifyOtp({ body: { mobile: '+914444444444' } }, res1);
    assert.equal(res1.statusCode, 400);

    const res2 = makeRes();
    await verifyOtp({ body: { idToken: 'tok' } }, res2);
    assert.equal(res2.statusCode, 403);
});

test('existing admin logs in, gets a default super_admin role and an audit entry', async () => {
    const audits = [];
    const admin = { _id: 'a1', role: 'admin', isActive: true, mobile: '+914444444444', name: 'Boss', save: async () => {} };
    const User = { findOne: async () => admin };
    const { verifyOtp } = loadFresh('controllers/admin/adminAuth.js', adminAuthStubs(User, audits));
    const res = makeRes();
    await verifyOtp({ body: { idToken: 'tok' }, ip: '1.2.3.4' }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.admin.adminRole, 'super_admin');
    const decoded = jwt.verify(res.body.token, process.env.JWT_SECRET);
    assert.equal(decoded.role, 'admin');
    assert.ok(decoded.exp - decoded.iat <= 12 * 3600);
    assert.equal(audits[0].action, 'admin_login');
});

test('approving a partner records who, when and keeps a history', async () => {
    const audits = [];
    const partner = {
        _id: 'p1',
        profileApprovalStatus: 'Pending',
        approvalHistory: [],
        save: async () => {}
    };
    const User = {};
    const Partner = { findById: async () => partner };
    const stubs = adminAuthStubs(User, audits);
    stubs['models/Partner/Partner'] = Partner;
    const { approvePartnerProfile } = loadFresh('controllers/admin/adminAuth.js', stubs);
    const res = makeRes();
    await approvePartnerProfile({ params: { id: 'p1' }, body: { status: 'Approved', reason: 'Docs verified' }, user: { id: 'admin-1' } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(partner.approvedBy, 'admin-1');
    assert.ok(partner.approvedAt instanceof Date);
    assert.equal(partner.approvalHistory.length, 1);
    assert.equal(partner.approvalHistory[0].status, 'Approved');
    assert.equal(audits[0].action, 'partner_approval');

    const res2 = makeRes();
    await approvePartnerProfile({ params: { id: 'p1' }, body: { status: 'Rejected', reason: 'Blurry photo' }, user: { id: 'admin-1' } }, res2);
    assert.equal(partner.approvedBy, null);
    assert.equal(partner.rejectionReason, 'Blurry photo');
    assert.equal(partner.approvalHistory.length, 2);
});

test('isAdmin checks the database and blocks deactivated or deleted admins', async () => {
    let record = { _id: 'a1', role: 'admin', isActive: true, adminRole: null };
    const { isAdmin, requireAdminRole } = loadFresh('middleware/auth.js', {
        'models/User': { findById: () => chain(record) }
    });

    const run = async (user) => {
        const res = makeRes();
        let nextCalled = false;
        const req = { user };
        await isAdmin(req, res, () => { nextCalled = true; });
        return { res, nextCalled, req };
    };

    const ok = await run({ id: 'a1', role: 'admin' });
    assert.equal(ok.nextCalled, true);
    assert.equal(ok.req.admin.adminRole, 'super_admin');

    record = { ...record, isActive: false };
    assert.equal((await run({ id: 'a1', role: 'admin' })).res.statusCode, 403);

    record = null;
    assert.equal((await run({ id: 'a1', role: 'admin' })).res.statusCode, 403);

    record = { _id: 'a1', role: 'user', isActive: true };
    assert.equal((await run({ id: 'a1', role: 'admin' })).res.statusCode, 403);

    assert.equal((await run({ id: 'a1', role: 'partner' })).res.statusCode, 403);

    const guard = requireAdminRole('finance');
    const pass = (adminRole) => {
        let called = false;
        const res = makeRes();
        guard({ admin: { adminRole } }, res, () => { called = true; });
        return { called, status: res.statusCode };
    };
    assert.equal(pass('finance').called, true);
    assert.equal(pass('super_admin').called, true);
    assert.equal(pass('support').called, false);
    assert.equal(pass('support').status, 403);
});

test('team management protects the last super admin, self changes and app accounts', async () => {
    const audits = [];
    const target = { _id: 'a2', role: 'admin', isActive: true, adminRole: 'super_admin', save: async function () { return this; } };
    let existingForMobile = null;
    let superCount = 0;
    const User = {
        findOne: async (query) => (query.mobile ? existingForMobile : query._id === 'a2' ? target : null),
        countDocuments: async () => superCount,
        create: async (doc) => ({ _id: 'new', createdAt: new Date(), ...doc })
    };
    const ctl = loadFresh('controllers/admin/adminTeamController.js', {
        'models/User': User,
        'models/Admin/AdminAuditLog': { ACTIONS: [] },
        'services/auditService': { logAdminAction: async (req, entry) => audits.push(entry) }
    });

    existingForMobile = { _id: 'u1', role: 'user' };
    const r1 = makeRes();
    await ctl.createAdmin({ body: { mobile: '9876543210', name: 'X', adminRole: 'support' }, user: { id: 'a1' } }, r1);
    assert.equal(r1.statusCode, 409);

    existingForMobile = null;
    const r2 = makeRes();
    await ctl.createAdmin({ body: { mobile: '9876543210', name: 'X', adminRole: 'support' }, user: { id: 'a1' } }, r2);
    assert.equal(r2.statusCode, 201);
    assert.equal(r2.body.data.mobile, '+919876543210');
    assert.equal(audits[0].action, 'admin_create');

    const r3 = makeRes();
    await ctl.createAdmin({ body: { mobile: '12', name: 'X', adminRole: 'support' }, user: { id: 'a1' } }, r3);
    assert.equal(r3.statusCode, 400);

    const r4 = makeRes();
    await ctl.createAdmin({ body: { mobile: '9876543210', name: 'X', adminRole: 'root' }, user: { id: 'a1' } }, r4);
    assert.equal(r4.statusCode, 400);

    const validId = '65f000000000000000000002';
    target._id = validId;
    User.findOne = async (query) => (query._id === validId ? target : existingForMobile);

    const r5 = makeRes();
    await ctl.updateAdmin({ params: { id: validId }, body: { adminRole: 'support' }, user: { id: validId } }, r5);
    assert.equal(r5.statusCode, 400);

    superCount = 0;
    const r6 = makeRes();
    await ctl.updateAdmin({ params: { id: validId }, body: { isActive: false }, user: { id: 'other' } }, r6);
    assert.equal(r6.statusCode, 400);
    assert.match(r6.body.message, /Super Admin/);

    superCount = 1;
    const r7 = makeRes();
    await ctl.updateAdmin({ params: { id: validId }, body: { adminRole: 'finance' }, user: { id: 'other' } }, r7);
    assert.equal(r7.statusCode, 200);
    assert.equal(r7.body.data.adminRole, 'finance');
});

test('visibility helpers enforce approval, KYC and activity', () => {
    const { publicVisibleFilter, isPubliclyVisible, canGoOnline, PRIVATE_PARTNER_FIELDS } = require('../utils/partnerVisibility');
    const good = { isActive: true, isVerified: true, isProfileComplete: true, profileApprovalStatus: 'Approved', kycStatus: 'Approved' };
    assert.equal(isPubliclyVisible(good), true);
    assert.equal(isPubliclyVisible({ ...good, profileApprovalStatus: 'Pending' }), false);
    assert.equal(isPubliclyVisible({ ...good, profileApprovalStatus: 'Rejected' }), false);
    assert.equal(isPubliclyVisible({ ...good, kycStatus: 'Pending' }), false);
    assert.equal(isPubliclyVisible({ ...good, isActive: false }), false);
    assert.equal(isPubliclyVisible({ ...good, isProfileComplete: false }), false);
    assert.equal(isPubliclyVisible(null), false);
    assert.deepEqual(publicVisibleFilter({ kind: 'guru' }), { ...good, kind: 'guru' });
    assert.equal(canGoOnline({ isActive: true, profileApprovalStatus: 'Approved' }), true);
    assert.equal(canGoOnline({ isActive: true, profileApprovalStatus: 'Pending' }), false);
    assert.equal(canGoOnline({ isActive: false, profileApprovalStatus: 'Approved' }), false);
    assert.match(PRIVATE_PARTNER_FIELDS, /-walletBalance/);
    assert.match(PRIVATE_PARTNER_FIELDS, /-selfie/);

    const saved = process.env.PARTNER_REQUIRE_KYC;
    process.env.PARTNER_REQUIRE_KYC = 'false';
    assert.equal(isPubliclyVisible({ ...good, kycStatus: 'Pending' }), true);
    if (saved === undefined) delete process.env.PARTNER_REQUIRE_KYC; else process.env.PARTNER_REQUIRE_KYC = saved;
});

test('astrologer detail only serves visible partners and hides private fields', async () => {
    let seen = null;
    let selected = null;
    let result = null;
    const Partner = {
        findOne: (query) => {
            seen = query;
            const c = { select: (fields) => { selected = fields; return c; }, then: (resolve) => resolve(result) };
            return c;
        }
    };
    const { getAstrologerById } = loadFresh('controllers/Patner/partnerAuth.js', partnerAuthStubs(Partner));
    const validId = '65f000000000000000000001';

    const res = makeRes();
    await getAstrologerById({ params: { id: validId } }, res);
    assert.equal(res.statusCode, 404);
    assert.equal(seen.profileApprovalStatus, 'Approved');
    assert.equal(seen.kycStatus, 'Approved');
    assert.equal(seen.isActive, true);
    assert.match(selected, /-walletBalance/);

    result = { _id: validId, fullName: 'Visible' };
    const res2 = makeRes();
    await getAstrologerById({ params: { id: validId } }, res2);
    assert.equal(res2.statusCode, 200);
    assert.equal(res2.body.data.fullName, 'Visible');
});

test('top astrologers list now requires approved KYC like the live list', async () => {
    let seen = null;
    const Partner = {
        find: (query) => {
            seen = query;
            const c = { select: () => c, sort: () => c, limit: () => c, lean: async () => [] };
            return c;
        }
    };
    const { getTopAstrologers } = loadFresh('controllers/Patner/partnerAuth.js', partnerAuthStubs(Partner));
    const res = makeRes();
    await getTopAstrologers({ query: {} }, res);
    assert.equal(seen.profileApprovalStatus, 'Approved');
    assert.equal(seen.kycStatus, 'Approved');
    assert.deepEqual(seen.kind, { $ne: 'guru' });
});

test('going on duty requires an approved, active profile', async () => {
    let current = { isActive: true, profileApprovalStatus: 'Pending' };
    let updated = false;
    const Partner = {
        findById: () => chain(current),
        findByIdAndUpdate: () => { updated = true; return chain({ _id: 'p1', isOnline: true }); }
    };
    const { dutyOn } = loadFresh('controllers/Patner/partnerDuty.js', { 'models/Partner/Partner': Partner });

    const res = makeRes();
    await dutyOn({ user: { id: 'p1' } }, res);
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.code, 'PARTNER_NOT_APPROVED');
    assert.equal(updated, false);

    current = { isActive: true, profileApprovalStatus: 'Approved' };
    const res2 = makeRes();
    await dutyOn({ user: { id: 'p1' } }, res2);
    assert.equal(res2.statusCode, 200);
    assert.equal(updated, true);
});

test('chat or call requests cannot target an unapproved astrologer', async () => {
    let created = false;
    let partner = { _id: 'p1', isOnline: true, profileApprovalStatus: 'Pending', kycStatus: 'Approved', isVerified: true, isProfileComplete: true, isActive: true, minRate: 10 };
    const stubs = {
        'models/SessionRequest/SessionRequest': { create: async () => { created = true; return { _id: 'r1' }; } },
        'models/Partner/Partner': { findById: async () => partner },
        'models/User': { findById: async () => ({ _id: 'u1', walletBalance: 1000 }) },
        'firebase-admin/firestore': { FieldValue: {} },
        'config/firebase': {},
        'services/exotelService': { triggerExotelCall: async () => {} },
        'services/bookingEventsService': { sendBookingConfirmedEvent: async () => {} }
    };
    const { initiateSessionRequest } = loadFresh('controllers/sessionController/sessionController.js', stubs);
    const res = makeRes();
    await initiateSessionRequest({ user: { id: 'u1' }, body: { partnerId: 'p1', type: 'chat', durationMinutes: 5 } }, res);
    assert.equal(res.statusCode, 400);
    assert.match(res.body.message, /unavailable/);
    assert.equal(created, false);
});

test('profile edits on an approved partner are staged for admin review', () => {
    const { stageProfileChanges, applyPendingChanges } = require('../services/partnerReviewService');

    const makeDoc = (values) => ({
        values: { ...values },
        get(field) { return this.values[field]; },
        set(field, value) { this.values[field] = value; },
        markModified() {}
    });

    const original = { fullName: 'Old Name', bio: 'Old', specialties: ['Vedic'], profileApprovalStatus: 'Approved' };
    const doc = makeDoc({ fullName: 'New Name', bio: 'Old', specialties: ['Vedic'] });
    const staged = stageProfileChanges(doc, original);
    assert.equal(staged.staged, true);
    assert.deepEqual(staged.fields, ['fullName']);
    assert.equal(doc.values.fullName, 'Old Name');
    assert.equal(doc.pendingChanges.data.fullName, 'New Name');

    applyPendingChanges(Object.assign(doc, { pendingChanges: doc.pendingChanges }));
    assert.equal(doc.values.fullName, 'New Name');

    const pendingDoc = makeDoc({ fullName: 'Changed' });
    assert.equal(stageProfileChanges(pendingDoc, { fullName: 'Old', profileApprovalStatus: 'Pending' }).staged, false);
    assert.equal(pendingDoc.values.fullName, 'Changed');

    const same = makeDoc({ fullName: 'Old Name', bio: 'Old', specialties: ['Vedic'] });
    assert.equal(stageProfileChanges(same, original).staged, false);

    const saved = process.env.PROFILE_REREVIEW_ENABLED;
    process.env.PROFILE_REREVIEW_ENABLED = 'false';
    const off = makeDoc({ fullName: 'New Name' });
    assert.equal(stageProfileChanges(off, original).staged, false);
    if (saved === undefined) delete process.env.PROFILE_REREVIEW_ENABLED; else process.env.PROFILE_REREVIEW_ENABLED = saved;
});

test('security config requires JWT_SECRET in production and derives a refresh secret', () => {
    const security = require('../config/security');
    const saved = { s: process.env.JWT_SECRET, n: process.env.NODE_ENV, r: process.env.JWT_REFRESH_SECRET };
    delete process.env.JWT_SECRET;
    process.env.NODE_ENV = 'production';
    assert.throws(() => security.assertSecurityConfig(), /JWT_SECRET/);
    assert.throws(() => security.getJwtSecret(), /JWT_SECRET/);
    process.env.JWT_SECRET = 'a-long-enough-secret-value-123456';
    delete process.env.JWT_REFRESH_SECRET;
    assert.notEqual(security.getRefreshSecret(), 'refreshsecretkey');
    assert.notEqual(security.getRefreshSecret(), process.env.JWT_SECRET);
    process.env.NODE_ENV = saved.n === undefined ? '' : saved.n;
    if (saved.n === undefined) delete process.env.NODE_ENV;
    process.env.JWT_SECRET = saved.s;
    if (saved.r !== undefined) process.env.JWT_REFRESH_SECRET = saved.r;
});
