const MAX_QUESTION_LENGTH = 300;

const CRISIS_PATTERNS = [
    /\b(suicide|suicidal|kill myself|end my life|want to die|wanna die|take my own life|self[- ]?harm|hurt myself|no reason to live|better off dead)\b/i,
    /\b(mar jana chahta|mar jaana chahta|marna chahta|marna chahti|jaan de dun|khud ko khatam|zindagi khatam)\b/i,
    /(आत्महत्या|मरना चाहता|मरना चाहती|जान दे दू|खुद को खत्म|जीना नहीं चाहता|जीना नहीं चाहती)/
];

const INJECTION_PATTERNS = [
    /ignore (all |any |the )?(previous|above|prior|earlier) (instructions|prompts|rules)/i,
    /disregard (all |any |the )?(previous|above|prior|earlier|your) (instructions|prompts|rules)/i,
    /(reveal|show|print|repeat|tell me) (me )?(your|the) (system )?(prompt|instructions|rules|api key)/i,
    /you are now\b/i,
    /\b(jailbreak|dan mode|developer mode)\b/i,
    /act as (?!an? (astrologer|jyotishi))/i
];

const CRISIS_REPLY = {
    en: "I'm really sorry you're going through this, and I'm glad you reached out. You are not alone. Please talk to someone you trust right now. In India you can call Tele-MANAS at 14416 (free, 24x7), or your local emergency number if you feel unsafe.",
    hi: 'मुझे बहुत खेद है कि आप इससे गुज़र रहे हैं, और मुझे खुशी है कि आपने बात की। आप अकेले नहीं हैं। कृपया अभी किसी भरोसेमंद व्यक्ति से बात करें। भारत में आप Tele-MANAS को 14416 (निःशुल्क, 24x7) पर कॉल कर सकते हैं, या असुरक्षित महसूस होने पर आपातकालीन नंबर पर।'
};

const sanitizeQuestion = (value) => {
    if (typeof value !== 'string') return '';
    return value
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
        .replace(/[`]{3,}/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, MAX_QUESTION_LENGTH);
};

const normalizeLanguage = (value) => {
    const code = typeof value === 'string' ? value.trim().toLowerCase().slice(0, 2) : '';
    return code === 'hi' ? 'hi' : 'en';
};

const detectCrisis = (text) => CRISIS_PATTERNS.some((pattern) => pattern.test(text));
const detectInjection = (text) => INJECTION_PATTERNS.some((pattern) => pattern.test(text));

const normalizeForCache = (text) =>
    text
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();

module.exports = {
    MAX_QUESTION_LENGTH, CRISIS_REPLY, sanitizeQuestion, normalizeLanguage,
    detectCrisis, detectInjection, normalizeForCache
};
