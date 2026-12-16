#!/usr/bin/env node
const fs = require('fs');
const path = require('path');

const BACKUP_SUFFIX = '.bak-inbox';
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const revert = args.includes('--revert');
const root = path.resolve(args.find((arg) => !arg.startsWith('--')) || process.cwd());

const REQUIRED_NEW_FILES = [
    'models/Notification/InboxNotification.js',
    'services/inboxService.js',
    'controllers/Notification/inboxController.js',
    'routes/inbox/inboxRoutes.js'
];

const OPERATIONS = [
    {
        file: 'app.js',
        description: 'Mount /api/inbox',
        find: 'app.use("/api/admin/notifications", adminNotificationRoutes);',
        replace: 'app.use("/api/admin/notifications", adminNotificationRoutes);\napp.use("/api/inbox", require("./routes/inbox/inboxRoutes"));',
        applied: 'routes/inbox/inboxRoutes'
    },
    {
        file: 'controllers/admin/adminNotificationController.js',
        description: 'Skip per-token inbox saving for admin broadcasts',
        find: 'tokens.map((token) => sendPushNotification(token, dataPayload, notificationPayload))',
        replace: 'tokens.map((token) => sendPushNotification(token, dataPayload, notificationPayload, { skipInbox: true }))',
        applied: 'skipInbox: true'
    },
    {
        file: 'controllers/admin/adminNotificationController.js',
        description: 'Store admin broadcasts in recipient inboxes',
        find: '    return res.status(200).json({\n      success: true,\n      message: "Push Notification processed successfully",',
        replace: '    require("../../services/inboxService")\n      .storeBroadcast({ targetType, targetIds, targetModel, title, body, imageUrl })\n      .catch((error) => console.error("Inbox broadcast failed:", error.message));\n\n    return res.status(200).json({\n      success: true,\n      message: "Push Notification processed successfully",',
        applied: 'storeBroadcast'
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
