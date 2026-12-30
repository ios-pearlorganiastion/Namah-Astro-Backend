const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const revert = args.includes('--revert');
const BACKUP = '.bak-applinks';

const patches = [
  {
    file: 'app.js',
    marker: 'appLinkRoutes',
    edits: [
      {
        find: 'app.use("/api/crm", require("./routes/crmRoutes"));\n',
        replace: 'app.use(require("./routes/appLinkRoutes"));\napp.use("/api/crm", require("./routes/crmRoutes"));\n'
      }
    ]
  },
  {
    file: 'routes/crmRoutes.js',
    marker: 'createCrmLink',
    edits: [
      {
        find: "} = require('../controllers/crmIntegrationController');\n",
        replace: "} = require('../controllers/crmIntegrationController');\nconst { createCrmLink } = require('../controllers/appLinkController');\n"
      },
      {
        find: "router.post('/payment-links', createPaymentLink);\n",
        replace: "router.post('/payment-links', createPaymentLink);\nrouter.post('/links', createCrmLink);\n"
      }
    ]
  },
  {
    file: 'services/bookingEventsService.js',
    marker: 'linkForEvent',
    edits: [
      {
        find: "const moment = require('moment-timezone');\n",
        replace: "const moment = require('moment-timezone');\nconst { linkForEvent } = require('./appLinkService');\n"
      },
      {
        find: "    axios.post(EVENTS_URL, {\n        event,\n",
        replace: "    linkForEvent({ user, event, ref }).catch(() => ({})).then((link) => axios.post(EVENTS_URL, {\n        event,\n"
      },
      {
        find: "        name: user.fullName || user.name || 'User',\n        data\n    }, {\n",
        replace: "        name: user.fullName || user.name || 'User',\n        data: { ...data, ...link }\n    }, {\n"
      },
      {
        find: "        timeout: 8000\n    }).then((response) => {\n",
        replace: "        timeout: 8000\n    })).then((response) => {\n"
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
