const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const stubModule = (relativePath, exports) => {
    const resolved = require.resolve(relativePath);
    require.cache[resolved] = { id: resolved, filename: resolved, loaded: true, exports };
};

const matches = (doc, filter) =>
    Object.entries(filter).every(([key, condition]) => {
        const value = doc[key];
        if (condition && typeof condition === 'object' && !(condition instanceof mongoose.Types.ObjectId)) {
            if ('$lt' in condition && !(value < condition.$lt)) return false;
            if ('$gt' in condition && !(value > condition.$gt)) return false;
            return true;
        }
        return String(value) === String(condition);
    });

const usageStore = [];
let idCounter = 0;

const FakeUsage = {
    async findOneAndUpdate(filter, update, options = {}) {
        let doc = usageStore.find((item) => matches(item, filter));
        if (!doc && options.upsert) {
            const base = {};
            for (const [key, value] of Object.entries(filter)) {
                if (typeof value !== 'object' || value instanceof mongoose.Types.ObjectId) base[key] = value;
            }
            doc = { _id: `usage-${++idCounter}`, freeUsed: 0, dayCount: 0, tokensIn: 0, tokensOut: 0, ...base, ...update.$setOnInsert };
            usageStore.push(doc);
        }
        if (!doc) return null;
        Object.assign(doc, update.$set || {});
        for (const [key, amount] of Object.entries(update.$inc || {})) doc[key] = (doc[key] || 0) + amount;
        return { ...doc };
    },
    async findOne(filter) {
        const doc = usageStore.find((item) => matches(item, filter));
        return doc ? { ...doc } : null;
    },
    async findById(id) {
        const doc = usageStore.find((item) => item._id === id);
        return doc ? { ...doc } : null;
    },
    async updateOne(filter, update) {
        await FakeUsage.findOneAndUpdate(filter, update);
    }
};

const messageStore = [];

const FakeMessage = {
    async insertMany(rows) {
        rows.forEach((row) => messageStore.push({ ...row, createdAt: new Date() }));
    },
    find(filter) {
        let rows = messageStore.filter(
            (row) =>
                String(row.ownerId) === String(filter.ownerId) &&
                (!filter.source || filter.source.$in.includes(row.source))
        );
        const chain = {
            sort: () => chain,
            limit: (count) => {
                rows = rows.slice(-count);
                return chain;
            },
            select: () => chain,
            lean: async () => rows.map((row) => ({ role: row.role, content: row.content }))
        };
        return chain;
    }
};

const config = {
    enabled: true,
    provider: 'anthropic',
    model: 'test-model',
    maxOutputTokens: 350,
    historyMessages: 6,
    temperature: 0.4,
    guestFreeMessages: 2,
    userFreeMessages: 3,
    dailyCap: 30,
    cacheTtlMinutes: 60,
    inputPricePerMillion: 0.1,
    outputPricePerMillion: 0.5,
    systemPromptExtra: '',
    crisisReply: 'Please call the helpline.',
    consentVersion: '1'
};

let providerCalls = 0;
let providerShouldFail = false;

stubModule('../models/Ai/AiUsage', FakeUsage);
stubModule('../models/Ai/AiMessage', FakeMessage);
stubModule('../services/ai/aiConfigService', { getAiConfig: async () => config });
stubModule('../services/ai/aiProvider', {
    generateReply: async () => {
        providerCalls += 1;
        if (providerShouldFail) throw Object.assign(new Error('boom'), { code: 'AI_PROVIDER_ERROR' });
        return { text: `reply ${providerCalls}`, tokensIn: 100, tokensOut: 50 };
    }
});

const { chat, getQuota, recordConsent } = require('../controllers/Ai/aiController');
const { clearCache } = require('../services/ai/aiCache');

const makeRes = () => ({
    statusCode: 200,
    body: null,
    status(code) {
        this.statusCode = code;
        return this;
    },
    json(body) {
        this.body = body;
        return this;
    }
});

const makeOwner = (role = 'guest') => ({ id: new mongoose.Types.ObjectId().toString(), role });

const call = async (handler, owner, body = {}) => {
    const res = makeRes();
    await handler({ user: owner, body }, res);
    return res;
};

const consented = async (role = 'guest') => {
    const owner = makeOwner(role);
    await call(recordConsent, owner);
    return owner;
};

const reset = () => {
    usageStore.length = 0;
    messageStore.length = 0;
    providerCalls = 0;
    providerShouldFail = false;
    config.enabled = true;
    config.dailyCap = 30;
    clearCache();
};

test('quota endpoint reports the guest limit and missing consent', async () => {
    reset();
    const res = await call(getQuota, makeOwner('guest'));
    assert.equal(res.body.data.freeLimit, 2);
    assert.equal(res.body.data.freeMessagesLeft, 2);
    assert.equal(res.body.data.consentAccepted, false);
});

test('chat requires consent first', async () => {
    reset();
    const res = await call(chat, makeOwner(), { text: 'will my career improve' });
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.code, 'AI_CONSENT_REQUIRED');
    assert.equal(providerCalls, 0);
});

test('a model reply uses one free message and stores both turns', async () => {
    reset();
    const owner = await consented();
    const res = await call(chat, owner, { text: 'Will my career improve this year?', language: 'en' });
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data.source, 'llm');
    assert.equal(res.body.data.freeMessagesLeft, 1);
    assert.equal(messageStore.length, 2);
    assert.equal(messageStore[1].tokensOut, 50);
});

test('app-help questions are answered without the model or the quota', async () => {
    reset();
    const owner = await consented();
    const res = await call(chat, owner, { text: 'hello' });
    assert.equal(res.body.data.source, 'faq');
    assert.equal(res.body.data.freeMessagesLeft, 2);
    assert.equal(providerCalls, 0);
});

test('crisis messages get the helpline reply, are flagged and never reach the model', async () => {
    reset();
    const owner = await consented();
    const res = await call(chat, owner, { text: 'I want to die' });
    assert.equal(res.body.data.source, 'safety');
    assert.equal(res.body.data.reply, config.crisisReply);
    assert.equal(res.body.data.freeMessagesLeft, 2);
    assert.equal(providerCalls, 0);
    assert.equal(messageStore[0].flagged, true);
});

test('the free limit ends the chat with AI_LIMIT_REACHED', async () => {
    reset();
    const owner = await consented();
    await call(chat, owner, { text: 'first question about love' });
    await call(chat, owner, { text: 'second question about money' });
    const res = await call(chat, owner, { text: 'third question about health' });
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.code, 'AI_LIMIT_REACHED');
    assert.equal(providerCalls, 2);
});

test('signed-in users get their own larger free allowance', async () => {
    reset();
    const owner = await consented('user');
    for (let i = 0; i < 3; i += 1) {
        const ok = await call(chat, owner, { text: `question number ${i} about career` });
        assert.equal(ok.statusCode, 200);
    }
    const res = await call(chat, owner, { text: 'one more about career' });
    assert.equal(res.body.code, 'AI_LIMIT_REACHED');
});

test('a provider failure returns 502 and gives the free message back', async () => {
    reset();
    const owner = await consented();
    providerShouldFail = true;
    const failed = await call(chat, owner, { text: 'question that fails about love' });
    assert.equal(failed.statusCode, 502);
    providerShouldFail = false;
    const quota = await call(getQuota, owner);
    assert.equal(quota.body.data.freeMessagesLeft, 2);
});

test('suggestion prompts are cached across callers but still use the quota', async () => {
    reset();
    const first = await consented('user');
    const second = await consented('user');
    const a = await call(chat, first, { text: 'Daily horoscope' });
    const b = await call(chat, second, { text: 'Daily horoscope' });
    assert.equal(a.body.data.source, 'llm');
    assert.equal(b.body.data.source, 'cache');
    assert.equal(providerCalls, 1);
    assert.equal(b.body.data.freeMessagesLeft, 2);
});

test('the daily cap returns 429', async () => {
    reset();
    config.dailyCap = 1;
    const owner = await consented('user');
    await call(chat, owner, { text: 'first question about career' });
    const res = await call(chat, owner, { text: 'second question about career' });
    assert.equal(res.statusCode, 429);
    assert.equal(res.body.code, 'AI_DAILY_CAP');
});

test('parallel requests never exceed the free limit', async () => {
    reset();
    const owner = await consented();
    const results = await Promise.all(
        Array.from({ length: 6 }, (_, i) => call(chat, owner, { text: `parallel question ${i} on career` }))
    );
    assert.equal(results.filter((res) => res.statusCode === 200).length, 2);
    assert.equal(providerCalls, 2);
});

test('validation and kill switch', async () => {
    reset();
    const owner = await consented();
    const empty = await call(chat, owner, { text: '   ' });
    assert.equal(empty.statusCode, 400);
    config.enabled = false;
    const off = await call(chat, owner, { text: 'hello there friend' });
    assert.equal(off.statusCode, 503);
    assert.equal(off.body.code, 'AI_DISABLED');
});

test('invalid owner ids are rejected', async () => {
    reset();
    const res = await call(chat, { id: 'not-an-object-id', role: 'guest' }, { text: 'hello' });
    assert.equal(res.statusCode, 401);
});
