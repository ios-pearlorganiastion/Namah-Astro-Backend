const fs = require('fs');
const path = require('path');

const target = path.resolve(__dirname, '..', 'app.js');
const backup = target + '.bak-applink';
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const revert = args.includes('--revert');

const FIND = 'app.use("/l", liveScheduleRoutes.shareRouter);';
const REPLACE = 'app.use("/.well-known", require("./routes/wellKnownRoutes"));\napp.use("/l", liveScheduleRoutes.shareRouter);';

if (revert) {
  if (fs.existsSync(backup)) {
    if (!dryRun) {
      fs.copyFileSync(backup, target);
      fs.unlinkSync(backup);
    }
    console.log('reverted   app.js');
  } else {
    console.log('no backup  app.js');
  }
  process.exit(0);
}

const original = fs.readFileSync(target, 'utf8');
if (original.includes('routes/wellKnownRoutes')) {
  console.log('already    app.js');
  process.exit(0);
}

const eol = original.includes('\r\n') ? '\r\n' : '\n';
const find = FIND;
const found = original.split(find).length - 1;
if (found !== 1) {
  console.error(`FAILED     app.js (expected 1 match of the /l share router mount, found ${found}). Nothing was changed.`);
  process.exit(1);
}

const updated = original.replace(find, () => REPLACE.replace(/\n/g, eol));
if (!dryRun) {
  if (!fs.existsSync(backup)) fs.copyFileSync(target, backup);
  fs.writeFileSync(target, updated, 'utf8');
}
console.log(`${dryRun ? 'would patch' : 'patched    '} app.js`);
