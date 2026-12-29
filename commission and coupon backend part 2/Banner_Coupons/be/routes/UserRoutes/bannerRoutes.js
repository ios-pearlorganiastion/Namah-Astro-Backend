const express = require("express");
const router = express.Router();

const bannerController = require("../../controllers/User/bannerController");
const { verifyToken } = require("../../middleware/auth");

// =======================
// User API
// =======================

// Get Active Banners
router.get("/user-banners",bannerController.getUserBanners);
router.get("/partner-banners", bannerController.getPartnerBanners);
router.get("/get-cards", bannerController.getAllCards);

// Offer details and eligibility for a coupon banner
router.get("/:id/offer", verifyToken, bannerController.getBannerOffer);



module.exports = router;
