const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const revert = args.includes('--revert');
const BACKUP = '.bak-phase4';

const SETTLE_REQ = 'require("../../services/commission/settlementService")';

const patches = [
  {
    file: 'app.js',
    marker: 'payoutRoutes',
    edits: [
      {
        find: 'app.use("/api/admin/earnings", require("./routes/AdminRoutes/earningsDashboardRoutes"));',
        replace: 'app.use("/api/admin/earnings", require("./routes/AdminRoutes/earningsDashboardRoutes"));\napp.use("/api/admin/payouts", require("./routes/AdminRoutes/payoutRoutes"));'
      },
      {
        find: 'app.use("/api/partner/bank-account", partnerBankRoutes);',
        replace: 'app.use("/api/partner/bank-account", partnerBankRoutes);\napp.use("/api/partner/payouts", require("./routes/PatnerRoutes/partnerPayoutRoutes"));'
      }
    ]
  },
  {
    file: 'models/Admin/AdminAuditLog.js',
    marker: 'payout_run_create',
    edits: [
      {
        find: "    'commission_mode_change'\n];",
        replace: "    'commission_mode_change',\n    'payout_settings_change',\n    'payout_run_create',\n    'payout_run_approve',\n    'payout_run_cancel',\n    'payout_item_update',\n    'payout_export',\n    'partner_tax_update'\n];"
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
