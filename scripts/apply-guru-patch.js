#!/usr/bin/env node
const fs = require('fs');
const path = require('path');

const BACKUP_SUFFIX = '.bak-guru';
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const revert = args.includes('--revert');
const root = path.resolve(args.find((arg) => !arg.startsWith('--')) || process.cwd());

const REQUIRED_NEW_FILES = [
    'controllers/User/guruController.js',
    'controllers/admin/adminGuruController.js',
    'routes/UserRoutes/guruRoutes.js',
    'routes/AdminRoutes/adminGuruRoutes.js'
];

const MOUNTS = [
    'app.use("/api/user/gurus", require("./routes/UserRoutes/guruRoutes"));',
    'app.use("/api/admin/gurus", require("./routes/AdminRoutes/adminGuruRoutes"));'
].join('\n');

const VIDEO_BLOG_MOUNT = 'app.use("/api/video-blogs", require("./routes/Articles/videoBlogRoutes"));';

const OPERATIONS = [
    {
        file: 'app.js',
        description: 'Mount guru routes',
        find: VIDEO_BLOG_MOUNT,
        replace: `${VIDEO_BLOG_MOUNT}\n${MOUNTS}`,
        applied: 'app.use("/api/user/gurus"'
    },
    {
        file: 'models/Partner/Partner.js',
        description: 'Add partner kind (astrologer | guru)',
        find: '    role: {\n      type: String,\n      default: "partner",\n    },\n',
        replace: '    role: {\n      type: String,\n      default: "partner",\n    },\n    kind: {\n      type: String,\n      enum: ["astrologer", "guru"],\n      default: "astrologer",\n      index: true,\n    },\n',
        applied: 'enum: ["astrologer", "guru"]'
    },
    {
        file: 'controllers/User/userAuth.js',
        description: 'Keep gurus out of the astrologer search list',
        find: "        const { search } = req.query;\n        let query = {\n            isVerified: true,",
        replace: "        const { search } = req.query;\n        let query = {\n            kind: { $ne: 'guru' },\n            isVerified: true,",
        applied: "kind: { $ne: 'guru' },\n            isVerified: true,"
    },
    {
        file: 'controllers/User/userAuth.js',
        description: 'Keep gurus out of the astrologer lists (getPartners, getAllPartnersForUser)',
        find: '        const partners = await Partner.find({\n            isVerified: true,',
        replace: "        const partners = await Partner.find({\n            kind: { $ne: 'guru' },\n            isVerified: true,",
        count: 2,
        applied: "Partner.find({\n            kind: { $ne: 'guru' },"
    },
    {
        file: 'controllers/Patner/partnerAuth.js',
        description: 'Keep gurus out of the top astrologers list',
        find: '    let query = {\n      isActive: true,\n      profileApprovalStatus: "Approved",',
        replace: '    let query = {\n      kind: { $ne: "guru" },\n      isActive: true,\n      profileApprovalStatus: "Approved",',
        applied: 'kind: { $ne: "guru" },\n      isActive: true,'
    },
    {
        file: 'controllers/Patner/partnerAuth.js',
        description: 'Accept kind when a partner completes registration',
        find: '      categories,\n    } = req.body;',
        replace: '      categories,\n      kind,\n    } = req.body;',
        applied: '      categories,\n      kind,\n    } = req.body;'
    },
    {
        file: 'controllers/Patner/partnerAuth.js',
        description: 'Store kind on registration',
        find: '    partner.bio = bio;\n    partner.isProfileComplete = true;',
        replace: '    partner.bio = bio;\n    if (kind === "guru" || kind === "astrologer") {\n      partner.kind = kind;\n    }\n    partner.isProfileComplete = true;',
        applied: 'partner.kind = kind;'
    }
];

const fail = (message) => {
    console.error(`\nABORTED: ${message}\nNo files were changed.`);
    process.exit(1);
};

const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8').replace(/\r\n/g, '\n');

const countOccurrences = (text, needle) => text.split(needle).length - 1;

const runRevert = () => {
    const files = [...new Set(OPERATIONS.map((op) => op.file))];
    let restored = 0;
    for (const file of files) {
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

    const authSource = read('middleware/auth.js');
    if (!authSource.includes('verifyTokenOrGuest')) {
        fail('middleware/auth.js has no verifyTokenOrGuest. Apply the guest-mode update first.');
    }

    const pending = new Map();
    const report = [];

    for (const op of OPERATIONS) {
        const full = path.join(root, op.file);
        if (!fs.existsSync(full)) fail(`File not found: ${op.file}`);

        const current = pending.has(op.file) ? pending.get(op.file) : read(op.file);
        const expected = op.count || 1;

        if (op.applied ? current.includes(op.applied) : current.includes(op.replace)) {
            report.push(`skip     ${op.file}  (already applied) ${op.description}`);
            continue;
        }

        const found = countOccurrences(current, op.find);
        if (found !== expected) {
            fail(`${op.file}: expected ${expected} match(es) but found ${found} for "${op.description}". The file differs from the version this patch was written for.`);
        }

        pending.set(op.file, current.split(op.find).join(op.replace));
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
