const Coupon = require("../models/E-comm/Coupon");
const Cart = require("../models/E-comm/Cart");
const User = require("../models/User");
const ConsultationCoupon = require("../models/Coupon/ConsultationCoupon");
const couponEngine = require("./couponEngine");

const consultationSummary = (coupon) => ({
    _id: coupon._id,
    kind: "consultation",
    code: coupon.code,
    title: `₹${coupon.amount} free consultation credit`,
    description: "Credit is added to your wallet and can be used on chat or call with astrologers.",
    amount: coupon.amount,
    validTill: coupon.expiryDate || null,
    offerText: `₹${coupon.amount} added to your wallet`,
    criteria: ["First-time users only", "One claim per user"],
});

const consultationAvailable = (coupon, now = new Date()) =>
    Boolean(coupon && coupon.isActive && (!coupon.expiryDate || now <= coupon.expiryDate));

const loadCoupon = async (banner) => {
    if (banner.redirectType !== "coupon" || !banner.couponCode) return null;

    if (banner.couponKind === "consultation") {
        const coupon = await ConsultationCoupon.findOne({ code: banner.couponCode });
        if (!consultationAvailable(coupon)) return null;
        return { kind: "consultation", doc: coupon, summary: consultationSummary(coupon) };
    }

    const coupon = await Coupon.findOne({ code: banner.couponCode });
    if (!coupon || couponEngine.checkWindow(coupon)) return null;
    return { kind: "shop", doc: coupon, summary: couponEngine.summary(coupon) };
};

const attachCoupons = async (banners) => {
    const result = [];
    for (const banner of banners) {
        const plain = banner.toObject ? banner.toObject() : { ...banner };
        if (plain.redirectType === "coupon") {
            const loaded = await loadCoupon(plain);
            if (!loaded) continue;
            plain.coupon = loaded.summary;
        }
        result.push(plain);
    }
    return result;
};

const eligibilityFor = async (loaded, userId) => {
    if (loaded.kind === "consultation") {
        const user = await User.findById(userId).select("hasClaimedFirstCoupon");
        if (!user) return { eligible: false, reason: "User not found." };
        if (user.hasClaimedFirstCoupon) {
            return { eligible: false, reason: "You have already claimed your first-time bonus." };
        }
        if (loaded.doc.usedBy.some((id) => String(id) === String(userId))) {
            return { eligible: false, reason: "You have already used this coupon." };
        }
        return { eligible: true, reason: null };
    }

    const cart = await Cart.findOne({ user: userId });
    const lines = (cart ? cart.items : []).map((item) => ({
        productId: item.product,
        price: item.price,
        quantity: item.quantity,
    }));
    const result = await couponEngine.evaluate(loaded.doc, { userId, lines });
    return {
        eligible: result.eligible,
        reason: result.reason,
        discountPreview: result.discount || 0,
        cartHasItems: lines.length > 0,
        needsCart: Boolean(result.needsCart),
    };
};

module.exports = {
    loadCoupon,
    attachCoupons,
    eligibilityFor,
    consultationSummary,
    consultationAvailable,
};
