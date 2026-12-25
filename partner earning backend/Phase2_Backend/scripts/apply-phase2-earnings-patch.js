const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const revert = args.includes('--revert');
const BACKUP = '.bak-phase2';

const patches = [
  {
    file: 'controllers/Patner/partnerEarningsController.js',
    marker: 'earningsAdjustment',
    edits: [
      {
        find: 'const Booking = require("../../models/Booking/Booking");\n',
        replace: 'const Booking = require("../../models/Booking/Booking");\nconst {\n  getLiveCommissionTotals,\n  getLiveCommissionByBucket,\n  getLiveLedgerBySource,\n  applyLedgerRow,\n} = require("../../services/commission/earningsAdjustment");\n'
      },
      {
        find: '    const formatData = (item) => ({\n      totalEarnings: Math.round((item?.totalEarnings || 0) * 100) / 100,',
        replace: '    const commissionTotals = await getLiveCommissionTotals(partnerObjId, {\n      startOfToday,\n      endOfToday,\n      startOfWeek,\n      endOfWeek,\n      startOfMonth,\n      endOfMonth,\n    });\n    const netOf = (item, key) =>\n      item ? { ...item, totalEarnings: (item.totalEarnings || 0) - (commissionTotals[key] || 0) } : item;\n\n    const formatData = (item) => ({\n      totalEarnings: Math.round((item?.totalEarnings || 0) * 100) / 100,'
      },
      {
        find: '        lifetime: formatData(summary[0]?.lifetime[0]),\n        today: formatData(summary[0]?.today[0]),\n        thisWeek: formatData(summary[0]?.weekly[0]),\n        thisMonth: formatData(summary[0]?.monthly[0]),',
        replace: '        lifetime: formatData(netOf(summary[0]?.lifetime[0], "lifetime")),\n        today: formatData(netOf(summary[0]?.today[0], "today")),\n        thisWeek: formatData(netOf(summary[0]?.weekly[0], "weekly")),\n        thisMonth: formatData(netOf(summary[0]?.monthly[0], "monthly")),'
      },
      {
        find: '    const formattedAnalytics = analytics.map(item => ({',
        replace: '    const commissionByBucket = await getLiveCommissionByBucket(partnerObjId, groupFormat, type);\n    analytics = analytics.map(item => ({\n      ...item,\n      earnings: (item.earnings || 0) - (commissionByBucket.get(item._id) || 0),\n    }));\n\n    const formattedAnalytics = analytics.map(item => ({'
      },
      {
        find: '    let allInteractions = [...formattedSessionCalls, ...formattedChatCalls];',
        replace: '    const ledgerRows = await getLiveLedgerBySource(\n      partnerObjId,\n      formattedSessionCalls.map((call) => call.sessionId)\n    );\n    const netSessionCalls = formattedSessionCalls.map((call) =>\n      applyLedgerRow(call, ledgerRows.get(String(call.sessionId)))\n    );\n\n    let allInteractions = [...netSessionCalls, ...formattedChatCalls];'
      },
      {
        find: '    if (call) {\n      const durationSeconds = Number(call.durationInSeconds) || 0;',
        replace: '    if (call) {\n      const detailLedger = await getLiveLedgerBySource(partnerObjId, [call._id]);\n      const durationSeconds = Number(call.durationInSeconds) || 0;'
      },
      {
        find: '      return res.status(200).json({\n        success: true,\n        data: {\n          sessionId: call._id,\n          sessionType: call.type || \'call\',',
        replace: '      return res.status(200).json({\n        success: true,\n        data: applyLedgerRow({\n          sessionId: call._id,\n          sessionType: call.type || \'call\','
      },
      {
        find: '              }\n            : null,\n        },\n      });\n    }\n\n    const ChatSession = getChatSessionModel();',
        replace: '              }\n            : null,\n        }, detailLedger.get(String(call._id))),\n      });\n    }\n\n    const ChatSession = getChatSessionModel();'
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
