const EarningLedger = require('../../models/Commission/EarningLedger');
const Partner = require('../../models/Partner/Partner');
const User = require('../../models/User');
const { getEngineMode, resolveRule, computeSplit, toPaise } = require('./commissionService');
const consultCoupons = require('../consultCouponService');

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
        alreadySettled: false,
        couponDiscount: 0
    };
};

const creditAdminWallet = async (rupees, session) => {
    if (!(rupees > 0)) return false;
    const options = { sort: { createdAt: 1 }, new: true };
    if (session) options.session = session;
    const admin = await User.findOneAndUpdate({ role: 'admin' }, { $inc: { walletBalance: rupees } }, options);
    if (!admin) {
        console.error('Commission: no admin user found, admin share was recorded in the ledger only.');
        return false;
    }
    return true;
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
    creditAdmin = true,
    session = null
}) => {
    const gross = Number(grossAmount) || 0;
    const legacyPartner = legacyPartnerAmount === undefined ? gross : Number(legacyPartnerAmount) || 0;
    let mode = 'off';
    let couponHold = null;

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
                    alreadySettled: true,
                    couponDiscount: 0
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
        const split = computeSplit(grossPaise, commissionPct);
        const partnerPaise = split.partnerPaise;
        let adminPaise = split.adminPaise;

        if (mode === 'live' && userId) {
            couponHold = await consultCoupons.consumeAtSettlement({
                userId,
                serviceType,
                grossPaise,
                adminPaise,
                sourceType,
                sourceId,
                session: session || null
            });
            if (couponHold) adminPaise -= couponHold.discountPaise;
        }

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
            couponDiscountPaise: couponHold ? couponHold.discountPaise : 0,
            couponClaimId: couponHold ? couponHold.claimId : null,
            mode
        };

        const useSession = mode === 'live' && session;
        try {
            await EarningLedger.create([row], useSession ? { session } : undefined);
        } catch (error) {
            if (couponHold && !useSession) {
                await consultCoupons.restore(couponHold.claimId, null);
                couponHold = null;
            }
            if (error && error.code === 11000) {
                return { ...legacyResult(gross, legacyPartner), mode, alreadySettled: true };
            }
            if (useSession) throw error;
            console.error('Earning ledger write failed:', error.message);
            return { ...legacyResult(gross, legacyPartner), mode: 'off', alreadySettled: false };
        }

        if (mode === 'shadow') return { ...legacyResult(gross, legacyPartner), mode, alreadySettled: false };

        if (creditAdmin && adminPaise > 0) {
            let credited = false;
            if (useSession) {
                credited = await creditAdminWallet(fromPaise(adminPaise), session);
            } else {
                try {
                    credited = await creditAdminWallet(fromPaise(adminPaise), null);
                } catch (error) {
                    console.error('Admin commission credit failed:', error.message);
                }
            }
            if (credited) {
                await EarningLedger.updateOne(
                    { sourceType, sourceId },
                    { $set: { adminCredited: true } },
                    useSession ? { session } : undefined
                );
            }
        }

        return {
            partnerAmount: fromPaise(partnerPaise),
            adminAmount: fromPaise(adminPaise),
            commissionPct,
            mode,
            alreadySettled: false,
            couponDiscount: couponHold ? fromPaise(couponHold.discountPaise) : 0
        };
    } catch (error) {
        if (couponHold && !session) {
            await consultCoupons.restore(couponHold.claimId, null).catch(() => {});
        }
        if (mode === 'live' && session) throw error;
        console.error('Settlement failed, using legacy amounts:', error.message);
        return legacyResult(gross, legacyPartner);
    }
};

module.exports = { settleService, serviceTypeFromBookingMode, legacyResult };
