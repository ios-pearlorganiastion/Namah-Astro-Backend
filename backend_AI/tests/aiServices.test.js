const test = require('node:test');
const assert = require('node:assert/strict');

const { sanitizeUserText, detectCrisis, normalizeLanguage, MAX_MESSAGE_LENGTH } = require('../services/ai/aiSafety');
const { matchFaq } = require('../services/ai/aiFaq');
const { cacheKeyFor, getCached, setCached, clearCache } = require('../services/ai/aiCache');
const { buildMessages, buildSystemPrompt } = require('../services/ai/aiPrompt');
const { rateLimit, resetRateLimits } = require('../middleware/rateLimit');

test('sanitizeUserText trims, collapses whitespace, strips control characters and caps length', () => {
    assert.equal(sanitizeUserText('  hello \n\n  world\u0000 '), 'hello world');
    assert.equal(sanitizeUserText(42), '');
    assert.equal(sanitizeUserText('a'.repeat(1000)).length, MAX_MESSAGE_LENGTH);
});

test('detectCrisis flags crisis language in English, Hinglish and Hindi', () => {
    assert.equal(detectCrisis('I want to die'), true);
    assert.equal(detectCrisis('thinking about suicide'), true);
    assert.equal(detectCrisis('mar jana chahta hu'), true);
    assert.equal(detectCrisis('मैं आत्महत्या करना चाहता हूँ'), true);
});

test('detectCrisis ignores ordinary astrology questions', () => {
    assert.equal(detectCrisis('Will my career improve this year?'), false);
    assert.equal(detectCrisis('Which diet suits my moon sign?'), false);
    assert.equal(detectCrisis('Saturn in the 7th house and marriage'), false);
});

test('normalizeLanguage falls back to English for unsupported values', () => {
    assert.equal(normalizeLanguage('hi'), 'hi');
    assert.equal(normalizeLanguage('HI-IN'), 'hi');
    assert.equal(normalizeLanguage('xx'), 'en');
    assert.equal(normalizeLanguage(undefined), 'en');
});

test('matchFaq answers app-help intents and leaves astrology questions to the model', () => {
    assert.match(matchFaq('hello', 'en'), /Astro Assistant/);
    assert.match(matchFaq('how do i recharge my wallet', 'en'), /Wallet/);
    assert.match(matchFaq('how to book pooja', 'hi'), /पूजा/);
    assert.equal(matchFaq('what will happen to my career', 'en'), null);
    assert.equal(matchFaq('', 'en'), null);
});

test('cache keys exist only for the suggestion prompts and entries expire', () => {
    clearCache();
    assert.equal(cacheKeyFor('Daily horoscope', 'en'), 'daily horoscope|en');
    assert.equal(cacheKeyFor('Daily horoscope!', 'hi'), 'daily horoscope|hi');
    assert.equal(cacheKeyFor('my own custom question', 'en'), null);

    setCached('k', 'v', 1000);
    assert.equal(getCached('k'), 'v');
    setCached('expired', 'v', -1);
    assert.equal(getCached('expired'), null);
});

test('buildMessages merges same-role neighbours and always starts with a user turn', () => {
    const messages = buildMessages(
        [
            { role: 'assistant', content: 'orphan' },
            { role: 'user', content: 'first' },
            { role: 'user', content: 'second' },
            { role: 'assistant', content: 'reply' }
        ],
        'latest'
    );
    assert.deepEqual(messages, [
        { role: 'user', content: 'first\nsecond' },
        { role: 'assistant', content: 'reply' },
        { role: 'user', content: 'latest' }
    ]);
});

test('system prompt carries the language and admin extra instructions', () => {
    const prompt = buildSystemPrompt({ systemPromptExtra: 'Mention the app name.' }, 'hi');
    assert.match(prompt, /Reply in Hindi/);
    assert.match(prompt, /Mention the app name\./);
    assert.match(prompt, /under 120 words/);
});

test('rateLimit blocks after the limit and answers 429', () => {
    resetRateLimits();
    const limiter = rateLimit({ name: 't', limit: 2, windowMs: 60000, keyFn: () => 'same' });
    const call = () => {
        const res = {
            code: 200,
            set() {},
            status(c) {
                this.code = c;
                return this;
            },
            json() {
                return this;
            }
        };
        let passed = false;
        limiter({}, res, () => {
            passed = true;
        });
        return { passed, code: res.code };
    };

    assert.equal(call().passed, true);
    assert.equal(call().passed, true);
    const blocked = call();
    assert.equal(blocked.passed, false);
    assert.equal(blocked.code, 429);
});
