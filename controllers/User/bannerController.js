const mongoose = require("mongoose");
const Banner = require("../../models/Banner/Banner");
const Card = require("../../models/Banner/Card");
const Partner = require("../../models/Partner/Partner");
const jwt = require("jsonwebtoken");

const PARTNER_KINDS = ["all", "astrologer", "guru", "pandit"];
const bannerOffers = require("../../services/bannerOfferService");

const scheduleFilter = (now) => ({
    $and: [
        { $or: [{ startsAt: null }, { startsAt: { $exists: false } }, { startsAt: { $lte: now } }] },
        { $or: [{ endsAt: null }, { endsAt: { $exists: false } }, { endsAt: { $gte: now } }] }
    ]
});

const findLiveBanners = (bannerFor) =>
    Banner.find({
        isActive: true,
        bannerFor,
        ...scheduleFilter(new Date())
    }).sort({ priority: 1, createdAt: -1 });

const getUserBanners = async (req, res) => {
    try {
        const banners = await bannerOffers.attachCoupons(await findLiveBanners("user"));

        return res.status(200).json({
            success: true,
            message: "User banners fetched successfully",
            data: banners
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

const resolvePartnerKind = async (req) => {
    const requested = String(req.query.kind || "").toLowerCase();
    if (PARTNER_KINDS.includes(requested) && requested !== "all") return requested;

    const header = req.headers.authorization || "";
    if (!header.startsWith("Bearer ")) return null;

    try {
        const decoded = jwt.verify(header.split(" ")[1], process.env.JWT_SECRET || "SECRET_KEY_123");
        if (decoded.role === "pandit") return "pandit";
        if (PARTNER_KINDS.includes(decoded.kind)) return decoded.kind;
        if (!decoded.id || !mongoose.isValidObjectId(decoded.id)) return null;
        const partner = await Partner.findById(decoded.id).select("kind").lean();
        return partner && PARTNER_KINDS.includes(partner.kind) ? partner.kind : null;
    } catch (error) {
        return null;
    }
};

const getPartnerBanners = async (req, res) => {
    try {
        const kind = await resolvePartnerKind(req);
        const all = await findLiveBanners("partner");
        const banners = all.filter(
            (b) => !b.partnerKind || b.partnerKind === "all" || !kind || b.partnerKind === kind
        );

        return res.status(200).json({
            success: true,
            message: "Partner banners fetched successfully",
            data: banners
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

const getBannerOffer = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(404).json({
                success: false,
                message: "This offer is no longer available."
            });
        }

        const banner = await Banner.findOne({
            _id: req.params.id,
            isActive: true,
            redirectType: "coupon",
            ...scheduleFilter(new Date())
        });

        if (!banner) {
            return res.status(404).json({
                success: false,
                message: "This offer is no longer available."
            });
        }

        const loaded = await bannerOffers.loadCoupon(banner);

        if (!loaded) {
            return res.status(404).json({
                success: false,
                message: "This offer has expired."
            });
        }

        const eligibility = await bannerOffers.eligibilityFor(loaded, req.user.id);

        return res.status(200).json({
            success: true,
            data: {
                bannerId: banner._id,
                coupon: loaded.summary,
                eligibility
            }
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// Get All Cards (User)
const getAllCards = async (req, res) => {
    try {
        const cards = await Card.find().sort({ createdAt: -1 });

        return res.status(200).json({
            success: true,
            message: "Cards fetched successfully.",
            data: cards,
        });
    } catch (error) {
        console.error(error);
        return res.status(500).json({
            success: false,
            message: "Something went wrong.",
        });
    }
};

module.exports = {
    getUserBanners,
    getPartnerBanners,
    getBannerOffer,
    getAllCards
};
