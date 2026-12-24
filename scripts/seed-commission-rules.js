require('dotenv').config();
const mongoose = require('mongoose');
const CommissionRule = require('../models/Commission/CommissionRule');
const CommissionConfig = require('../models/Partner/CommissionConfig');

const args = process.argv.slice(2);
const valueOf = (flag) => {
    const index = args.indexOf(flag);
    return index === -1 ? null : args[index + 1];
};

const main = async () => {
    const globalPct = valueOf('--global');
    const importLegacy = args.includes('--import-legacy');

    if (globalPct === null && !importLegacy) {
        console.error('Usage: node scripts/seed-commission-rules.js [--global <percent>] [--import-legacy]');
        process.exit(1);
    }

    await mongoose.connect(process.env.MONGODB_URI);

    if (globalPct !== null) {
        const percentage = Number(globalPct);
        if (!Number.isFinite(percentage) || percentage < 0 || percentage > 100) {
            console.error('--global must be between 0 and 100');
            process.exit(1);
        }
        const existing = await CommissionRule.findOne({ active: true, serviceType: null, partnerKind: null, partnerId: null });
        if (existing) {
            console.log(`A global rule already exists (${existing.percentage}%). Change it from the admin API instead.`);
        } else {
            await CommissionRule.create({ percentage, note: 'Seeded global default' });
            console.log(`Created global default of ${percentage}%.`);
        }
    }

    if (importLegacy) {
        const configs = await CommissionConfig.find({ commissionPercentage: { $gt: 0 } }).lean();
        let created = 0;
        for (const config of configs) {
            const exists = await CommissionRule.exists({ active: true, partnerId: config.partnerId, serviceType: null });
            if (exists) continue;
            await CommissionRule.create({
                partnerId: config.partnerId,
                percentage: config.commissionPercentage,
                note: 'Imported from the old per-astrologer commission'
            });
            created += 1;
        }
        console.log(`Imported ${created} per-astrologer rule(s) from the old commission settings.`);
    }

    await mongoose.disconnect();
};

main().catch((error) => {
    console.error(error.message);
    process.exit(1);
});
