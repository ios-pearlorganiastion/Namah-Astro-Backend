const Coupon = require("../../../models/E-comm/Coupon");

const validateCouponRules = ({ discountType, discountValue, startDate, endDate }) => {
    if (!["PERCENTAGE", "FIXED"].includes(discountType)) {
        return "Discount type must be PERCENTAGE or FIXED.";
    }
    if (!(Number(discountValue) > 0)) {
        return "Discount value must be greater than zero.";
    }
    if (discountType === "PERCENTAGE" && Number(discountValue) > 100) {
        return "Percentage discount cannot be more than 100.";
    }
    if (new Date(endDate) < new Date(startDate)) {
        return "End date must be after the start date.";
    }
    return null;
};

// ===================================
const cleanScope = (value) => {
    const allowed = ["shop", "chat", "call", "video"];
    const list = (Array.isArray(value) ? value : []).filter((s) => allowed.includes(s));
    return list.length > 0 ? [...new Set(list)] : ["shop"];
};

// Add Coupon
// ===================================
exports.addCoupon = async (req, res) => {
    try {
        const {
            code,
            title,
            description,
            discountType,
            discountValue,
            minimumOrderAmount,
            maximumDiscount,
            usageLimit,
            perUserLimit,
            newUsersOnly,
            applicableCategories,
            isPublic,
            startDate,
            endDate,
            isActive,
            appliesTo,
        } = req.body;

        if (
            !code ||
            !title ||
            !discountType ||
            !discountValue ||
            !startDate ||
            !endDate
        ) {
            return res.status(400).json({
                success: false,
                message: "Required fields are missing.",
            });
        }

        const rangeError = validateCouponRules({
            discountType,
            discountValue,
            startDate,
            endDate,
        });

        if (rangeError) {
            return res.status(400).json({
                success: false,
                message: rangeError,
            });
        }

        const exists = await Coupon.findOne({
            code: code.toUpperCase(),
        });

        if (exists) {
            return res.status(400).json({
                success: false,
                message: "Coupon code already exists.",
            });
        }

        const coupon = await Coupon.create({
            code: code.toUpperCase(),
            title,
            description,
            discountType,
            discountValue,
            minimumOrderAmount,
            maximumDiscount,
            usageLimit,
            perUserLimit,
            newUsersOnly,
            applicableCategories,
            isPublic,
            appliesTo: cleanScope(appliesTo),
            startDate,
            endDate,
            isActive,
        });

        return res.status(201).json({
            success: true,
            message: "Coupon created successfully.",
            data: coupon,
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};


// ===================================
// Get All Coupons
// ===================================
exports.getAllCoupons = async (req, res) => {
    try {

        const coupons = await Coupon.find()
            .sort({ createdAt: -1 });

        return res.status(200).json({
            success: true,
            count: coupons.length,
            data: coupons,
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};


// ===================================
// Get Coupon By ID
// ===================================
exports.getCouponById = async (req, res) => {
    try {

        const coupon = await Coupon.findById(req.params.id);

        if (!coupon) {
            return res.status(404).json({
                success: false,
                message: "Coupon not found.",
            });
        }

        return res.status(200).json({
            success: true,
            data: coupon,
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};


// ===================================
// Update Coupon
// ===================================
exports.updateCoupon = async (req, res) => {
    try {

        const coupon = await Coupon.findById(req.params.id);

        if (!coupon) {
            return res.status(404).json({
                success: false,
                message: "Coupon not found.",
            });
        }

        if (req.body.code) {
            const exists = await Coupon.findOne({
                _id: { $ne: req.params.id },
                code: req.body.code.toUpperCase(),
            });

            if (exists) {
                return res.status(400).json({
                    success: false,
                    message: "Coupon code already exists.",
                });
            }

            coupon.code = req.body.code.toUpperCase();
        }

        coupon.title = req.body.title ?? coupon.title;
        coupon.description = req.body.description ?? coupon.description;
        coupon.discountType = req.body.discountType ?? coupon.discountType;
        coupon.discountValue = req.body.discountValue ?? coupon.discountValue;
        coupon.minimumOrderAmount = req.body.minimumOrderAmount ?? coupon.minimumOrderAmount;
        coupon.maximumDiscount = req.body.maximumDiscount ?? coupon.maximumDiscount;
        coupon.usageLimit = req.body.usageLimit ?? coupon.usageLimit;
        coupon.perUserLimit = req.body.perUserLimit ?? coupon.perUserLimit;
        coupon.newUsersOnly = req.body.newUsersOnly ?? coupon.newUsersOnly;
        coupon.applicableCategories = req.body.applicableCategories ?? coupon.applicableCategories;
        coupon.isPublic = req.body.isPublic ?? coupon.isPublic;
        if (req.body.appliesTo !== undefined) coupon.appliesTo = cleanScope(req.body.appliesTo);
        coupon.startDate = req.body.startDate ?? coupon.startDate;
        coupon.endDate = req.body.endDate ?? coupon.endDate;
        coupon.isActive = req.body.isActive ?? coupon.isActive;

        const rangeError = validateCouponRules(coupon);

        if (rangeError) {
            return res.status(400).json({
                success: false,
                message: rangeError,
            });
        }

        await coupon.save();

        return res.status(200).json({
            success: true,
            message: "Coupon updated successfully.",
            data: coupon,
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};


// ===================================
// Delete Coupon
// ===================================
exports.deleteCoupon = async (req, res) => {
    try {

        const coupon = await Coupon.findById(req.params.id);

        if (!coupon) {
            return res.status(404).json({
                success: false,
                message: "Coupon not found.",
            });
        }

        await coupon.deleteOne();

        return res.status(200).json({
            success: true,
            message: "Coupon deleted successfully.",
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};