const Coupon = require("../models/E-comm/Coupon");
const Claim = require("../models/Consult/ConsultCouponClaim");
const EarningLedger = require("../models/Commission/EarningLedger");
const couponEngine = require("./couponEngine");

const SERVICES = ["chat", "call", "video"];

const toPaise = (rupees) => Math.round(Number(rupees || 0) * 100);

const services = (coupon) =>
    (Array.isArray(coupon && coupon.appliesTo) ? coupon.appliesTo : []).filter((s) => SERVICES.includes(s));

const coversService = (coupon, serviceType) => services(coupon).includes(serviceType);

const isConsultCoupon = (coupon) => services(coupon).length > 0;

const discountPaise = (coupon, grossPaise) => {
    if (!coupon || grossPaise <= 0) return 0;
    if (toPaise(coupon.minimumOrderAmount) > grossPaise) return 0;

    let discount;
    if (coupon.discountType === "PERCENTAGE") {
        discount = Math.floor((grossPaise * Number(coupon.discountValue || 0)) / 100);
        const cap = toPaise(coupon.maximumDiscount);
        if (cap > 0) discount = Math.min(discount, cap);
    } else {
        discount = toPaise(coupon.discountValue);
    }
    return Math.max(0, Math.min(discount, grossPaise));
};

const usedCount = (userId, couponId) => Claim.countDocuments({ userId, couponId, status: "used" });

const checkUser = async (coupon, userId) => {
    if (coupon.perUserLimit > 0 && (await usedCount(userId, coupon._id)) >= coupon.perUserLimit) {
        return coupon.perUserLimit === 1
            ? "You have already used this coupon."
            : "You have reached the usage limit for this coupon.";
    }
    if (coupon.newUsersOnly) {
        const previous = await EarningLedger.countDocuments({ userId, serviceType: { $in: SERVICES } });
        if (previous > 0) return "This coupon is valid on your first consultation only.";
    }
    return null;
};

const describe = (coupon) => ({
    _id: coupon._id,
    kind: "consult",
    code: coupon.code,
    title: coupon.title,
    description: coupon.description || "",
    discountType: coupon.discountType,
    discountValue: coupon.discountValue,
    minimumOrderAmount: coupon.minimumOrderAmount || 0,
    maximumDiscount: coupon.maximumDiscount || 0,
    appliesTo: services(coupon),
    validTill: coupon.endDate,
    offerText: couponEngine.offerText(coupon).replace("orders", "consultations"),
});

const listForUser = async (userId) => {
    const now = new Date();
    const coupons = await Coupon.find({
        isActive: true,
        isPublic: { $ne: false },
        startDate: { $lte: now },
        endDate: { $gte: now },
        appliesTo: { $in: SERVICES },
    }).sort({ createdAt: -1 });

    const active = await Claim.findOne({ userId, status: "claimed" }).lean();
    const data = [];
    for (const coupon of coupons) {
        if (couponEngine.checkWindow(coupon, now)) continue;
        if (await checkUser(coupon, userId)) continue;
        data.push({ ...describe(coupon), applied: Boolean(active && String(active.couponId) === String(coupon._id)) });
    }
    return data;
};

const activeClaim = async (userId) => {
    const claim = await Claim.findOne({ userId, status: "claimed" }).sort({ claimedAt: -1 });
    if (!claim) return null;
    const coupon = await Coupon.findById(claim.couponId);
    if (!coupon || !coupon.isActive || couponEngine.checkWindow(coupon)) {
        claim.status = "released";
        await claim.save();
        return null;
    }
    return { claim, coupon };
};

const claim = async (userId, code) => {
    const coupon = await couponEngine.findByCode(code);
    if (!coupon || !isConsultCoupon(coupon)) return { ok: false, reason: "Invalid coupon." };

    const windowError = couponEngine.checkWindow(coupon);
    if (windowError) return { ok: false, reason: windowError };

    const userError = await checkUser(coupon, userId);
    if (userError) return { ok: false, reason: userError };

    await Claim.updateMany({ userId, status: "claimed" }, { $set: { status: "released" } });
    await Claim.create({ userId, couponId: coupon._id, code: coupon.code });
    return { ok: true, coupon };
};

const release = async (userId) => {
    await Claim.updateMany({ userId, status: "claimed" }, { $set: { status: "released" } });
};

const consumeAtSettlement = async (params) => {
    try {
        return await applyClaim(params);
    } catch (error) {
        console.error("Consultation coupon skipped:", error.message);
        return null;
    }
};

const applyClaim = async ({ userId, serviceType, grossPaise, adminPaise, sourceType, sourceId, session }) => {
    if (!userId || adminPaise <= 0 || grossPaise <= 0) return null;

    const query = Claim.findOne({ userId, status: "claimed" }).sort({ claimedAt: -1 });
    if (session) query.session(session);
    const pending = await query;
    if (!pending) return null;

    const couponQuery = Coupon.findById(pending.couponId);
    if (session) couponQuery.session(session);
    const coupon = await couponQuery;
    if (!coupon || !coversService(coupon, serviceType) || couponEngine.checkWindow(coupon)) return null;

    const amount = Math.min(discountPaise(coupon, grossPaise), adminPaise);
    if (amount <= 0) return null;

    const flipped = await Claim.findOneAndUpdate(
        { _id: pending._id, status: "claimed" },
        {
            $set: {
                status: "used",
                usedAt: new Date(),
                serviceType,
                sourceType,
                sourceId,
                discountPaise: amount,
            },
        },
        session ? { session } : undefined
    );
    if (!flipped) return null;

    await couponEngine.consumeUsage(coupon);
    return { claimId: pending._id, couponId: coupon._id, discountPaise: amount };
};

const restore = async (claimId, session) => {
    await Claim.updateOne(
        { _id: claimId, status: "used" },
        { $set: { status: "claimed", usedAt: null, sourceType: null, sourceId: null, discountPaise: 0 } },
        session ? { session } : undefined
    );
};

module.exports = {
    SERVICES,
    coversService,
    isConsultCoupon,
    discountPaise,
    listForUser,
    activeClaim,
    claim,
    release,
    consumeAtSettlement,
    restore,
    describe,
};
