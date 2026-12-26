const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const revert = args.includes('--revert');
const BACKUP = '.bak-roleguard';

const patches = [
  {
    file: 'controllers/Patner/partnerAuth.js',
    marker: 'roleGuard',
    edits: [
      {
        find: 'const { stageProfileChanges } = require("../../services/partnerReviewService");\n',
        replace: 'const { stageProfileChanges } = require("../../services/partnerReviewService");\nconst roleGuard = require("../../utils/roleGuard");\nconst Pandit = require("../../models/Pandit/Pandit");\n'
      },
      {
        find: '      role,\n      firebaseUid: bodyUid,\n    } = req.body;',
        replace: '      role,\n      firebaseUid: bodyUid,\n      kind: bodyKind,\n    } = req.body;'
      },
      {
        find: '    let partner = await Partner.findOne({ mobile });\n    const assignedRole = partner ? partner.role : "partner";\n',
        replace: '    let partner = await Partner.findOne({ mobile });\n\n    const requestedKind = roleGuard.normalizeKind(bodyKind);\n    if (partner && partner.isProfileComplete && requestedKind && partner.kind && partner.kind !== requestedKind) {\n      return roleGuard.sendRoleMismatch(res, partner.kind);\n    }\n    if ((!partner || !partner.isProfileComplete) && (await roleGuard.findCompletedPandit(Pandit, mobile))) {\n      return roleGuard.sendRoleMismatch(res, "pandit");\n    }\n\n    const assignedRole = partner ? partner.role : "partner";\n'
      },
      {
        find: '        role: partner.role,\n        isProfileComplete: partner.isProfileComplete,\n        profileApprovalStatus: partner.profileApprovalStatus,\n        isActive: partner.isActive,\n        deactivatedBy: partner.deactivatedBy,\n        reactivateAt: partner.reactivateAt,\n        firebaseUid: partner.firebaseUid,\n      },\n    });\n  } catch (error) {\n    return res.status(401).json({\n      success: false,\n      message: "Invalid or expired Firebase token",',
        replace: '        role: partner.role,\n        kind: partner.kind || "astrologer",\n        isProfileComplete: partner.isProfileComplete,\n        profileApprovalStatus: partner.profileApprovalStatus,\n        isActive: partner.isActive,\n        deactivatedBy: partner.deactivatedBy,\n        reactivateAt: partner.reactivateAt,\n        firebaseUid: partner.firebaseUid,\n      },\n    });\n  } catch (error) {\n    return res.status(401).json({\n      success: false,\n      message: "Invalid or expired Firebase token",'
      }
    ]
  },
  {
    file: 'controllers/Pandit/panditAuthController.js',
    marker: 'roleGuard',
    edits: [
      {
        find: "const { isDevLoginEnabled } = require('../../config/security');\n",
        replace: "const { isDevLoginEnabled } = require('../../config/security');\nconst roleGuard = require('../../utils/roleGuard');\nconst Partner = require('../../models/Partner/Partner');\n"
      },
      {
        find: '        let pandit = await Pandit.findOne({ mobile });\n\n        if (!pandit) {\n            pandit = await Pandit.create({',
        replace: '        let pandit = await Pandit.findOne({ mobile });\n\n        if (!pandit || !pandit.isProfileComplete) {\n            const ownerPartner = await roleGuard.findCompletedPartner(Partner, mobile);\n            if (ownerPartner) {\n                return roleGuard.sendRoleMismatch(res, ownerPartner.kind || \'astrologer\');\n            }\n        }\n\n        if (!pandit) {\n            pandit = await Pandit.create({'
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
  const staged = [];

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

    staged.push({ target, backup, updated, file: patch.file });
  }

  if (failed) {
    results.forEach((line) => console.log(line));
    console.error('\nNothing was changed because at least one file could not be patched.');
    process.exit(1);
  }

  staged.forEach(({ target, backup, updated, file }) => {
    if (!dryRun) {
      if (!fs.existsSync(backup)) fs.copyFileSync(target, backup);
      fs.writeFileSync(target, updated, 'utf8');
    }
    results.push(`${dryRun ? 'would patch' : 'patched    '} ${file}`);
  });

  results.forEach((line) => console.log(line));
};

run();
