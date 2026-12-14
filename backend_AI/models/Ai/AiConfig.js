const mongoose = require('mongoose');

const DEFAULT_CRISIS_REPLY =
    "I'm really sorry you're going through this, and I'm glad you reached out. You are not alone. " +
    'Please talk to someone you trust right now. In India you can call Tele-MANAS at 14416 (free, 24x7), ' +
    'or contact your local emergency number if you feel unsafe.';

const aiConfigSchema = new mongoose.Schema(
    {
        key: { type: String, default: 'default', unique: true },
        enabled: { type: Boolean, default: true },
        provider: { type: String, enum: ['anthropic', 'openai'], default: 'anthropic' },
        model: { type: String, default: 'claude-haiku-5-5', trim: true },
        maxOutputTokens: { type: Number, default: 350, min: 50, max: 1000 },
        historyMessages: { type: Number, default: 6, min: 0, max: 20 },
        temperature: { type: Number, default: 0.4, min: 0, max: 1 },
        guestFreeMessages: { type: Number, default: 2, min: 0, max: 100 },
        userFreeMessages: { type: Number, default: 3, min: 0, max: 100 },
        dailyCap: { type: Number, default: 30, min: 1, max: 1000 },
        cacheTtlMinutes: { type: Number, default: 360, min: 0, max: 10080 },
        inputPricePerMillion: { type: Number, default: 0.1, min: 0 },
        outputPricePerMillion: { type: Number, default: 0.5, min: 0 },
        systemPromptExtra: { type: String, default: '', maxlength: 2000 },
        crisisReply: { type: String, default: DEFAULT_CRISIS_REPLY, maxlength: 1000 },
        consentVersion: { type: String, default: '1', trim: true }
    },
    { timestamps: true }
);

const AiConfig = mongoose.model('AiConfig', aiConfigSchema);

AiConfig.DEFAULT_CRISIS_REPLY = DEFAULT_CRISIS_REPLY;

module.exports = AiConfig;
