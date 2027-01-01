const mongoose = require("mongoose");
const Banner = require("../../models/Banner/Banner");

const PARTNER_KINDS = ["all", "astrologer", "guru", "pandit"];
const { BANNER_SCREENS } = require("../../models/Banner/Banner");
const Coupon = require("../../models/E-comm/Coupon");
const ConsultationCoupon = require("../../models/Coupon/ConsultationCoupon");
const cloudinary = require("../../config/cloudinary");
const fs = require("fs");

const REDIRECT_TYPES = ["none", "product", "category", "url", "coupon", "screen"];

const removeTempFile = (file) => {
    if (file && fs.existsSync(file.path)) fs.unlinkSync(file.path);
};

const toBool = (value) => value === true || value === "true";

const toDateOrNull = (value) => {
    if (value === undefined) return undefined;
    if (value === null || value === "" || value === "null") return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? undefined : date;
};

const emptyRedirect = {
    redirectId: null,
    redirectUrl: null,
    screen: null,
    couponKind: null,
    couponCode: null
};

const buildRedirect = async (body) => {
    const redirectType = body.redirectType || "none";

    if (!REDIRECT_TYPES.includes(redirectType)) {
        return { error: "Invalid redirect type." };
    }

    const redirect = { ...emptyRedirect, redirectType };

    if (redirectType === "product" || redirectType === "category") {
        if (!mongoose.isValidObjectId(body.redirectId)) {
            return { error: `Select a ${redirectType} for this banner.` };
        }
        redirect.redirectId = body.redirectId;
    }

    if (redirectType === "url") {
        const url = (body.redirectUrl || "").trim();
        if (!/^(https?:\/\/|\/)/i.test(url)) {
            return { error: "Redirect URL must start with http://, https:// or /." };
        }
        redirect.redirectUrl = url;
    }

    if (redirectType === "screen") {
        if (!BANNER_SCREENS.includes(body.screen)) {
            return { error: "Select a valid app screen." };
        }
        redirect.screen = body.screen;
    }

    if (redirectType === "coupon") {
        const kind = body.couponKind === "consultation" ? "consultation" : "shop";
        const code = (body.couponCode || "").trim().toUpperCase();

        if (!code) return { error: "Select a coupon for this banner." };

        const exists =
            kind === "consultation"
                ? await ConsultationCoupon.findOne({ code })
                : await Coupon.findOne({ code });

        if (!exists) return { error: `Coupon ${code} was not found.` };

        redirect.couponKind = kind;
        redirect.couponCode = code;
    }

    return { redirect };
};

const addBanner = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: "Banner image is required."
            });
        }

        const { redirect, error } = await buildRedirect(req.body);

        if (error) {
            removeTempFile(req.file);
            return res.status(400).json({ success: false, message: error });
        }

        const result = await cloudinary.uploader.upload(req.file.path, {
            folder: "banners"
        });
        removeTempFile(req.file);

        const banner = await Banner.create({
            title: req.body.title,
            subtitle: req.body.subtitle || "",
            buttonText: req.body.buttonText || "",
            image: result.secure_url,
            type: req.body.type,
            bannerFor: req.body.bannerFor,
            partnerKind: PARTNER_KINDS.includes(req.body.partnerKind) ? req.body.partnerKind : "all",
            slug: req.body.slug,
            ...redirect,
            startsAt: toDateOrNull(req.body.startsAt) ?? null,
            endsAt: toDateOrNull(req.body.endsAt) ?? null,
            isActive: req.body.isActive !== undefined ? toBool(req.body.isActive) : true,
            priority: req.body.priority ? Number(req.body.priority) : 0
        });

        return res.status(201).json({
            success: true,
            message: "Banner added successfully",
            data: banner
        });

    } catch (error) {
        removeTempFile(req.file);
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

const getAllBanners = async (req, res) => {
    try {
        const banners = await Banner.find().sort({ priority: 1, createdAt: -1 });

        return res.status(200).json({
            success: true,
            count: banners.length,
            data: banners
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

const getActiveBanners = async (req, res) => {
    try {
        const { bannerFor, type } = req.query;
        const filter = { isActive: true };

        if (bannerFor) filter.bannerFor = bannerFor;
        if (type) filter.type = type;

        const banners = await Banner.find(filter).sort({ priority: 1, createdAt: -1 });

        return res.status(200).json({
            success: true,
            count: banners.length,
            data: banners
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

const getBannerById = async (req, res) => {
    try {
        const banner = await Banner.findById(req.params.id);

        if (!banner) {
            return res.status(404).json({
                success: false,
                message: "Banner not found"
            });
        }

        return res.status(200).json({
            success: true,
            data: banner
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

const updateBanner = async (req, res) => {
    try {
        const updateData = {};

        if (req.body.title !== undefined) updateData.title = req.body.title;
        if (req.body.subtitle !== undefined) updateData.subtitle = req.body.subtitle;
        if (req.body.buttonText !== undefined) updateData.buttonText = req.body.buttonText;
        if (req.body.type !== undefined) updateData.type = req.body.type;
        if (req.body.slug !== undefined) updateData.slug = req.body.slug;
        if (req.body.bannerFor !== undefined) updateData.bannerFor = req.body.bannerFor;
        if (PARTNER_KINDS.includes(req.body.partnerKind)) updateData.partnerKind = req.body.partnerKind;
        if (req.body.isActive !== undefined) updateData.isActive = toBool(req.body.isActive);
        if (req.body.priority !== undefined) updateData.priority = Number(req.body.priority);

        const startsAt = toDateOrNull(req.body.startsAt);
        const endsAt = toDateOrNull(req.body.endsAt);
        if (startsAt !== undefined) updateData.startsAt = startsAt;
        if (endsAt !== undefined) updateData.endsAt = endsAt;

        if (req.body.redirectType !== undefined) {
            const { redirect, error } = await buildRedirect(req.body);

            if (error) {
                removeTempFile(req.file);
                return res.status(400).json({ success: false, message: error });
            }

            Object.assign(updateData, redirect);
        }

        if (req.file) {
            const result = await cloudinary.uploader.upload(req.file.path, {
                folder: "banners"
            });
            updateData.image = result.secure_url;
            removeTempFile(req.file);
        }

        const banner = await Banner.findByIdAndUpdate(
            req.params.id,
            updateData,
            {
                new: true,
                runValidators: true
            }
        );

        if (!banner) {
            return res.status(404).json({
                success: false,
                message: "Banner not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Banner updated successfully",
            data: banner
        });

    } catch (error) {
        removeTempFile(req.file);
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

const toggleBannerStatus = async (req, res) => {
    try {
        const banner = await Banner.findById(req.params.id);

        if (!banner) {
            return res.status(404).json({
                success: false,
                message: "Banner not found"
            });
        }

        banner.isActive = !banner.isActive;
        await banner.save();

        return res.status(200).json({
            success: true,
            message: `Banner ${banner.isActive ? "activated" : "deactivated"} successfully`,
            data: banner
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

const deleteBanner = async (req, res) => {
    try {
        const banner = await Banner.findByIdAndDelete(req.params.id);

        if (!banner) {
            return res.status(404).json({
                success: false,
                message: "Banner not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Banner deleted successfully"
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

const listCouponOptions = async (req, res) => {
    try {
        const [shop, consultation] = await Promise.all([
            Coupon.find().sort({ createdAt: -1 }).select("code title discountType discountValue endDate isActive"),
            ConsultationCoupon.find().sort({ createdAt: -1 }).select("code amount expiryDate isActive")
        ]);

        return res.status(200).json({
            success: true,
            data: { shop, consultation }
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

module.exports = {
    addBanner,
    getAllBanners,
    getActiveBanners,
    getBannerById,
    updateBanner,
    toggleBannerStatus,
    deleteBanner,
    listCouponOptions
};
