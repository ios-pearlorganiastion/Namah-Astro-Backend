const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const revert = args.includes('--revert');
const BACKUP = '.bak-phase5';

const SCHEMA_OLD = "    totalAmount: { type: Number, default: 0 },\n    status: { type: String, enum: ['active', 'completed', 'cancelled'], default: 'active' }\n";
const SCHEMA_NEW = "    totalAmount: { type: Number, default: 0 },\n    partnerAmount: { type: Number },\n    commissionAmount: { type: Number },\n    commissionPercent: { type: Number },\n    status: { type: String, enum: ['active', 'completed', 'cancelled'], default: 'active' }\n";

const NET = '{ $toDouble: { $ifNull: ["$partnerAmount", { $ifNull: ["$totalAmount", 0] }] } }';

const patches = [
  {
    file: 'controllers/User/walletController.js',
    marker: 'settleService',
    edits: [
      {
        find: "const { sendCrmEvent } = require('../../services/bookingEventsService');\n",
        replace: "const { sendCrmEvent } = require('../../services/bookingEventsService');\nconst { settleService } = require('../../services/commission/settlementService');\n"
      },
      { find: SCHEMA_OLD, replace: SCHEMA_NEW },
      {
        find: "        user.walletBalance -= totalDeduct;\n        partner.walletBalance = (partner.walletBalance || 0) + totalDeduct;\n",
        replace: "        const split = await settleService({\n            sourceType: 'chat_session',\n            sourceId: chat._id,\n            partnerId: partner._id,\n            userId: user._id,\n            serviceType: 'chat',\n            grossAmount: totalDeduct,\n            session\n        });\n        user.walletBalance -= totalDeduct;\n        partner.walletBalance = (partner.walletBalance || 0) + split.partnerAmount;\n"
      },
      {
        find: "        chat.totalAmount = totalDeduct;\n",
        replace: "        chat.totalAmount = totalDeduct;\n        chat.partnerAmount = split.partnerAmount;\n        chat.commissionAmount = split.adminAmount;\n        chat.commissionPercent = split.commissionPct;\n"
      }
    ]
  },
  {
    file: 'models/ChatSession/ChatSession.js',
    marker: 'partnerAmount',
    edits: [
      {
        find: "    totalAmount: {\n        type: Number,\n        default: 0\n    },\n",
        replace: "    totalAmount: {\n        type: Number,\n        default: 0\n    },\n    partnerAmount: {\n        type: Number\n    },\n    commissionAmount: {\n        type: Number\n    },\n    commissionPercent: {\n        type: Number\n    },\n"
      }
    ]
  },
  {
    file: 'controllers/exotel/webHookController.js',
    marker: 'creditAdmin',
    edits: [
      {
        find: "                grossAmount: finalCost,\n                legacyPartnerAmount: legacyEarning,\n                session\n",
        replace: "                grossAmount: finalCost,\n                legacyPartnerAmount: legacyEarning,\n                creditAdmin: false,\n                session\n"
      }
    ]
  },
  {
    file: 'controllers/Patner/partnerEarningsController.js',
    marker: 'hasNet',
    edits: [
      { find: SCHEMA_OLD, replace: SCHEMA_NEW },
      {
        find: '          totalAmount: { $toDouble: { $ifNull: ["$totalAmount", 0] } },\n',
        replace: '          totalAmount: ' + NET + ',\n'
      },
      {
        find: '            earnings: { $sum: { $toDouble: { $ifNull: ["$totalAmount", 0] } } },\n',
        replace: '            earnings: { $sum: ' + NET + ' },\n'
      },
      {
        find: "\n      const amount = Number(chat.totalAmount) || (minutes * rate);\n",
        replace: "\n      const grossAmount = Number(chat.totalAmount) || (minutes * rate);\n      const hasNet = chat.partnerAmount !== undefined && chat.partnerAmount !== null;\n      const amount = hasNet ? Number(chat.partnerAmount) : grossAmount;\n"
      },
      {
        find: "\n        earnedAmount: amount,\n        status: chat.status,\n",
        replace: "\n        earnedAmount: amount,\n        ...(hasNet && Number(chat.commissionAmount) > 0\n          ? { grossAmount, commissionPercent: chat.commissionPercent, commissionAmount: chat.commissionAmount }\n          : {}),\n        status: chat.status,\n"
      },
      {
        find: "\n        const amount = Number(chat.totalAmount) || (minutes * rate);\n",
        replace: "\n        const grossAmount = Number(chat.totalAmount) || (minutes * rate);\n        const hasNet = chat.partnerAmount !== undefined && chat.partnerAmount !== null;\n        const amount = hasNet ? Number(chat.partnerAmount) : grossAmount;\n"
      },
      {
        find: "\n            earnedAmount: amount,\n            status: chat.status,\n",
        replace: "\n            earnedAmount: amount,\n            ...(hasNet && Number(chat.commissionAmount) > 0\n              ? { grossAmount, commissionPercent: chat.commissionPercent, commissionAmount: chat.commissionAmount }\n              : {}),\n            status: chat.status,\n"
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
