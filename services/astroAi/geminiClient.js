const axios = require('axios');

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';
const REQUEST_TIMEOUT_MS = 20000;

class GeminiError extends Error {
    constructor(message, code = 'AI_PROVIDER_ERROR', status = null) {
        super(message);
        this.code = code;
        this.status = status;
    }
}

let active = 0;
const waiters = [];

const acquire = (limit) =>
    new Promise((resolve, reject) => {
        const grant = () => {
            active += 1;
            resolve();
        };
        if (active < limit) return grant();
        const timer = setTimeout(() => {
            const idx = waiters.indexOf(entry);
            if (idx >= 0) waiters.splice(idx, 1);
            reject(new GeminiError('Too many AI requests in progress', 'AI_BUSY'));
        }, 15000);
        const entry = () => {
            clearTimeout(timer);
            grant();
        };
        waiters.push(entry);
    });

const release = () => {
    active -= 1;
    const next = waiters.shift();
    if (next) next();
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const post = async (model, body) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new GeminiError('GEMINI_API_KEY is not configured', 'AI_NOT_CONFIGURED');

    try {
        const { data } = await axios.post(`${ENDPOINT}/${encodeURIComponent(model)}:generateContent`, body, {
            timeout: REQUEST_TIMEOUT_MS,
            headers: { 'x-goog-api-key': apiKey, 'content-type': 'application/json' }
        });
        return data;
    } catch (error) {
        const status = error.response && error.response.status;
        const detail = error.response && error.response.data && error.response.data.error;
        const message = (detail && detail.message) || error.message;
        if (status === 429) throw new GeminiError(message, 'AI_RATE_LIMITED', 429);
        if (status === 400 || status === 401 || status === 403 || status === 404) {
            throw new GeminiError(message, 'AI_REQUEST_REJECTED', status);
        }
        throw new GeminiError(message, 'AI_PROVIDER_ERROR', status || null);
    }
};

const generate = async ({ config, system, prompt, maxTokens, json = false, sleepFn = sleep }) => {
    const generationConfig = {
        maxOutputTokens: maxTokens || config.maxOutputTokens,
        temperature: config.temperature
    };
    if (json) generationConfig.responseMimeType = 'application/json';
    if (typeof config.thinkingBudget === 'number' && config.thinkingBudget >= 0) {
        generationConfig.thinkingConfig = { thinkingBudget: config.thinkingBudget };
    }

    const body = {
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig
    };

    await acquire(config.maxConcurrentCalls || 3);
    try {
        let data;
        try {
            data = await post(config.model, body);
        } catch (error) {
            if (error.status === 400 && generationConfig.thinkingConfig) {
                delete generationConfig.thinkingConfig;
                try {
                    data = await post(config.model, body);
                } catch (err2) {
                    if (err2.status === 400 && generationConfig.temperature !== undefined) {
                        delete generationConfig.temperature;
                        data = await post(config.model, body);
                    } else {
                        throw err2;
                    }
                }
            } else if (error.status === 400 && generationConfig.temperature !== undefined) {
                delete generationConfig.temperature;
                data = await post(config.model, body);
            } else {
                const retryable = error.code === 'AI_RATE_LIMITED' || (error.status && error.status >= 500);
                if (!retryable) throw error;
                await sleepFn(2500);
                data = await post(config.model, body);
            }
        }

        const candidate = data.candidates && data.candidates[0];
        const text = candidate && candidate.content && candidate.content.parts
            ? candidate.content.parts.map((part) => part.text || '').join('').trim()
            : '';

        if (!text) {
            const blocked = (data.promptFeedback && data.promptFeedback.blockReason) || (candidate && candidate.finishReason);
            throw new GeminiError(`Empty response${blocked ? ` (${blocked})` : ''}`, 'AI_EMPTY_RESPONSE');
        }

        const usage = data.usageMetadata || {};
        return {
            text,
            truncated: !!candidate && candidate.finishReason === 'MAX_TOKENS',
            tokensIn: usage.promptTokenCount || 0,
            tokensOut: (usage.candidatesTokenCount || 0) + (usage.thoughtsTokenCount || 0)
        };
    } finally {
        release();
    }
};

module.exports = { generate, GeminiError };
