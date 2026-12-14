#!/usr/bin/env node
const fs = require('fs');
const path = require('path');

const BACKUP_SUFFIX = '.bak-livesched';
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const revert = args.includes('--revert');
const root = path.resolve(args.find((arg) => !arg.startsWith('--')) || process.cwd());

const REQUIRED_NEW_FILES = [
    'models/Agora/ScheduledLive.js',
    'controllers/agora/liveScheduleController.js',
    'controllers/agora/liveSharePage.js',
    'routes/agora/liveScheduleRoutes.js',
    'services/liveScheduleService.js',
    'services/liveScheduleJob.js'
];

const ANCHOR = 'app.use("/api/guest", require("./routes/GuestRoutes/guestRoutes"));';

const BLOCK = [
    'const liveScheduleRoutes = require("./routes/agora/liveScheduleRoutes");',
    'app.use("/api/partner/live-schedule", liveScheduleRoutes.partnerRouter);',
    'app.use("/api/user/live-schedule", liveScheduleRoutes.userRouter);',
    'app.use("/l", liveScheduleRoutes.shareRouter);',
    'require("./services/liveScheduleJob").start();'
].join('\n');

const OPERATIONS = [
    {
        file: 'app.js',
        description: 'Mount scheduled live routes and start the reminder job',
        find: ANCHOR,
        replace: `${ANCHOR}\n${BLOCK}`,
        applied: 'liveScheduleRoutes.partnerRouter'
    }
];

const fail = (message) => {
    console.error(`\nABORTED: ${message}\nNo files were changed.`);
    process.exit(1);
};

const readRaw = (relative) => fs.readFileSync(path.join(root, relative), 'utf8');
const countOccurrences = (text, needle) => text.split(needle).length - 1;

const runRevert = () => {
    let restored = 0;
    for (const file of [...new Set(OPERATIONS.map((op) => op.file))]) {
        const full = path.join(root, file);
        const backup = full + BACKUP_SUFFIX;
        if (fs.existsSync(backup)) {
            if (!dryRun) {
                fs.copyFileSync(backup, full);
                fs.unlinkSync(backup);
            }
            console.log(`${dryRun ? 'would restore' : 'restored'}  ${file}`);
            restored += 1;
        }
    }
    console.log(restored ? `\nReverted ${restored} file(s).` : '\nNothing to revert.');
};

const run = () => {
    for (const file of REQUIRED_NEW_FILES) {
        if (!fs.existsSync(path.join(root, file))) {
            fail(`Missing new file ${file}. Copy the delivered files into the backend first.`);
        }
    }
    if (!readRaw('middleware/auth.js').includes('verifyTokenOrGuest')) {
        fail('middleware/auth.js has no verifyTokenOrGuest. Apply the guest-mode update first.');
    }

    const pending = new Map();
    const report = [];

    for (const op of OPERATIONS) {
        const full = path.join(root, op.file);
        if (!fs.existsSync(full)) fail(`File not found: ${op.file}`);

        const raw = pending.has(op.file) ? pending.get(op.file) : readRaw(op.file);
        const eol = raw.includes('\r\n') ? '\r\n' : '\n';
        const current = raw.replace(/\r\n/g, '\n');

        if (current.includes(op.applied)) {
            report.push(`skip     ${op.file}  (already applied) ${op.description}`);
            continue;
        }

        const found = countOccurrences(current, op.find);
        if (found !== 1) {
            fail(`${op.file}: expected 1 match but found ${found} for "${op.description}". The file differs from the version this patch was written for.`);
        }

        const next = current.split(op.find).join(op.replace);
        pending.set(op.file, eol === '\r\n' ? next.replace(/\n/g, '\r\n') : next);
        report.push(`patch    ${op.file}  ${op.description}`);
    }

    console.log(report.join('\n'));

    if (dryRun) {
        console.log(`\nDry run complete. ${pending.size} file(s) would change.`);
        return;
    }

    for (const [file, content] of pending) {
        const full = path.join(root, file);
        const backup = full + BACKUP_SUFFIX;
        if (!fs.existsSync(backup)) fs.copyFileSync(full, backup);
        fs.writeFileSync(full, content, 'utf8');
    }

    console.log(`\nDone. ${pending.size} file(s) changed. Backups saved with the suffix ${BACKUP_SUFFIX}.`);
};

if (revert) runRevert();
else run();
