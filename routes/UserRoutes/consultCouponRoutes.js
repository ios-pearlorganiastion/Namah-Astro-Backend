const express = require("express");
const { verifyToken } = require("../../middleware/auth");
const controller = require("../../controllers/User/consultCouponController");

const router = express.Router();

router.get("/", verifyToken, controller.list);
router.get("/active", verifyToken, controller.active);
router.post("/apply", verifyToken, controller.apply);
router.delete("/apply", verifyToken, controller.remove);

module.exports = router;
