const mongoose = require("mongoose");

const couponSchema = new mongoose.Schema(
    {
        code: {
            type: String,
            required: true,
            unique: true,
            uppercase: true,
            trim: true,
        },

        title: {
            type: String,
            required: true,
            trim: true,
        },

        description: {
            type: String,
            default: "",
        },

        discountType: {
            type: String,
            enum: ["PERCENTAGE", "FIXED"],
            required: true,
        },

        discountValue: {
            type: Number,
            required: true,
        },

        minimumOrderAmount: {
            type: Number,
            default: 0,
        },

        maximumDiscount: {
            type: Number,
            default: 0,
        },

        usageLimit: {
            type: Number,
            default: 0,
        },

        usedCount: {
            type: Number,
            default: 0,
        },

        perUserLimit: {
            type: Number,
            default: 0,
            min: 0,
        },

        newUsersOnly: {
            type: Boolean,
            default: false,
        },

        applicableCategories: {
            type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Category" }],
            default: [],
        },

        isPublic: {
            type: Boolean,
            default: true,
        },

        appliesTo: {
            type: [{ type: String, enum: ["shop", "chat", "call", "video"] }],
            default: ["shop"],
        },

        startDate: {
            type: Date,
            required: true,
        },

        endDate: {
            type: Date,
            required: true,
        },

        isActive: {
            type: Boolean,
            default: true,
        },
    },
    {
        timestamps: true,
    }
);

module.exports = mongoose.model("Coupon", couponSchema);
