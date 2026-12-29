const test = require('node:test');
const assert = require('node:assert/strict');

const stubModule = (relativePath, exports) => {
    const resolved = require.resolve(relativePath);
    require.cache[resolved] = { id: resolved, filename: resolved, loaded: true, exports };
};

const now = Date.now();
const shopCoupon = {
    _id: 'c1', code: 'WELCOME', title: 'Welcome', description: '', isActive: true,
    discountType: 'FIXED', discountValue: 100, minimumOrderAmount: 0, maximumDiscount: 0,
    usageLimit: 0, usedCount: 0, perUserLimit: 1, newUsersOnly: false, applicableCategories: [],
    startDate: new Date(now - 1000), endDate: new Date(now + 100000)
};
const expiredCoupon = { ...shopCoupon, _id: 'c2', code: 'OLD', endDate: new Date(now - 1000) };
const gift = { _id: 'g1', code: 'FIRST101', amount: 101, isActive: true, expiryDate: null, usedBy: [] };

let userClaimed = false;
let orders = 0;
let createdBanner = null;
let banners = [];

const coupons = { WELCOME: shopCoupon, OLD: expiredCoupon };

stubModule('../models/E-comm/Coupon', { findOne: async ({ code }) => coupons[code] || null });
stubModule('../models/E-comm/Order', { countDocuments: async () => orders });
stubModule('../models/E-comm/Product', {});
stubModule('../models/E-comm/Cart', {
    findOne: async () => ({ items: [{ product: 'p1', price: 500, quantity: 1 }] })
});
stubModule('../models/User', {
    findById: () => ({ select: async () => ({ hasClaimedFirstCoupon: userClaimed }) })
});
stubModule('../models/Coupon/ConsultationCoupon', {
    findOne: async ({ code }) => (code === 'FIRST101' ? gift : null)
});
stubModule('../models/Banner/Card', {});
stubModule('../config/cloudinary', { uploader: { upload: async () => ({ secure_url: 'https://img/x.png' }) } });

const Banner = require('../models/Banner/Banner');
let lastFilter = null;
Banner.find = (filter) => {
    lastFilter = filter;
    return { sort: async () => banners };
};
Banner.findOne = async () => banners[0] || null;
Banner.create = async (data) => { createdBanner = data; return data; };

const userController = require('../controllers/User/bannerController');
const adminController = require('../controllers/admin/bannerController');

const makeRes = () => ({
    statusCode: 200, body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
});

const doc = (data) => ({ ...data, toObject() { return { ...data }; } });

test('schema accepts new redirect types and rejects unknown ones', () => {
    const ok = new Banner({ image: 'x', redirectType: 'coupon', couponKind: 'shop', couponCode: 'welcome' });
    assert.equal(ok.validateSync(), undefined);
    assert.equal(ok.couponCode, 'WELCOME');
    const bad = new Banner({ image: 'x', redirectType: 'teleport' });
    assert.ok(bad.validateSync().errors.redirectType);
    const badScreen = new Banner({ image: 'x', redirectType: 'screen', screen: 'nowhere' });
    assert.ok(badScreen.validateSync().errors.screen);
    assert.equal(new Banner({ image: 'x' }).redirectType, 'none');
});

test('user banners are filtered by schedule and sorted by priority', async () => {
    banners = [doc({ _id: 'b1', redirectType: 'none' })];
    const res = makeRes();
    await userController.getUserBanners({}, res);
    assert.equal(res.body.data.length, 1);
    assert.equal(lastFilter.isActive, true);
    assert.equal(lastFilter.bannerFor, 'user');
    assert.equal(lastFilter.$and.length, 2);
});

test('coupon banners carry a coupon summary and dead offers are hidden', async () => {
    banners = [
        doc({ _id: 'b1', redirectType: 'coupon', couponKind: 'shop', couponCode: 'WELCOME' }),
        doc({ _id: 'b2', redirectType: 'coupon', couponKind: 'shop', couponCode: 'OLD' }),
        doc({ _id: 'b3', redirectType: 'coupon', couponKind: 'consultation', couponCode: 'FIRST101' }),
        doc({ _id: 'b4', redirectType: 'coupon', couponKind: 'consultation', couponCode: 'GONE' }),
        doc({ _id: 'b5', redirectType: 'product' })
    ];
    const res = makeRes();
    await userController.getUserBanners({}, res);
    assert.deepEqual(res.body.data.map((b) => b._id), ['b1', 'b3', 'b5']);
    assert.equal(res.body.data[0].coupon.offerText, '₹100 off');
    assert.equal(res.body.data[1].coupon.kind, 'consultation');
    assert.equal(res.body.data[1].coupon.amount, 101);
});

test('offer endpoint reports shop coupon eligibility for the signed-in user', async () => {
    banners = [doc({ _id: 'b1', redirectType: 'coupon', couponKind: 'shop', couponCode: 'WELCOME' })];
    const res = makeRes();
    await userController.getBannerOffer({ params: { id: '64b64b64b64b64b64b64b64b' }, user: { id: 'u1' } }, res);
    assert.equal(res.body.data.eligibility.eligible, true);
    assert.equal(res.body.data.eligibility.discountPreview, 100);
    assert.equal(res.body.data.eligibility.cartHasItems, true);
});

test('offer endpoint blocks a consultation gift already claimed', async () => {
    banners = [doc({ _id: 'b3', redirectType: 'coupon', couponKind: 'consultation', couponCode: 'FIRST101' })];
    userClaimed = true;
    const res = makeRes();
    await userController.getBannerOffer({ params: { id: '64b64b64b64b64b64b64b64b' }, user: { id: 'u1' } }, res);
    assert.equal(res.body.data.eligibility.eligible, false);
    assert.match(res.body.data.eligibility.reason, /already claimed/i);
    userClaimed = false;
});

test('offer endpoint returns 404 for bad ids and expired offers', async () => {
    let res = makeRes();
    await userController.getBannerOffer({ params: { id: 'nope' }, user: { id: 'u1' } }, res);
    assert.equal(res.statusCode, 404);
    banners = [doc({ _id: 'b2', redirectType: 'coupon', couponKind: 'shop', couponCode: 'OLD' })];
    res = makeRes();
    await userController.getBannerOffer({ params: { id: '64b64b64b64b64b64b64b64b' }, user: { id: 'u1' } }, res);
    assert.equal(res.statusCode, 404);
});

test('admin create saves redirect fields and clears unrelated ones', async () => {
    const res = makeRes();
    await adminController.addBanner({
        file: { path: '/nonexistent' },
        body: { title: 'T', type: 'offer', bannerFor: 'user', redirectType: 'coupon', couponKind: 'shop', couponCode: 'welcome', redirectUrl: 'https://x.com', priority: '2' }
    }, res);
    assert.equal(res.statusCode, 201);
    assert.equal(createdBanner.couponCode, 'WELCOME');
    assert.equal(createdBanner.redirectUrl, null);
    assert.equal(createdBanner.priority, 2);
});

test('admin create rejects incomplete redirects', async () => {
    const cases = [
        { redirectType: 'product' },
        { redirectType: 'url', redirectUrl: 'javascript:alert(1)' },
        { redirectType: 'screen', screen: 'nowhere' },
        { redirectType: 'coupon' },
        { redirectType: 'coupon', couponKind: 'shop', couponCode: 'MISSING' },
        { redirectType: 'bogus' }
    ];
    for (const body of cases) {
        const res = makeRes();
        await adminController.addBanner({ file: { path: '/nonexistent' }, body }, res);
        assert.equal(res.statusCode, 400, JSON.stringify(body));
    }
});
