const axios = require('axios');

const REQUEST_TIMEOUT_MS = 12000;

class AiProviderError extends Error {
    constructor(message, code = 'AI_PROVIDER_ERROR') {
        super(message);
        this.code = code;
    }
}

const callAnthropic = async ({ model, system, messages, maxTokens, temperature }) => {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) throw new AiProviderError('ANTHROPIC_API_KEY is not configured', 'AI_NOT_CONFIGURED');

    const { data } = await axios.post(
        'https://api.anthropic.com/v1/messages',
        {
            model,
            max_tokens: maxTokens,
            temperature,
            system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
            messages
        },
        {
            timeout: REQUEST_TIMEOUT_MS,
            headers: {
                'x-api-key': apiKey,
                'anthropic-version': '2023-06-01',
                'content-type': 'application/json'
            }
        }
    );

    const text = (data.content || [])
        .filter((block) => block.type === 'text')
        .map((block) => block.text)
        .join('\n')
        .trim();
    const usage = data.usage || {};

    return {
        text,
        tokensIn:
            (usage.input_tokens || 0) +
            (usage.cache_creation_input_tokens || 0) +
            (usage.cache_read_input_tokens || 0),
        tokensOut: usage.output_tokens || 0
    };
};

const callOpenAi = async ({ model, system, messages, maxTokens }) => {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) throw new AiProviderError('OPENAI_API_KEY is not configured', 'AI_NOT_CONFIGURED');

    const { data } = await axios.post(
        'https://api.openai.com/v1/chat/completions',
        {
            model,
            max_completion_tokens: maxTokens,
            messages: [{ role: 'system', content: system }, ...messages]
        },
        {
            timeout: REQUEST_TIMEOUT_MS,
            headers: { Authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' }
        }
    );

    const usage = data.usage || {};

    return {
        text: (data.choices?.[0]?.message?.content || '').trim(),
        tokensIn: usage.prompt_tokens || 0,
        tokensOut: usage.completion_tokens || 0
    };
};

const PROVIDERS = { anthropic: callAnthropic, openai: callOpenAi };

const generateReply = async ({ provider, ...request }) => {
    const call = PROVIDERS[provider];
    if (!call) throw new AiProviderError(`Unsupported AI provider: ${provider}`, 'AI_NOT_CONFIGURED');

    try {
        const result = await call(request);
        if (!result.text) throw new AiProviderError('Empty reply from provider');
        return result;
    } catch (error) {
        if (error instanceof AiProviderError) throw error;
        throw new AiProviderError(error.response?.data?.error?.message || error.message);
    }
};

module.exports = { generateReply, AiProviderError };
