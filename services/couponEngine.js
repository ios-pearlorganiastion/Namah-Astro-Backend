const Coupon = require("../models/E-comm/Coupon");
const Order = require("../models/E-comm/Order");
const Product = require("../models/E-comm/Product");

const round2 = (value) => Math.round(value * 100) / 100;

const inr = (value) => `₹${Number.isInteger(value) ? value : value.toFixed(2)}`;

const findByCode = async (code) => {
    if (typeof code !== "string" || !code.trim()) return null;
    return Coupon.findOne({ code: code.trim().toUpperCase(), isActive: true });
};

const checkWindow = (coupon, now = new Date()) => {
    if (!coupon || !coupon.isActive) return "Invalid coupon.";
    if (now < coupon.startDate) return "This coupon is not active yet.";
    if (now > coupon.endDate) return "Coupon has expired.";
    if (coupon.usageLimit > 0 && coupon.usedCount >= coupon.usageLimit) {
        return "Coupon usage limit exceeded.";
    }
    return null;
};

const checkUser = async (coupon, userId) => {
    if (!userId) return null;

    if (coupon.perUserLimit > 0) {
        const used = await Order.countDocuments({
            user: userId,
            "coupon.code": coupon.code,
            orderStatus: { $ne: "Cancelled" },
        });
        if (used >= coupon.perUserLimit) {
            return coupon.perUserLimit === 1
                ? "You have already used this coupon."
                : "You have reached the usage limit for this coupon.";
        }
    }

    if (coupon.newUsersOnly) {
        const previous = await Order.countDocuments({
            user: userId,
            orderStatus: { $ne: "Cancelled" },
        });
        if (previous > 0) return "This coupon is valid on your first order only.";
    }

    return null;
};

const withCategories = async (lines, coupon) => {
    if (!coupon.applicableCategories || coupon.applicableCategories.length === 0) {
        return lines;
    }
    const missing = lines
        .filter((line) => !line.category && line.productId)
        .map((line) => line.productId);
    if (missing.length === 0) return lines;

    const products = await Product.find({ _id: { $in: missing } }).select("category");
    const byId = new Map(products.map((p) => [String(p._id), p.category]));
    return lines.map((line) =>
        line.category ? line : { ...line, category: byId.get(String(line.productId)) }
    );
};

const calculate = async (coupon, lines) => {
    const subtotal = round2(
        lines.reduce((sum, line) => sum + line.price * line.quantity, 0)
    );

    if (subtotal < coupon.minimumOrderAmount) {
        return {
            reason: `Minimum order amount is ${inr(coupon.minimumOrderAmount)}.`,
            subtotal,
        };
    }

    let base = subtotal;
    const restricted = coupon.applicableCategories && coupon.applicableCategories.length > 0;

    if (restricted) {
        const allowed = new Set(coupon.applicableCategories.map(String));
        const scoped = await withCategories(lines, coupon);
        base = round2(
            scoped
                .filter((line) => line.category && allowed.has(String(line.category)))
                .reduce((sum, line) => sum + line.price * line.quantity, 0)
        );
        if (base <= 0) {
            return {
                reason: "This coupon applies only to selected product categories.",
                subtotal,
            };
        }
    }

    let discount;
    if (coupon.discountType === "PERCENTAGE") {
        discount = (base * coupon.discountValue) / 100;
        if (coupon.maximumDiscount > 0 && discount > coupon.maximumDiscount) {
            discount = coupon.maximumDiscount;
        }
    } else {
        discount = coupon.discountValue;
    }

    discount = round2(Math.max(Math.min(discount, base), 0));
    return { discount, subtotal, eligibleSubtotal: base };
};

const evaluate = async (coupon, { userId, lines = [] } = {}) => {
    const scope = Array.isArray(coupon.appliesTo) && coupon.appliesTo.length > 0 ? coupon.appliesTo : ["shop"];
    if (!scope.includes("shop")) return { eligible: false, reason: "This coupon is for consultations only." };

    const windowError = checkWindow(coupon);
    if (windowError) return { eligible: false, reason: windowError };

    const userError = await checkUser(coupon, userId);
    if (userError) return { eligible: false, reason: userError };

    if (lines.length === 0) {
        return { eligible: true, reason: null, discount: 0, needsCart: true };
    }

    const result = await calculate(coupon, lines);
    if (result.reason) return { eligible: false, reason: result.reason, subtotal: result.subtotal };

    return {
        eligible: true,
        reason: null,
        discount: result.discount,
        subtotal: result.subtotal,
        eligibleSubtotal: result.eligibleSubtotal,
    };
};

const evaluateByCode = async (code, options) => {
    const coupon = await findByCode(code);
    if (!coupon) return { eligible: false, reason: "Invalid coupon.", coupon: null };
    const result = await evaluate(coupon, options);
    return { ...result, coupon };
};

const consumeUsage = async (coupon) => {
    const result = await Coupon.updateOne(
        {
            _id: coupon._id,
            $or: [
                { usageLimit: 0 },
                { $expr: { $lt: ["$usedCount", "$usageLimit"] } },
            ],
        },
        { $inc: { usedCount: 1 } }
    );
    return (result.modifiedCount ?? result.nModified ?? 0) > 0;
};

const offerText = (coupon) => {
    const parts = [];
    if (coupon.discountType === "PERCENTAGE") {
        let text = `${coupon.discountValue}% off`;
        if (coupon.maximumDiscount > 0) text += ` up to ${inr(coupon.maximumDiscount)}`;
        parts.push(text);
    } else {
        parts.push(`${inr(coupon.discountValue)} off`);
    }
    if (coupon.minimumOrderAmount > 0) parts.push(`on orders above ${inr(coupon.minimumOrderAmount)}`);
    return parts.join(" ");
};

const criteriaList = (coupon) => {
    const list = [];
    if (coupon.minimumOrderAmount > 0) list.push(`Minimum order ${inr(coupon.minimumOrderAmount)}`);
    if (coupon.newUsersOnly) list.push("First order only");
    if (coupon.perUserLimit > 0) {
        list.push(coupon.perUserLimit === 1 ? "One use per user" : `${coupon.perUserLimit} uses per user`);
    }
    if (coupon.applicableCategories && coupon.applicableCategories.length > 0) {
        list.push("Selected categories only");
    }
    return list;
};

const summary = (coupon) => ({
    _id: coupon._id,
    kind: "shop",
    code: coupon.code,
    title: coupon.title,
    description: coupon.description || "",
    discountType: coupon.discountType,
    discountValue: coupon.discountValue,
    minimumOrderAmount: coupon.minimumOrderAmount || 0,
    maximumDiscount: coupon.maximumDiscount || 0,
    validTill: coupon.endDate,
    offerText: offerText(coupon),
    criteria: criteriaList(coupon),
});

module.exports = {
    findByCode,
    checkWindow,
    checkUser,
    calculate,
    evaluate,
    evaluateByCode,
    consumeUsage,
    offerText,
    criteriaList,
    summary,
};
