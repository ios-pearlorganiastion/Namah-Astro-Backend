const mongoose = require("mongoose");

const BANNER_SCREENS = [
  "shop",
  "cart",
  "experts",
  "pooja",
  "wallet",
  "kundli",
  "matching",
  "horoscope",
  "live",
  "orders"
];

const bannerSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      trim: true
    },

    subtitle: {
      type: String,
      trim: true,
      default: ""
    },

    buttonText: {
      type: String,
      trim: true,
      default: ""
    },

    image: {
      type: String,
      required: true
    },

    type: {
      type: String,
      enum: ["home", "offer", "category", "popup"],
      default: "home"
    },

    slug:{
      type:String,
    },

    bannerFor:{
      type:String,
      enum:["user", "partner"],
      default:"user"
    },

    partnerKind: {
      type: String,
      enum: ["all", "astrologer", "guru", "pandit"],
      default: "all"
    },

    redirectType: {
      type: String,
      enum: ["none", "product", "category", "url", "coupon", "screen"],
      default: "none"
    },

    redirectId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null
    },

    redirectUrl: {
      type: String,
      default: null
    },

    screen: {
      type: String,
      enum: [...BANNER_SCREENS, null],
      default: null
    },

    couponKind: {
      type: String,
      enum: ["shop", "consultation", null],
      default: null
    },

    couponCode: {
      type: String,
      uppercase: true,
      trim: true,
      default: null
    },

    priority: {
      type: Number,
      default: 0
    },

    startsAt: {
      type: Date,
      default: null
    },

    endsAt: {
      type: Date,
      default: null
    },

    isActive: {
      type: Boolean,
      default: true
    },
  },
  {
    timestamps: true
  }
);

const Banner = mongoose.model("Banner", bannerSchema);

module.exports = Banner;
module.exports.BANNER_SCREENS = BANNER_SCREENS;
