const test = require('node:test');
const assert = require('node:assert/strict');

const stubModule = (relativePath, exports) => {
    const resolved = require.resolve(relativePath);
    require.cache[resolved] = { id: resolved, filename: resolved, loaded: true, exports };
};

const all = Array.from({ length: 30 }, (_, i) => ({
    _id: `r${i + 1}`,
    title: i % 3 === 0 ? `Lakshmi Pooja ${i + 1}` : `Ganesh Pooja ${i + 1}`,
    category: i % 2 === 0 ? 'Wealth' : 'Health'
}));

let lastFilter = null;
const matches = (filter) => all.filter((r) => {
    if (filter.title && !new RegExp(filter.title.$regex, filter.title.$options).test(r.title)) return false;
    if (filter.category && !new RegExp(filter.category.$regex, filter.category.$options).test(r.category)) return false;
    return true;
});

stubModule('../models/Ritual/Ritual', {
    find(filter) {
        lastFilter = filter;
        let rows = matches(filter);
        const chain = {
            sort() { return chain; },
            skip(n) { rows = rows.slice(n); return chain; },
            limit(n) { rows = rows.slice(0, n); return chain; },
            then(resolve, reject) { return Promise.resolve(rows).then(resolve, reject); }
        };
        return chain;
    },
    async countDocuments(filter) { return matches(filter).length; }
});
['../models/Ritual/RitualBooking', '../models/Pandit/Pandit', '../models/User', '../models/Transaction/Transaction', '../models/E-comm/Order'].forEach((p) => stubModule(p, {}));
stubModule('../utils/notificationService', () => {});
stubModule('../utils/googleMeetHelper', () => {});
stubModule('../services/bookingEventsService', { sendBookingConfirmedEvent: () => {} });
stubModule('../config/razorpay', {});
stubModule('../utils/razorpayPayment', { isValidSignature: () => true, verifyCapturedPayment: () => true });

const controller = require('../controllers/User/userRitualController');

const makeRes = () => ({
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
});

test('without page or limit the full list is returned as before', async () => {
    const res = makeRes();
    await controller.getRituals({ query: {} }, res);
    assert.equal(res.body.data.length, 30);
    assert.equal(res.body.pagination, undefined);
});

test('page and limit return one page with pagination details', async () => {
    const res = makeRes();
    await controller.getRituals({ query: { page: '2', limit: '12' } }, res);
    assert.equal(res.body.data.length, 12);
    assert.equal(res.body.data[0]._id, 'r13');
    assert.deepEqual(res.body.pagination, { currentPage: 2, totalPages: 3, totalItems: 30, limit: 12, hasNextPage: true });
});

test('last page reports no next page', async () => {
    const res = makeRes();
    await controller.getRituals({ query: { page: '3', limit: '12' } }, res);
    assert.equal(res.body.data.length, 6);
    assert.equal(res.body.pagination.hasNextPage, false);
});

test('search reads search or q and ignores regex characters', async () => {
    const res = makeRes();
    await controller.getRituals({ query: { q: 'lakshmi', page: '1', limit: '50' } }, res);
    assert.equal(res.body.data.length, 10);
    const bad = makeRes();
    await controller.searchRituals({ query: { search: '(' } }, bad);
    assert.equal(bad.statusCode, 200);
    assert.equal(bad.body.data.length, 0);
});

test('category filter matches exactly, ignoring case', async () => {
    const res = makeRes();
    await controller.getRituals({ query: { category: 'wealth', page: '1', limit: '50' } }, res);
    assert.equal(res.body.data.length, 15);
    assert.ok(res.body.data.every((r) => r.category === 'Wealth'));
});

test('limit is capped at 50', async () => {
    const res = makeRes();
    await controller.getRituals({ query: { page: '1', limit: '500' } }, res);
    assert.equal(res.body.pagination.limit, 50);
});
