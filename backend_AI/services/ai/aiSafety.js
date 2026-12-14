const MAX_MESSAGE_LENGTH = 300;

const CRISIS_PATTERNS = [
    /\b(suicide|suicidal|kill myself|end my life|want to die|wanna die|take my own life|self[- ]?harm|hurt myself|no reason to live|better off dead)\b/i,
    /\b(mar jana chahta|mar jaana chahta|marna chahta|marna chahti|jaan de dun|khud ko khatam|zindagi khatam)\b/i,
    /(आत्महत्या|मरना चाहता|मरना चाहती|जान दे दू|खुद को खत्म|जीना नहीं चाहता|जीना नहीं चाहती)/
];

const SUPPORTED_LANGUAGES = ['en', 'hi', 'bn', 'gu', 'mr', 'ta', 'te'];

const sanitizeUserText = (value) => {
    if (typeof value !== 'string') return '';
    return value
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, MAX_MESSAGE_LENGTH);
};

const detectCrisis = (text) => CRISIS_PATTERNS.some((pattern) => pattern.test(text));

const normalizeLanguage = (value) => {
    const code = typeof value === 'string' ? value.trim().toLowerCase().slice(0, 2) : '';
    return SUPPORTED_LANGUAGES.includes(code) ? code : 'en';
};

module.exports = { sanitizeUserText, detectCrisis, normalizeLanguage, MAX_MESSAGE_LENGTH, SUPPORTED_LANGUAGES };
