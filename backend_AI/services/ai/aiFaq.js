const INTENTS = [
    {
        test: (t) => /^(hi+|hello+|hey+|namaste|namaskar|good (morning|evening|afternoon))\b[\s!.]*$/.test(t),
        en: 'Namaste! I am your Astro Assistant. Ask me about your horoscope, love, career or spiritual guidance.',
        hi: 'नमस्ते! मैं आपका एस्ट्रो असिस्टेंट हूँ। राशिफल, प्रेम, करियर या आध्यात्मिक मार्गदर्शन के बारे में पूछिए।'
    },
    {
        test: (t) => /^(thanks|thank you|thx|shukriya|dhanyavad|धन्यवाद|शुक्रिया)\b/.test(t),
        en: 'You are most welcome! Ask me anything else whenever you like.',
        hi: 'आपका स्वागत है! जब चाहें कुछ और पूछ सकते हैं।'
    },
    {
        test: (t) => /(recharge|add money|top ?up|wallet)/.test(t) && /(how|kaise|where|kahan|कैसे)/.test(t),
        en: 'To add money, open the Profile tab or the menu, tap Wallet, choose an amount and pay securely.',
        hi: 'पैसे जोड़ने के लिए प्रोफ़ाइल टैब या मेन्यू में वॉलेट खोलें, राशि चुनें और सुरक्षित भुगतान करें।'
    },
    {
        test: (t) => /(pooja|puja|पूजा)/.test(t) && /(book|booking|kaise|how|बुक)/.test(t),
        en: 'Open the Pooja tab, choose a pooja, pick a pandit, select your date and time and confirm the booking.',
        hi: 'पूजा टैब खोलें, पूजा चुनें, पंडित चुनें, तारीख और समय चुनकर बुकिंग कन्फ़र्म करें।'
    },
    {
        test: (t) => /(talk|chat|call|baat)/.test(t) && /(astrologer|guru|expert|ज्योतिषी|गुरु)/.test(t) && /(how|kaise|कैसे|can i|want)/.test(t),
        en: 'Open the Experts tab, choose an astrologer or guru who is online, and tap Chat or Call.',
        hi: 'एक्सपर्ट्स टैब खोलें, ऑनलाइन ज्योतिषी या गुरु चुनें और चैट या कॉल दबाएँ।'
    },
    {
        test: (t) => /(refund|cancel)/.test(t) && /(how|kaise|where|policy|कैसे)/.test(t),
        en: 'You can cancel a booking from My Bookings. Refunds follow the cancellation policy shown at checkout.',
        hi: 'आप माय बुकिंग्स से बुकिंग रद्द कर सकते हैं। रिफंड चेकआउट पर दिखाई गई नीति के अनुसार होगा।'
    },
    {
        test: (t) => /(contact|support|customer care|complaint)/.test(t) && /(how|kaise|where|कैसे)/.test(t),
        en: 'Open Help & Support from the menu to reach our team or raise a ticket.',
        hi: 'हमारी टीम से संपर्क करने या टिकट बनाने के लिए मेन्यू में हेल्प और सपोर्ट खोलें।'
    }
];

const matchFaq = (text, language) => {
    const normalized = String(text || '').toLowerCase().trim();
    if (!normalized) return null;
    const intent = INTENTS.find((candidate) => candidate.test(normalized));
    if (!intent) return null;
    return language === 'hi' ? intent.hi : intent.en;
};

module.exports = { matchFaq };
