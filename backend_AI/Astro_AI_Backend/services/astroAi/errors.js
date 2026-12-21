class AstroAiError extends Error {
    constructor(code, status, extra = {}) {
        super(code);
        this.code = code;
        this.status = status;
        this.extra = extra;
    }
}

const MESSAGES = {
    AI_DISABLED: {
        en: 'AI astrologer is taking a short break. Please try again later.',
        hi: 'AI ज्योतिषी अभी विश्राम पर है। कृपया कुछ देर बाद प्रयास करें।'
    },
    AI_DAILY_LIMIT: {
        en: "You've used today's free questions. They reset at midnight, or you can talk to an astrologer right now.",
        hi: 'आज के निःशुल्क प्रश्न पूरे हो गए। वे आधी रात को रीसेट होंगे, या आप अभी किसी ज्योतिषी से बात कर सकते हैं।'
    },
    AI_MONTHLY_LIMIT: {
        en: "You've used this month's free questions. They reset next month, or you can talk to an astrologer right now.",
        hi: 'इस महीने के निःशुल्क प्रश्न पूरे हो गए। वे अगले महीने रीसेट होंगे, या आप अभी किसी ज्योतिषी से बात कर सकते हैं।'
    },
    AI_BUSY: {
        en: 'Our AI astrologer is very busy right now. Please try again in a little while.',
        hi: 'हमारा AI ज्योतिषी अभी बहुत व्यस्त है। कृपया थोड़ी देर बाद प्रयास करें।'
    },
    AI_UNAVAILABLE: {
        en: 'Our AI astrologer is unavailable right now. Please try again in a little while.',
        hi: 'हमारा AI ज्योतिषी अभी उपलब्ध नहीं है। कृपया थोड़ी देर बाद प्रयास करें।'
    },
    KUNDLI_NOT_FOUND: {
        en: 'Please generate your Kundli first, then ask for a reading.',
        hi: 'कृपया पहले अपनी कुंडली बनाएं, फिर रीडिंग माँगें।'
    },
    KUNDLI_INCOMPLETE: {
        en: 'Your Kundli data is incomplete. Please regenerate it.',
        hi: 'आपकी कुंडली का डेटा अधूरा है। कृपया उसे दोबारा बनाएं।'
    },
    INVALID_MESSAGE: {
        en: 'Please type a question (up to 300 characters).',
        hi: 'कृपया अपना प्रश्न लिखें (अधिकतम 300 अक्षर)।'
    },
    OFF_TOPIC_BLOCKED: {
        en: 'I can only help with astrology questions. Please rephrase your question.',
        hi: 'मैं केवल ज्योतिष से जुड़े प्रश्नों में मदद कर सकता हूँ। कृपया प्रश्न बदलकर पूछें।'
    }
};

const messageFor = (code, lang) => {
    const entry = MESSAGES[code];
    if (!entry) return MESSAGES.AI_UNAVAILABLE[lang] || MESSAGES.AI_UNAVAILABLE.en;
    return entry[lang] || entry.en;
};

module.exports = { AstroAiError, messageFor, MESSAGES };
