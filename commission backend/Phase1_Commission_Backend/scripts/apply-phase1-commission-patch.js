const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const revert = args.includes('--revert');
const BACKUP = '.bak-phase1';

const SETTLE_REQ = 'require("../../services/commission/settlementService")';

const patches = [
  {
    file: 'controllers/sessionController/sessionController.js',
    marker: 'settleService',
    edits: [
      {
        find: 'const { FieldValue } = require("firebase-admin/firestore");\n',
        replace: 'const { FieldValue } = require("firebase-admin/firestore");\nconst { settleService } = require("../../services/commission/settlementService");\n'
      },
      {
        find: '    if (totalDeductedAmount > 0) {\n      if (sessionReq.user) {\n        await User.findByIdAndUpdate(sessionReq.user._id, {\n          $inc: { walletBalance: -totalDeductedAmount },\n        });\n      }\n      if (sessionReq.partner) {\n        await Partner.findByIdAndUpdate(sessionReq.partner._id, {\n          $inc: { walletBalance: totalDeductedAmount },\n        });\n      }\n    }',
        replace: '    if (totalDeductedAmount > 0) {\n      let partnerShare = totalDeductedAmount;\n      if (sessionReq.partner) {\n        const split = await settleService({\n          sourceType: "session",\n          sourceId: sessionReq._id,\n          partnerId: sessionReq.partner._id,\n          userId: sessionReq.user ? sessionReq.user._id : null,\n          serviceType: sessionReq.type === "call" ? "call" : "chat",\n          grossAmount: totalDeductedAmount,\n        });\n        partnerShare = split.partnerAmount;\n      }\n      if (sessionReq.user) {\n        await User.findByIdAndUpdate(sessionReq.user._id, {\n          $inc: { walletBalance: -totalDeductedAmount },\n        });\n      }\n      if (sessionReq.partner && partnerShare > 0) {\n        await Partner.findByIdAndUpdate(sessionReq.partner._id, {\n          $inc: { walletBalance: partnerShare },\n        });\n      }\n    }'
      }
    ]
  },
  {
    file: 'controllers/callController/callWebhookController.js',
    marker: 'settleService',
    edits: [
      {
        find: "const Partner = require('../../models/Partner/Partner');\n",
        replace: "const Partner = require('../../models/Partner/Partner');\nconst { settleService } = require('../../services/commission/settlementService');\n"
      },
      {
        find: '        if (totalDeductedAmount > 0) {\n            await User.findByIdAndUpdate(sessionReq.user, {\n                $inc: { walletBalance: -totalDeductedAmount }\n            });\n\n            await Partner.findByIdAndUpdate(sessionReq.partner, {\n                $inc: { walletBalance: totalDeductedAmount }\n            });\n        }',
        replace: '        if (totalDeductedAmount > 0) {\n            const split = await settleService({\n                sourceType: \'session\',\n                sourceId: sessionReq._id,\n                partnerId: sessionReq.partner,\n                userId: sessionReq.user,\n                serviceType: sessionReq.type === \'call\' ? \'call\' : \'chat\',\n                grossAmount: totalDeductedAmount\n            });\n\n            await User.findByIdAndUpdate(sessionReq.user, {\n                $inc: { walletBalance: -totalDeductedAmount }\n            });\n\n            if (split.partnerAmount > 0) {\n                await Partner.findByIdAndUpdate(sessionReq.partner, {\n                    $inc: { walletBalance: split.partnerAmount }\n                });\n            }\n        }'
      }
    ]
  },
  {
    file: 'controllers/exotel/webHookController.js',
    marker: 'settleService',
    edits: [
      {
        find: "const CallLog = require(\"../../models/CallLog/CallLog\");\n",
        replace: "const CallLog = require(\"../../models/CallLog/CallLog\");\nconst { settleService, serviceTypeFromBookingMode } = require('../../services/commission/settlementService');\n"
      },
      {
        find: '            aComm = parseFloat((finalCost * 0.1).toFixed(2)); // Default 10% commission\n            pEarning = parseFloat((finalCost - aComm).toFixed(2));\n',
        replace: '            const legacyComm = parseFloat((finalCost * 0.1).toFixed(2));\n            const legacyEarning = parseFloat((finalCost - legacyComm).toFixed(2));\n            const split = await settleService({\n                sourceType: isSessionRequest ? \'session\' : \'booking\',\n                sourceId: booking._id,\n                partnerId: partner ? partner._id : null,\n                userId: user ? user._id : null,\n                serviceType: isSessionRequest\n                    ? (booking.type === \'call\' ? \'call\' : \'chat\')\n                    : serviceTypeFromBookingMode(booking.mode),\n                grossAmount: finalCost,\n                legacyPartnerAmount: legacyEarning,\n                session\n            });\n            aComm = split.adminAmount;\n            pEarning = split.partnerAmount;\n'
      }
    ]
  },
  {
    file: 'controllers/agora/videoCallController.js',
    marker: 'settleService',
    edits: [
      {
        find: "const sendPushNotification = require('../../utils/notificationService');\n",
        replace: "const sendPushNotification = require('../../utils/notificationService');\nconst { settleService } = require('../../services/commission/settlementService');\n"
      },
      {
        find: '        const finalDuration = actualDuration || 0;\n        const totalActualFee = finalDuration * booking.ratePerMinute;\n        const adminAmt = parseFloat(((totalActualFee * booking.commissionPercentage) / 100).toFixed(2));\n        const finalEarnings = parseFloat((totalActualFee - adminAmt).toFixed(2));\n',
        replace: '        const finalDuration = actualDuration || 0;\n        const totalActualFee = finalDuration * booking.ratePerMinute;\n        const legacyAdminAmt = parseFloat(((totalActualFee * booking.commissionPercentage) / 100).toFixed(2));\n        const legacyEarnings = parseFloat((totalActualFee - legacyAdminAmt).toFixed(2));\n        const split = await settleService({\n            sourceType: \'booking\',\n            sourceId: booking._id,\n            partnerId: booking.partner,\n            userId: booking.user._id,\n            serviceType: \'video\',\n            grossAmount: totalActualFee,\n            legacyPartnerAmount: legacyEarnings,\n            session\n        });\n        const adminAmt = split.adminAmount;\n        const finalEarnings = split.partnerAmount;\n        if (split.mode === \'live\' && split.commissionPct !== null) booking.commissionPercentage = split.commissionPct;\n'
      },
      {
        find: '        const finalDuration = actualDuration || booking.duration;\n        const totalActualFee = finalDuration * booking.ratePerMinute;\n        const adminAmt = parseFloat(((totalActualFee * booking.commissionPercentage) / 100).toFixed(2));\n        const earnings = parseFloat((totalActualFee - adminAmt).toFixed(2));\n',
        replace: '        const finalDuration = actualDuration || booking.duration;\n        const totalActualFee = finalDuration * booking.ratePerMinute;\n        const legacyAdminAmt = parseFloat(((totalActualFee * booking.commissionPercentage) / 100).toFixed(2));\n        const legacyEarnings = parseFloat((totalActualFee - legacyAdminAmt).toFixed(2));\n        const split = await settleService({\n            sourceType: \'booking\',\n            sourceId: booking._id,\n            partnerId: booking.partner,\n            userId: booking.user._id,\n            serviceType: \'video\',\n            grossAmount: totalActualFee,\n            legacyPartnerAmount: legacyEarnings,\n            session\n        });\n        const adminAmt = split.adminAmount;\n        const earnings = split.partnerAmount;\n        if (split.mode === \'live\' && split.commissionPct !== null) booking.commissionPercentage = split.commissionPct;\n'
      }
    ]
  },
  {
    file: 'controllers/agora/agoraController.js',
    marker: 'settleService',
    edits: [
      {
        find: "const sendPushNotification = require('../../utils/notificationService');\n",
        replace: "const sendPushNotification = require('../../utils/notificationService');\nconst { settleService, serviceTypeFromBookingMode } = require('../../services/commission/settlementService');\n"
      },
      {
        find: '        const partner = await Partner.findById(booking.partner._id);\n        if (partner) {\n            partner.walletBalance = (partner.walletBalance || 0) + actualFee;\n',
        replace: '        const split = await settleService({\n            sourceType: \'booking\',\n            sourceId: booking._id,\n            partnerId: booking.partner._id,\n            userId: booking.user._id,\n            serviceType: serviceTypeFromBookingMode(booking.mode),\n            grossAmount: actualFee\n        });\n        if (split.mode === \'live\') {\n            booking.partnerEarning = split.partnerAmount;\n            booking.adminCommission = split.adminAmount;\n        }\n        const partner = await Partner.findById(booking.partner._id);\n        if (partner) {\n            partner.walletBalance = (partner.walletBalance || 0) + split.partnerAmount;\n'
      }
    ]
  },
  {
    file: 'controllers/bookingController/bookingController.js',
    marker: 'settleService',
    edits: [
      {
        find: "const CommissionConfig = require('../../models/Partner/CommissionConfig');\n",
        replace: "const CommissionConfig = require('../../models/Partner/CommissionConfig');\nconst { settleService, serviceTypeFromBookingMode } = require('../../services/commission/settlementService');\n"
      },
      {
        find: '        const partner = await Partner.findById(partnerId);\n        if (partner) {\n            partner.walletBalance = (partner.walletBalance || 0) + finalFee;\n',
        replace: '        const split = await settleService({\n            sourceType: \'booking\',\n            sourceId: booking._id,\n            partnerId,\n            userId: booking.user ? booking.user._id : null,\n            serviceType: serviceTypeFromBookingMode(booking.mode),\n            grossAmount: finalFee\n        });\n        if (split.mode === \'live\') {\n            booking.partnerEarning = split.partnerAmount;\n            booking.adminCommission = split.adminAmount;\n            await booking.save();\n        }\n\n        const partner = await Partner.findById(partnerId);\n        if (partner) {\n            partner.walletBalance = (partner.walletBalance || 0) + split.partnerAmount;\n'
      }
    ]
  },
  {
    file: 'controllers/gift/adminGiftController.js',
    marker: 'settleService',
    edits: [
      {
        find: 'const sendPushNotification = require("../../utils/notificationService")\n',
        replace: 'const sendPushNotification = require("../../utils/notificationService")\nconst { settleService } = require("../../services/commission/settlementService");\n'
      },
      {
        find: '        const giftPrice = gift.price;\n        const partnerGets = giftPrice;\n',
        replace: '        const giftPrice = gift.price;\n        const giftTransactionId = new mongoose.Types.ObjectId();\n        const split = await settleService({\n            sourceType: \'gift\',\n            sourceId: giftTransactionId,\n            partnerId: partner._id,\n            userId: user._id,\n            serviceType: \'live_gift\',\n            grossAmount: giftPrice,\n            session\n        });\n        const partnerGets = split.partnerAmount;\n'
      },
      {
        find: '        await GiftTransaction.create([{\n            senderId: userId,',
        replace: '        await GiftTransaction.create([{\n            _id: giftTransactionId,\n            senderId: userId,'
      }
    ]
  },
  {
    file: 'app.js',
    marker: 'commissionEngineRoutes',
    edits: [
      {
        find: 'app.use("/api/admin/team", require("./routes/AdminRoutes/adminTeamRoutes"));',
        replace: 'app.use("/api/admin/team", require("./routes/AdminRoutes/adminTeamRoutes"));\napp.use("/api/admin/commission-engine", require("./routes/AdminRoutes/commissionEngineRoutes"));'
      }
    ]
  }
];

const countOccurrences = (text, needle) => {
  let count = 0;
  let index = text.indexOf(needle);
  while (index !== -1) {
    count += 1;
    index = text.indexOf(needle, index + needle.length);
  }
  return count;
};

const toEol = (text, eol) => (eol === '\r\n' ? text.replace(/\r?\n/g, '\r\n') : text);

const run = () => {
  const results = [];
  let failed = false;

  for (const patch of patches) {
    const target = path.join(root, patch.file);
    const backup = target + BACKUP;

    if (revert) {
      if (fs.existsSync(backup)) {
        if (!dryRun) {
          fs.copyFileSync(backup, target);
          fs.unlinkSync(backup);
        }
        results.push(`reverted   ${patch.file}`);
      } else {
        results.push(`no backup  ${patch.file}`);
      }
      continue;
    }

    if (!fs.existsSync(target)) {
      results.push(`MISSING    ${patch.file}`);
      failed = true;
      continue;
    }

    const original = fs.readFileSync(target, 'utf8');
    if (original.includes(patch.marker)) {
      results.push(`already    ${patch.file}`);
      continue;
    }

    const eol = original.includes('\r\n') ? '\r\n' : '\n';
    let updated = original;
    let ok = true;

    patch.edits.forEach((edit, i) => {
      const find = toEol(edit.find, eol);
      const found = countOccurrences(updated, find);
      if (found !== 1) {
        results.push(`FAILED     ${patch.file} (edit ${i + 1}: expected 1 match, found ${found})`);
        ok = false;
        return;
      }
      updated = updated.replace(find, () => toEol(edit.replace, eol));
    });

    if (!ok) {
      failed = true;
      continue;
    }

    if (!dryRun) {
      if (!fs.existsSync(backup)) fs.copyFileSync(target, backup);
      fs.writeFileSync(target, updated, 'utf8');
    }
    results.push(`${dryRun ? 'would patch' : 'patched    '} ${patch.file}`);
  }

  results.forEach((line) => console.log(line));
  if (failed) {
    console.error('\nSome files could not be patched. Nothing was changed for those files.');
    process.exit(1);
  }
};

run();
