const test = require('node:test');
const assert = require('node:assert/strict');

const stubModule = (relativePath, exports) => {
    const resolved = require.resolve(relativePath);
    require.cache[resolved] = { id: resolved, filename: resolved, loaded: true, exports };
};

let orders = [];
let updateCall = null;
let modified = 1;

const matchOrder = (filter) => orders.filter((o) => {
    if (filter.user && String(o.user) !== String(filter.user)) return false;
    if (filter['coupon.code'] && o.couponCode !== filter['coupon.code']) return false;
    if (filter.orderStatus && filter.orderStatus.$ne && o.orderStatus === filter.orderStatus.$ne) return false;
    return true;
});

stubModule('../models/E-comm/Coupon', {
    async updateOne(filter, update) { updateCall = { filter, update }; return { modifiedCount: modified }; }
});
stubModule('../models/E-comm/Order', {
    async countDocuments(filter) { return matchOrder(filter).length; }
});
stubModule('../models/E-comm/Product', {
    find(filter) {
        const catalog = { p1: 'catA', p2: 'catB' };
        const rows = filter._id.$in.map((id) => ({ _id: id, category: catalog[id] }));
        return { select() { return Promise.resolve(rows); } };
    }
});

const engine = require('../services/couponEngine');

const now = Date.now();
const baseCoupon = (overrides = {}) => ({
    _id: 'c1',
    code: 'SAVE10',
    title: 'Save 10',
    isActive: true,
    discountType: 'PERCENTAGE',
    discountValue: 10,
    minimumOrderAmount: 0,
    maximumDiscount: 0,
    usageLimit: 0,
    usedCount: 0,
    perUserLimit: 0,
    newUsersOnly: false,
    applicableCategories: [],
    startDate: new Date(now - 86400000),
    endDate: new Date(now + 86400000),
    ...overrides
});

const lines = [
    { productId: 'p1', price: 600, quantity: 1 },
    { productId: 'p2', price: 200, quantity: 2 }
];

test('percentage discount is calculated on the cart subtotal', async () => {
    const result = await engine.evaluate(baseCoupon(), { userId: 'u1', lines });
    assert.equal(result.eligible, true);
    assert.equal(result.subtotal, 1000);
    assert.equal(result.discount, 100);
});

test('maximum discount caps a percentage coupon', async () => {
    const result = await engine.evaluate(baseCoupon({ maximumDiscount: 60 }), { userId: 'u1', lines });
    assert.equal(result.discount, 60);
});

test('fixed discount never exceeds the order value', async () => {
    const result = await engine.evaluate(
        baseCoupon({ discountType: 'FIXED', discountValue: 5000 }),
        { userId: 'u1', lines }
    );
    assert.equal(result.discount, 1000);
});

test('minimum order amount is enforced with a clear message', async () => {
    const result = await engine.evaluate(baseCoupon({ minimumOrderAmount: 1500 }), { userId: 'u1', lines });
    assert.equal(result.eligible, false);
    assert.match(result.reason, /Minimum order amount is ₹1500/);
});

test('expired, upcoming and exhausted coupons are rejected', async () => {
    const expired = await engine.evaluate(baseCoupon({ endDate: new Date(now - 1000) }), { userId: 'u1', lines });
    assert.match(expired.reason, /expired/i);
    const upcoming = await engine.evaluate(baseCoupon({ startDate: new Date(now + 100000) }), { userId: 'u1', lines });
    assert.match(upcoming.reason, /not active yet/i);
    const exhausted = await engine.evaluate(baseCoupon({ usageLimit: 5, usedCount: 5 }), { userId: 'u1', lines });
    assert.match(exhausted.reason, /usage limit/i);
});

test('per-user limit counts only non-cancelled orders of that user', async () => {
    orders = [
        { user: 'u1', couponCode: 'SAVE10', orderStatus: 'Delivered' },
        { user: 'u1', couponCode: 'SAVE10', orderStatus: 'Cancelled' },
        { user: 'u2', couponCode: 'SAVE10', orderStatus: 'Delivered' }
    ];
    const coupon = baseCoupon({ perUserLimit: 1 });
    const blocked = await engine.evaluate(coupon, { userId: 'u1', lines });
    assert.equal(blocked.eligible, false);
    assert.match(blocked.reason, /already used/i);

    orders = [{ user: 'u1', couponCode: 'SAVE10', orderStatus: 'Cancelled' }];
    const allowed = await engine.evaluate(coupon, { userId: 'u1', lines });
    assert.equal(allowed.eligible, true);
});

test('first-order-only coupon is blocked once the user has an order', async () => {
    orders = [{ user: 'u1', orderStatus: 'Pending' }];
    const coupon = baseCoupon({ newUsersOnly: true });
    const blocked = await engine.evaluate(coupon, { userId: 'u1', lines });
    assert.match(blocked.reason, /first order only/i);
    const fresh = await engine.evaluate(coupon, { userId: 'u9', lines });
    assert.equal(fresh.eligible, true);
});

test('category coupon discounts only matching items', async () => {
    orders = [];
    const coupon = baseCoupon({ applicableCategories: ['catB'] });
    const result = await engine.evaluate(coupon, { userId: 'u1', lines });
    assert.equal(result.eligible, true);
    assert.equal(result.eligibleSubtotal, 400);
    assert.equal(result.discount, 40);

    const none = await engine.evaluate(baseCoupon({ applicableCategories: ['catZ'] }), { userId: 'u1', lines });
    assert.equal(none.eligible, false);
    assert.match(none.reason, /selected product categories/i);
});

test('empty cart still reports user-level eligibility', async () => {
    orders = [];
    const result = await engine.evaluate(baseCoupon(), { userId: 'u1', lines: [] });
    assert.equal(result.eligible, true);
    assert.equal(result.needsCart, true);
});

test('usage counter is incremented atomically and respects the limit', async () => {
    modified = 1;
    assert.equal(await engine.consumeUsage(baseCoupon({ usageLimit: 3 })), true);
    assert.deepEqual(updateCall.update, { $inc: { usedCount: 1 } });
    assert.ok(updateCall.filter.$or);
    modified = 0;
    assert.equal(await engine.consumeUsage(baseCoupon({ usageLimit: 3 })), false);
});

test('offer text and criteria describe the coupon for users', () => {
    const coupon = baseCoupon({ maximumDiscount: 200, minimumOrderAmount: 999, newUsersOnly: true, perUserLimit: 1 });
    assert.equal(engine.offerText(coupon), '10% off up to ₹200 on orders above ₹999');
    assert.deepEqual(engine.criteriaList(coupon), ['Minimum order ₹999', 'First order only', 'One use per user']);
});
