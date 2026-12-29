const EarningLedger = require('../../models/Commission/EarningLedger');
const Partner = require('../../models/Partner/Partner');
const { getEngineMode, resolveRule, computeSplit, toPaise } = require('./commissionService');

const SERVICE_BY_BOOKING_MODE = { Chat: 'chat', 'Voice Call': 'call', 'Video Call': 'video' };

const serviceTypeFromBookingMode = (mode) => SERVICE_BY_BOOKING_MODE[mode] || 'video';

const fromPaise = (paise) => Math.round(paise) / 100;

const legacyResult = (gross, legacyPartnerAmount) => {
    const partnerAmount = fromPaise(toPaise(legacyPartnerAmount));
    return {
        partnerAmount,
        adminAmount: fromPaise(Math.max(0, toPaise(gross) - toPaise(partnerAmount))),
        commissionPct: null,
        mode: 'off',
        alreadySettled: false
    };
};

const settleService = async ({
    sourceType,
    sourceId,
    partnerId,
    userId = null,
    serviceType,
    grossAmount,
    legacyPartnerAmount,
    partnerKind = null,
    session = null
}) => {
    const gross = Number(grossAmount) || 0;
    const legacyPartner = legacyPartnerAmount === undefined ? gross : Number(legacyPartnerAmount) || 0;
    let mode = 'off';

    try {
        mode = await getEngineMode();
        if (mode === 'off' || gross <= 0 || !sourceId || !partnerId) return legacyResult(gross, legacyPartner);

        const existing = await EarningLedger.findOne({ sourceType, sourceId }).lean();
        if (existing) {
            if (mode === 'live') {
                return {
                    partnerAmount: 0,
                    adminAmount: 0,
                    commissionPct: existing.commissionPct,
                    mode,
                    alreadySettled: true
                };
            }
            return { ...legacyResult(gross, legacyPartner), mode, alreadySettled: true };
        }

        let kind = partnerKind;
        if (!kind) {
            const partner = await Partner.findById(partnerId).select('kind').lean();
            kind = partner?.kind === 'guru' ? 'guru' : 'astrologer';
        }

        const rule = await resolveRule({ partnerId, partnerKind: kind, serviceType });
        const commissionPct = rule ? rule.percentage : 0;
        const grossPaise = toPaise(gross);
        const { adminPaise, partnerPaise } = computeSplit(grossPaise, commissionPct);

        const row = {
            sourceType,
            sourceId,
            partnerId,
            userId,
            serviceType,
            partnerKind: kind,
            grossPaise,
            commissionPct,
            adminPaise,
            partnerPaise,
            legacyPartnerPaise: toPaise(legacyPartner),
            ruleId: rule ? rule._id : null,
            ruleMissing: !rule,
            mode
        };

        const useSession = mode === 'live' && session;
        try {
            await EarningLedger.create([row], useSession ? { session } : undefined);
        } catch (error) {
            if (error && error.code === 11000) {
                return { ...legacyResult(gross, legacyPartner), mode, alreadySettled: true };
            }
            if (useSession) throw error;
            console.error('Earning ledger write failed:', error.message);
            return { ...legacyResult(gross, legacyPartner), mode: 'off', alreadySettled: false };
        }

        if (mode === 'shadow') return { ...legacyResult(gross, legacyPartner), mode, alreadySettled: false };

        return {
            partnerAmount: fromPaise(partnerPaise),
            adminAmount: fromPaise(adminPaise),
            commissionPct,
            mode,
            alreadySettled: false
        };
    } catch (error) {
        if (mode === 'live' && session) throw error;
        console.error('Settlement failed, using legacy amounts:', error.message);
        return legacyResult(gross, legacyPartner);
    }
};

module.exports = { settleService, serviceTypeFromBookingMode, legacyResult };
