#!/usr/bin/env node
const fs = require('fs');
const path = require('path');

const BACKUP_SUFFIX = '.bak-guest';
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const revert = args.includes('--revert');
const root = path.resolve(args.find((arg) => !arg.startsWith('--')) || process.cwd());

const REQUIRED_NEW_FILES = [
    'middleware/rateLimit.js',
    'models/Guest/GuestSession.js',
    'controllers/Guest/guestController.js',
    'routes/GuestRoutes/guestRoutes.js'
];

const MOUNTS = 'app.use("/api/guest", require("./routes/GuestRoutes/guestRoutes"));';

const VIDEO_BLOG_MOUNT = 'app.use("/api/video-blogs", require("./routes/Articles/videoBlogRoutes"));';

const GUEST_ROUTE_SWAPS = [
    ['routes/UserRoutes/userAuth.js', "router.get('/partners', verifyToken, isUser, getPartners);", "router.get('/partners', verifyTokenOrGuest, isUserOrGuest, getPartners);"],
    ['routes/UserRoutes/userAuth.js', "router.get('/all-partners', verifyToken, isUser, getAllPartnersForUser);", "router.get('/all-partners', verifyTokenOrGuest, isUserOrGuest, getAllPartnersForUser);"],
    ['routes/UserRoutes/userAuth.js', 'router.get("/search-experts", verifyToken, isUser, searchExperts);', 'router.get("/search-experts", verifyTokenOrGuest, isUserOrGuest, searchExperts);'],
    ['routes/PatnerRoutes/partnerAuth.js', 'router.get("/top-astrologers", verifyToken, getTopAstrologers);', 'router.get("/top-astrologers", verifyTokenOrGuest, getTopAstrologers);'],
    ['routes/PatnerRoutes/partnerAuth.js', 'router.get("/astrologerById/:id", verifyToken, getAstrologerById);', 'router.get("/astrologerById/:id", verifyTokenOrGuest, getAstrologerById);'],
    ['routes/Rituals/RitualsRoutes.js', "router.get('/rituals', verifyToken, ritualController.getRituals);", "router.get('/rituals', verifyTokenOrGuest, ritualController.getRituals);"],
    ['routes/Rituals/RitualsRoutes.js', "router.get('/rituals/search', verifyToken, ritualController.searchRituals);", "router.get('/rituals/search', verifyTokenOrGuest, ritualController.searchRituals);"],
    ['routes/Rituals/RitualsRoutes.js', "router.get('/rituals/detail/:id', verifyToken, ritualController.getRitualById);", "router.get('/rituals/detail/:id', verifyTokenOrGuest, ritualController.getRitualById);"],
    ['routes/Articles/ArticleRoutes.js', "router.get('/list', verifyToken,isUser,getAllArticles);", "router.get('/list', verifyTokenOrGuest, isUserOrGuest, getAllArticles);"],
    ['routes/Articles/ArticleRoutes.js', "router.get('/featured', verifyToken,isUser,getFeaturedArticle);", "router.get('/featured', verifyTokenOrGuest, isUserOrGuest, getFeaturedArticle);"],
    ['routes/Articles/ArticleRoutes.js', "router.get('/categories',  verifyToken,isUser,getCategoriesList);", "router.get('/categories', verifyTokenOrGuest, isUserOrGuest, getCategoriesList);"],
    ['routes/Articles/ArticleRoutes.js', "router.get('/detail/:slug', verifyToken,isUser, getArticleDetail);", "router.get('/detail/:slug', verifyTokenOrGuest, isUserOrGuest, getArticleDetail);"],
    ['routes/Articles/ArticleRoutes.js', "router.get('/related',  verifyToken,isUser,getRelatedArticles);", "router.get('/related', verifyTokenOrGuest, isUserOrGuest, getRelatedArticles);"]
].map(([file, find, replace]) => ({ file, description: 'Allow guest tokens on a public browse route', find, replace }));

const OPERATIONS = [
    {
        file: 'app.js',
        description: 'Mount guest session route',
        find: VIDEO_BLOG_MOUNT,
        replace: `${VIDEO_BLOG_MOUNT}\n${MOUNTS}`,
        applied: 'app.use("/api/guest"'
    },
    {
        file: 'routes/UserRoutes/userAuth.js',
        description: 'Import guest-aware middleware',
        find: "const { verifyToken, isUser } = require('../../middleware/auth');",
        replace: "const { verifyToken, verifyTokenOrGuest, isUser, isUserOrGuest } = require('../../middleware/auth');",
        applied: 'verifyTokenOrGuest, isUser, isUserOrGuest'
    },
    {
        file: 'routes/PatnerRoutes/partnerAuth.js',
        description: 'Import guest-aware middleware',
        find: "const { verifyToken, isPartner } = require('../../middleware/auth');",
        replace: "const { verifyToken, verifyTokenOrGuest, isPartner } = require('../../middleware/auth');",
        applied: 'verifyTokenOrGuest, isPartner'
    },
    {
        file: 'routes/Rituals/RitualsRoutes.js',
        description: 'Import guest-aware middleware',
        find: "const { verifyToken, isAdmin, isPandit, isUser } = require('../../middleware/auth');",
        replace: "const { verifyToken, verifyTokenOrGuest, isAdmin, isPandit, isUser } = require('../../middleware/auth');",
        applied: 'verifyTokenOrGuest, isAdmin, isPandit'
    },
    {
        file: 'routes/Articles/ArticleRoutes.js',
        description: 'Import guest-aware middleware',
        find: "const { verifyToken , isAdmin,isUser} = require('../../middleware/auth');",
        replace: "const { verifyToken, verifyTokenOrGuest, isAdmin, isUser, isUserOrGuest } = require('../../middleware/auth');",
        applied: 'verifyTokenOrGuest, isAdmin, isUser, isUserOrGuest'
    },
    ...GUEST_ROUTE_SWAPS
];

const fail = (message) => {
    console.error(`\nABORTED: ${message}\nNo files were changed.`);
    process.exit(1);
};

const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8');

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
        fail('middleware/auth.js is still the old version. Replace it with the delivered file first.');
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
