const Coupon = require("../../models/E-comm/Coupon");
const Cart = require("../../models/E-comm/Cart");
const couponEngine = require("../../services/couponEngine");

const cartLines = (cart) =>
    (cart ? cart.items : []).map((item) => ({
        productId: item.product,
        price: item.price,
        quantity: item.quantity,
    }));

// ======================================
// Get Available Coupons
// ======================================
exports.getAvailableCoupons = async (req, res) => {
    try {
        const today = new Date();
        const userId = req.user.id;

        const coupons = await Coupon.find({
            isActive: true,
            isPublic: { $ne: false },
            $or: [{ appliesTo: "shop" }, { appliesTo: { $exists: false } }],
            startDate: { $lte: today },
            endDate: { $gte: today },
        }).sort({ createdAt: -1 });

        const cart = await Cart.findOne({ user: userId });
        const lines = cartLines(cart);

        const data = [];
        for (const coupon of coupons) {
            const result = await couponEngine.evaluate(coupon, { userId, lines });
            if (!result.eligible && /already used|usage limit|first order/i.test(result.reason || "")) {
                continue;
            }
            data.push({
                ...coupon.toObject(),
                offerText: couponEngine.offerText(coupon),
                criteria: couponEngine.criteriaList(coupon),
                eligible: result.eligible,
                ineligibleReason: result.eligible ? null : result.reason,
                discountPreview: result.discount || 0,
            });
        }

        return res.status(200).json({
            success: true,
            count: data.length,
            data,
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};


// ======================================
// Apply Coupon
// ======================================
exports.applyCoupon = async (req, res) => {
    try {
        const { code } = req.body;

        if (!code) {
            return res.status(400).json({
                success: false,
                message: "Coupon code is required.",
            });
        }

        const cart = await Cart.findOne({ user: req.user.id });

        if (!cart || cart.items.length === 0) {
            return res.status(400).json({
                success: false,
                message: "Your cart is empty.",
            });
        }

        const result = await couponEngine.evaluateByCode(code, {
            userId: req.user.id,
            lines: cartLines(cart),
        });

        if (!result.coupon) {
            return res.status(404).json({
                success: false,
                message: "Invalid coupon.",
            });
        }

        if (!result.eligible) {
            return res.status(400).json({
                success: false,
                message: result.reason,
            });
        }

        const totalAmount = result.subtotal;

        return res.status(200).json({
            success: true,
            message: "Coupon applied successfully.",
            data: {
                couponId: result.coupon._id,
                couponCode: result.coupon.code,
                discount: result.discount,
                totalAmount,
                finalAmount: Math.max(totalAmount - result.discount, 0),
            },
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};


// ======================================
// Remove Coupon
// ======================================
exports.removeCoupon = async (req, res) => {
    try {
        return res.status(200).json({
            success: true,
            message: "Coupon removed successfully.",
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};


// ======================================
// Validate Coupon
// ======================================
exports.validateCoupon = async (req, res) => {
    try {
        const { code } = req.body;

        if (!code) {
            return res.status(400).json({
                success: false,
                message: "Coupon code is required.",
            });
        }

        const result = await couponEngine.evaluateByCode(code, {
            userId: req.user.id,
        });

        if (!result.coupon) {
            return res.status(404).json({
                success: false,
                message: "Coupon not found.",
            });
        }

        if (!result.eligible) {
            return res.status(400).json({
                success: false,
                message: result.reason,
            });
        }

        return res.status(200).json({
            success: true,
            message: "Coupon is valid.",
            data: result.coupon,
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};
