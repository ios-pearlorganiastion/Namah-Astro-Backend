const mongoose = require("mongoose");
const Banner = require("../../models/Banner/Banner");
const Card = require("../../models/Banner/Card");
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

const getPartnerBanners = async (req, res) => {
    try {
        const banners = await findLiveBanners("partner");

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
