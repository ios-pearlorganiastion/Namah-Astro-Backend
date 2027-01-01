const mongoose = require("mongoose");

const claimSchema = new mongoose.Schema(
    {
        userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        couponId: { type: mongoose.Schema.Types.ObjectId, ref: "Coupon", required: true },
        code: { type: String, required: true },
        status: { type: String, enum: ["claimed", "used", "released"], default: "claimed" },
        claimedAt: { type: Date, default: Date.now },
        usedAt: { type: Date, default: null },
        serviceType: { type: String, default: null },
        sourceType: { type: String, default: null },
        sourceId: { type: mongoose.Schema.Types.ObjectId, default: null },
        discountPaise: { type: Number, default: 0 },
    },
    { timestamps: true }
);

claimSchema.index({ userId: 1, status: 1 });
claimSchema.index({ userId: 1, couponId: 1, status: 1 });

module.exports = mongoose.model("ConsultCouponClaim", claimSchema);
