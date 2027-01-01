const fs = require("fs");
const path = require("path");

const args = process.argv.slice(2);
const dry = args.includes("--dry-run");
const revert = args.includes("--revert");
const root = args.find((a) => !a.startsWith("--")) || ".";
const SUFFIX = ".bak-consultcoupon";

const adminChecks = `
            <div className="cp-section">Where can this coupon be used?</div>
            <div className="cp-services">
              {[
                ["shop", "Shop"],
                ["chat", "Chat"],
                ["call", "Voice call"],
                ["video", "Video call"],
              ].map(([key, label]) => (
                <label className="cp-check" key={key}>
                  <input
                    type="checkbox"
                    checked={(form.appliesTo || []).includes(key)}
                    onChange={(e) =>
                      set({
                        appliesTo: e.target.checked
                          ? [...(form.appliesTo || []), key]
                          : (form.appliesTo || []).filter((s) => s !== key),
                      })
                    }
                  />
                  {label}
                </label>
              ))}
            </div>
            <p className="cp-hint">
              Consultation coupons apply after the user taps Apply in the app. The discount is taken from the
              platform share, never from the partner. It works only when the commission engine is in live mode.
            </p>

`;

const targets = [
  {
    file: "models/E-comm/Coupon.js",
    marker: "appliesTo",
    edits: [[
      `        isPublic: {\n            type: Boolean,\n            default: true,\n        },\n`,
      `        isPublic: {\n            type: Boolean,\n            default: true,\n        },\n\n        appliesTo: {\n            type: [{ type: String, enum: ["shop", "chat", "call", "video"] }],\n            default: ["shop"],\n        },\n`,
    ]],
  },
  {
    file: "services/couponEngine.js",
    marker: "consultations only",
    edits: [[
      `const evaluate = async (coupon, { userId, lines = [] } = {}) => {\n`,
      `const evaluate = async (coupon, { userId, lines = [] } = {}) => {\n    const scope = Array.isArray(coupon.appliesTo) && coupon.appliesTo.length > 0 ? coupon.appliesTo : ["shop"];\n    if (!scope.includes("shop")) return { eligible: false, reason: "This coupon is for consultations only." };\n\n`,
    ]],
  },
  {
    file: "controllers/User/couponController.js",
    marker: "appliesTo",
    edits: [[
      `            isPublic: { $ne: false },\n            startDate: { $lte: today },`,
      `            isPublic: { $ne: false },\n            $or: [{ appliesTo: "shop" }, { appliesTo: { $exists: false } }],\n            startDate: { $lte: today },`,
    ]],
  },
  {
    file: "controllers/admin/E-comm/CouponController.js",
    marker: "appliesTo",
    edits: [
      [`            applicableCategories,\n            isPublic,\n            startDate,\n            endDate,\n            isActive,\n        } = req.body;`, `            applicableCategories,\n            isPublic,\n            startDate,\n            endDate,\n            isActive,\n            appliesTo,\n        } = req.body;`],
      [`            applicableCategories,\n            isPublic,\n            startDate,\n            endDate,\n            isActive,\n        });`, `            applicableCategories,\n            isPublic,\n            appliesTo: cleanScope(appliesTo),\n            startDate,\n            endDate,\n            isActive,\n        });`],
      [`        coupon.isPublic = req.body.isPublic ?? coupon.isPublic;\n`, `        coupon.isPublic = req.body.isPublic ?? coupon.isPublic;\n        if (req.body.appliesTo !== undefined) coupon.appliesTo = cleanScope(req.body.appliesTo);\n`],
      [`// Add Coupon\n`, `const cleanScope = (value) => {\n    const allowed = ["shop", "chat", "call", "video"];\n    const list = (Array.isArray(value) ? value : []).filter((s) => allowed.includes(s));\n    return list.length > 0 ? [...new Set(list)] : ["shop"];\n};\n\n// Add Coupon\n`],
    ],
  },
  {
    file: "models/Commission/EarningLedger.js",
    marker: "couponDiscountPaise",
    edits: [[
      `    adminCredited: { type: Boolean, default: false },\n`,
      `    adminCredited: { type: Boolean, default: false },\n    couponDiscountPaise: { type: Number, default: 0, min: 0 },\n    couponClaimId: { type: mongoose.Schema.Types.ObjectId, default: null },\n`,
    ]],
  },
  {
    file: "services/commission/settlementService.js",
    marker: "consultCoupons",
    edits: [
      [`const { getEngineMode, resolveRule, computeSplit, toPaise } = require('./commissionService');\n`, `const { getEngineMode, resolveRule, computeSplit, toPaise } = require('./commissionService');\nconst consultCoupons = require('../consultCouponService');\n`],
      [`        commissionPct: null,\n        mode: 'off',\n        alreadySettled: false\n    };`, `        commissionPct: null,\n        mode: 'off',\n        alreadySettled: false,\n        couponDiscount: 0\n    };`],
      [`    let mode = 'off';\n\n    try {`, `    let mode = 'off';\n    let couponHold = null;\n\n    try {`],
      [`                    commissionPct: existing.commissionPct,\n                    mode,\n                    alreadySettled: true\n                };`, `                    commissionPct: existing.commissionPct,\n                    mode,\n                    alreadySettled: true,\n                    couponDiscount: 0\n                };`],
      [`        const { adminPaise, partnerPaise } = computeSplit(grossPaise, commissionPct);\n`, `        const split = computeSplit(grossPaise, commissionPct);\n        const partnerPaise = split.partnerPaise;\n        let adminPaise = split.adminPaise;\n\n        if (mode === 'live' && userId) {\n            couponHold = await consultCoupons.consumeAtSettlement({\n                userId,\n                serviceType,\n                grossPaise,\n                adminPaise,\n                sourceType,\n                sourceId,\n                session: session || null\n            });\n            if (couponHold) adminPaise -= couponHold.discountPaise;\n        }\n`],
      [`            ruleMissing: !rule,\n            mode\n        };`, `            ruleMissing: !rule,\n            couponDiscountPaise: couponHold ? couponHold.discountPaise : 0,\n            couponClaimId: couponHold ? couponHold.claimId : null,\n            mode\n        };`],
      [`        } catch (error) {\n            if (error && error.code === 11000) {`, `        } catch (error) {\n            if (couponHold && !useSession) {\n                await consultCoupons.restore(couponHold.claimId, null);\n                couponHold = null;\n            }\n            if (error && error.code === 11000) {`],
      [`            commissionPct,\n            mode,\n            alreadySettled: false\n        };\n    } catch (error) {\n        if (mode === 'live' && session) throw error;`, `            commissionPct,\n            mode,\n            alreadySettled: false,\n            couponDiscount: couponHold ? fromPaise(couponHold.discountPaise) : 0\n        };\n    } catch (error) {\n        if (couponHold && !session) {\n            await consultCoupons.restore(couponHold.claimId, null).catch(() => {});\n        }\n        if (mode === 'live' && session) throw error;`],
    ],
  },
  {
    file: "controllers/User/walletController.js",
    marker: "const charged",
    edits: [
      [`        user.walletBalance -= totalDeduct;\n        partner.walletBalance = (partner.walletBalance || 0) + split.partnerAmount;`, `        const charged = totalDeduct - (split.couponDiscount || 0);\n        user.walletBalance -= charged;\n        partner.walletBalance = (partner.walletBalance || 0) + split.partnerAmount;`],
      [`            amount: totalDeduct,\n            status: 'success',\n            type: 'debit',\n            description: \`Chat session fee`, `            amount: charged,\n            status: 'success',\n            type: 'debit',\n            description: \`Chat session fee`],
      [`                totalDeducted: totalDeduct,\n`, `                totalDeducted: charged,\n                couponDiscount: split.couponDiscount || 0,\n`],
    ],
  },
  {
    file: "controllers/exotel/webHookController.js",
    marker: "couponDiscount",
    edits: [[
      `user.walletBalance = Math.max(0, parseFloat((user.walletBalance - finalCost).toFixed(2)));`,
      `user.walletBalance = Math.max(0, parseFloat((user.walletBalance - (finalCost - (split.couponDiscount || 0))).toFixed(2)));`,
    ]],
  },
  {
    file: "controllers/agora/videoCallController.js",
    marker: "couponDiscount",
    edits: [
      [`        const finalEarnings = split.partnerAmount;\n`, `        const finalEarnings = split.partnerAmount;\n        if (split.couponDiscount > 0) {\n            await User.updateOne({ _id: booking.user._id }, { $inc: { walletBalance: split.couponDiscount } }, { session });\n        }\n`],
      [`        const earnings = split.partnerAmount;\n        if (split.mode === 'live' && split.commissionPct !== null) booking.commissionPercentage = split.commissionPct;\n\n        booking.status = 'completed';\n        booking.paymentStatus = 'completed';\n        booking.actualDuration = finalDuration;`, `        const earnings = split.partnerAmount;\n        if (split.couponDiscount > 0) {\n            await User.updateOne({ _id: booking.user._id }, { $inc: { walletBalance: split.couponDiscount } }, { session });\n        }\n        if (split.mode === 'live' && split.commissionPct !== null) booking.commissionPercentage = split.commissionPct;\n\n        booking.status = 'completed';\n        booking.paymentStatus = 'completed';\n        booking.actualDuration = finalDuration;`],
    ],
  },
  {
    file: "controllers/agora/agoraController.js",
    marker: "refundTotal",
    edits: [[
      `        if (refundAmount > 0) {\n            const user = await User.findById(booking.user._id);\n            if (user) {\n                user.walletBalance = (user.walletBalance || 0) + refundAmount;`,
      `        const refundTotal = refundAmount + (split.couponDiscount || 0);\n        if (refundTotal > 0) {\n            const user = await User.findById(booking.user._id);\n            if (user) {\n                user.walletBalance = (user.walletBalance || 0) + refundTotal;`,
    ]],
  },
  {
    file: "app.js",
    marker: "consult-coupons",
    edits: [[
      `app.use("/api/coupon", require("./routes/UserRoutes/couponRoutes"));\n`,
      `app.use("/api/coupon", require("./routes/UserRoutes/couponRoutes"));\napp.use("/api/consult-coupons", require("./routes/UserRoutes/consultCouponRoutes"));\n`,
    ]],
  },
  {
    file: "src/pages/Coupons/Coupons.jsx",
    marker: "appliesTo",
    edits: [
      [`    isPublic: true,\n    startDate: toDateInput(start),`, `    isPublic: true,\n    appliesTo: ["shop"],\n    startDate: toDateInput(start),`],
      [`      isPublic: c.isPublic !== false,\n      startDate: toDateInput(c.startDate),`, `      isPublic: c.isPublic !== false,\n      appliesTo: c.appliesTo?.length ? c.appliesTo : ["shop"],\n      startDate: toDateInput(c.startDate),`],
      [`  if (c.isPublic === false) chips.push("Hidden from list");\n`, `  if (c.isPublic === false) chips.push("Hidden from list");\n  const scope = (c.appliesTo?.length ? c.appliesTo : ["shop"]).filter((s) => s !== "shop");\n  if (scope.length > 0) chips.push(scope.join(" / "));\n`],
      [`            <label className="cp-check">\n              <input type="checkbox" checked={form.isPublic}`, adminChecks + `            <label className="cp-check">\n              <input type="checkbox" checked={form.isPublic}`],
    ],
  },
];

let failed = false;
let touched = 0;
for (const j of targets) {
  const p = path.join(root, j.file);
  const bak = p + SUFFIX;
  if (revert) {
    if (fs.existsSync(bak)) {
      if (!dry) { fs.copyFileSync(bak, p); fs.unlinkSync(bak); }
      console.log("reverted", j.file);
    }
    continue;
  }
  if (!fs.existsSync(p)) continue;
  const raw = fs.readFileSync(p);
  const bom = raw[0] === 0xef && raw[1] === 0xbb && raw[2] === 0xbf;
  let t = raw.toString("utf8").replace(/^\uFEFF/, "");
  const crlf = t.includes("\r\n");
  t = t.replace(/\r\n/g, "\n");
  if (t.includes(j.marker)) { console.log("already patched", j.file); continue; }
  for (const [o, n] of j.edits) {
    const c = t.split(o).length - 1;
    if (c !== 1) {
      console.error(`${j.file}: expected 1 match, found ${c} for:\n${o.slice(0, 100)}`);
      failed = true;
      break;
    }
    t = t.replace(o, () => n);
  }
  if (failed) break;
  if (crlf) t = t.replace(/\n/g, "\r\n");
  const out = Buffer.concat([bom ? Buffer.from([0xef, 0xbb, 0xbf]) : Buffer.alloc(0), Buffer.from(t, "utf8")]);
  if (!dry) { fs.copyFileSync(p, bak); fs.writeFileSync(p, out); }
  touched++;
  console.log(dry ? "would patch" : "patched", j.file);
}
if (failed) { console.error("Stopped. Files listed above were patched; run with --revert to undo, then send me the file that failed."); process.exit(1); }
if (!revert && touched === 0) console.log("Nothing to patch in this folder.");
