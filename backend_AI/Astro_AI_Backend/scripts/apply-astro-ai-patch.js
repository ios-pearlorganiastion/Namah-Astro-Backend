#!/usr/bin/env node
const fs = require('fs');
const path = require('path');

const BACKUP_SUFFIX = '.bak-astroai';
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const revert = args.includes('--revert');
const root = path.resolve(args.find((arg) => !arg.startsWith('--')) || process.cwd());

const REQUIRED_NEW_FILES = [
    'models/AstroAi/AstroAiConfig.js',
    'models/AstroAi/AstroAiCounter.js',
    'models/AstroAi/AstroAiLock.js',
    'models/AstroAi/AstroAiReading.js',
    'models/AstroAi/DailyHoroscope.js',
    'services/astroAi/geminiClient.js',
    'services/astroAi/horoscopeJob.js',
    'controllers/AstroAi/astroAiController.js',
    'controllers/admin/adminAstroAiController.js',
    'routes/AstroAi/astroAiRoutes.js',
    'routes/AdminRoutes/adminAstroAiRoutes.js'
];

const ANCHOR = 'app.use("/api/tickets", ticketRoutes);';

const BLOCK = [
    'app.use("/api/astro-ai", require("./routes/AstroAi/astroAiRoutes"));',
    'app.use("/api/admin/astro-ai", require("./routes/AdminRoutes/adminAstroAiRoutes"));',
    'require("./services/astroAi/horoscopeJob").start();'
].join('\n');

const OPERATIONS = [
    {
        file: 'app.js',
        description: 'Mount Astro AI routes and start the daily horoscope job',
        find: ANCHOR,
        replace: `${ANCHOR}\n${BLOCK}`,
        applied: '/api/astro-ai'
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
    if (!fs.existsSync(path.join(root, 'models/kundali/Kundali.js'))) {
        fail('models/kundali/Kundali.js not found.');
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
