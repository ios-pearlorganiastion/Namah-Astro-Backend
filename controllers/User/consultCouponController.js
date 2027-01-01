const service = require("../../services/consultCouponService");

const fail = (res, error) => res.status(500).json({ success: false, message: error.message });

exports.list = async (req, res) => {
    try {
        const data = await service.listForUser(req.user.id);
        return res.status(200).json({ success: true, count: data.length, data });
    } catch (error) {
        return fail(res, error);
    }
};

exports.active = async (req, res) => {
    try {
        const current = await service.activeClaim(req.user.id);
        return res.status(200).json({
            success: true,
            data: current ? { ...service.describe(current.coupon), applied: true } : null,
        });
    } catch (error) {
        return fail(res, error);
    }
};

exports.apply = async (req, res) => {
    try {
        const result = await service.claim(req.user.id, req.body && req.body.code);
        if (!result.ok) return res.status(400).json({ success: false, message: result.reason });
        return res.status(200).json({
            success: true,
            message: "Coupon applied. The discount will be taken off your next consultation.",
            data: { ...service.describe(result.coupon), applied: true },
        });
    } catch (error) {
        return fail(res, error);
    }
};

exports.remove = async (req, res) => {
    try {
        await service.release(req.user.id);
        return res.status(200).json({ success: true, message: "Coupon removed." });
    } catch (error) {
        return fail(res, error);
    }
};
