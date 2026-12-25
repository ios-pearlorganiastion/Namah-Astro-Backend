require('dotenv').config();
const mongoose = require('mongoose');
const { createDraftRun } = require('../services/payout/payoutService');
const { previousPeriod } = require('../services/payout/payoutSettingsService');

const argValue = (name) => {
    const hit = process.argv.slice(2).find((a) => a.startsWith(`--${name}=`));
    return hit ? hit.slice(name.length + 3) : null;
};

(async () => {
    try {
        await mongoose.connect(process.env.MONGODB_URI);
        const period = argValue('period') || previousPeriod();
        const adminId = argValue('admin') || null;
        const outcome = await createDraftRun({ adminId, period });
        if (outcome.error) {
            console.error(`Not created: ${outcome.error.message}`);
            process.exitCode = 1;
        } else {
            console.log(`Draft ${outcome.run.code} created for ${period}. Review and approve it in the admin panel.`);
        }
    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
})();
