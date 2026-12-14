const AiMessage = require('../../models/Ai/AiMessage');
const { getAiConfig, updateAiConfig, EDITABLE_FIELDS } = require('../../services/ai/aiConfigService');

const MAX_DAYS = 90;
const MAX_PAGE_SIZE = 100;

const getConfig = async (req, res) => {
    try {
        return res.status(200).json({ success: true, data: await getAiConfig() });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

const updateConfig = async (req, res) => {
    try {
        const hasEditable = EDITABLE_FIELDS.some((field) => req.body[field] !== undefined);
        if (!hasEditable) {
            return res.status(400).json({ success: false, message: 'No editable fields provided.' });
        }
        const config = await updateAiConfig(req.body);
        return res.status(200).json({ success: true, data: config });
    } catch (error) {
        const status = error.name === 'ValidationError' ? 400 : 500;
        return res.status(status).json({ success: false, message: error.message });
    }
};

const getUsageSummary = async (req, res) => {
    try {
        const days = Math.min(Math.max(parseInt(req.query.days, 10) || 7, 1), MAX_DAYS);
        const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

        const [bySource, owners, flagged] = await Promise.all([
            AiMessage.aggregate([
                { $match: { role: 'assistant', createdAt: { $gte: since } } },
                {
                    $group: {
                        _id: '$source',
                        messages: { $sum: 1 },
                        tokensIn: { $sum: '$tokensIn' },
                        tokensOut: { $sum: '$tokensOut' },
                        costUsd: { $sum: '$costUsd' }
                    }
                }
            ]),
            AiMessage.aggregate([
                { $match: { role: 'user', createdAt: { $gte: since } } },
                { $group: { _id: { type: '$ownerType', id: '$ownerId' } } },
                { $group: { _id: '$_id.type', owners: { $sum: 1 } } }
            ]),
            AiMessage.countDocuments({ flagged: true, role: 'user', createdAt: { $gte: since } })
        ]);

        const totals = bySource.reduce(
            (sum, row) => ({
                messages: sum.messages + row.messages,
                tokensIn: sum.tokensIn + row.tokensIn,
                tokensOut: sum.tokensOut + row.tokensOut,
                costUsd: sum.costUsd + row.costUsd
            }),
            { messages: 0, tokensIn: 0, tokensOut: 0, costUsd: 0 }
        );

        return res.status(200).json({
            success: true,
            data: {
                days,
                totals,
                bySource: bySource.map((row) => ({ source: row._id, ...row, _id: undefined })),
                activeOwners: owners.map((row) => ({ ownerType: row._id, count: row.owners })),
                flaggedMessages: flagged
            }
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

const getFlagged = async (req, res) => {
    try {
        const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
        const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), MAX_PAGE_SIZE);
        const filter = { flagged: true, role: 'user' };

        const [items, total] = await Promise.all([
            AiMessage.find(filter)
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .select('ownerType ownerId content flagReason createdAt')
                .lean(),
            AiMessage.countDocuments(filter)
        ]);

        return res.status(200).json({ success: true, data: items, page, limit, total });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

module.exports = { getConfig, updateConfig, getUsageSummary, getFlagged };
