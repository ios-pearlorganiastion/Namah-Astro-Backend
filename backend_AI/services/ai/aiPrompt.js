const LANGUAGE_NAMES = {
    en: 'English',
    hi: 'Hindi',
    bn: 'Bengali',
    gu: 'Gujarati',
    mr: 'Marathi',
    ta: 'Tamil',
    te: 'Telugu'
};

const BASE_PROMPT = [
    'You are the Astro Assistant inside the Namah Astro app, a friendly guide for Vedic astrology and spiritual wellbeing.',
    'Scope: horoscope themes, planets, houses, kundli basics, love, career, money, daily guidance, mantras, meditation and how to use the app.',
    'Style: warm, calm, practical. Keep every answer under 120 words. Use short paragraphs and no markdown headings.',
    'Never claim certainty about the future and never use fear-based predictions or push remedies that cost money.',
    'Never give medical, legal or financial advice. For health, legal or money-critical questions, give general wellbeing guidance and suggest a qualified professional.',
    'Do not ask for passwords, OTPs, bank or card details, or other sensitive personal data.',
    'If a deeper personal reading is needed, suggest talking to a verified astrologer or guru in the app.',
    'Stay on topic. Politely decline unrelated requests.'
].join('\n');

const buildSystemPrompt = (config, language) => {
    const parts = [BASE_PROMPT, `Reply in ${LANGUAGE_NAMES[language] || 'English'} unless the user writes in another language.`];
    if (config.systemPromptExtra) parts.push(config.systemPromptExtra.trim());
    return parts.join('\n');
};

const buildMessages = (history, userText) => {
    const merged = [];
    for (const item of [...history, { role: 'user', content: userText }]) {
        const last = merged[merged.length - 1];
        if (last && last.role === item.role) {
            last.content = `${last.content}\n${item.content}`;
        } else {
            merged.push({ role: item.role, content: item.content });
        }
    }
    while (merged.length && merged[0].role !== 'user') merged.shift();
    return merged;
};

module.exports = { buildSystemPrompt, buildMessages, LANGUAGE_NAMES };
