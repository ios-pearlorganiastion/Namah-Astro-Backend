const fs = require('fs');
const path = require('path');

const root = process.argv.find((a) => !a.startsWith('--') && a !== process.argv[0] && a !== process.argv[1]) || process.cwd();
const dryRun = process.argv.includes('--dry-run');
const revert = process.argv.includes('--revert');

const edits = [
    {
        file: 'app.js',
        marker: 'chatUserRoutes',
        steps: [
            {
                find: 'const ticketRoutes = require("./routes/ticketRoutes/ticketRoutes");',
                add: '\nconst chatUserRoutes = require("./routes/AdminRoutes/chatUserRoutes");',
                after: true
            },
            {
                find: 'app.use("/api/admin", adminAuthRoutes);',
                add: '\napp.use("/api/admin/chat-user", chatUserRoutes);',
                after: true,
                before: true
            }
        ]
    },
    {
        file: 'routes/ticketRoutes/ticketRoutes.js',
        marker: 'getTicketSummaryAdmin',
        steps: [
            {
                find: '    updateTicketStatusAdmin\n}',
                replace: '    updateTicketStatusAdmin,\n    getTicketSummaryAdmin,\n    markTicketsSeenAdmin\n}'
            },
            {
                find: '\nmodule.exports = router;',
                replace: "\nrouter.get(\n    '/admin/summary',\n    verifyToken,\n    isAdmin,\n    getTicketSummaryAdmin\n);\n\nrouter.post(\n    '/admin/seen',\n    verifyToken,\n    isAdmin,\n    markTicketsSeenAdmin\n);\n\nmodule.exports = router;"
            }
        ]
    }
];

const fail = (msg) => { console.error(`ERROR: ${msg}`); process.exit(1); };

for (const e of edits) {
    const p = path.join(root, e.file);
    const bak = `${p}.bak-support`;
    if (!fs.existsSync(p)) fail(`${e.file} not found in ${root}`);

    if (revert) {
        if (fs.existsSync(bak)) {
            fs.copyFileSync(bak, p);
            fs.unlinkSync(bak);
            console.log(`reverted ${e.file}`);
        } else {
            console.log(`no backup for ${e.file}`);
        }
        continue;
    }

    let src = fs.readFileSync(p, 'utf8');
    if (src.includes(e.marker)) {
        console.log(`already applied: ${e.file}`);
        continue;
    }

    const crlf = src.includes('\r\n');
    let work = crlf ? src.replace(/\r\n/g, '\n') : src;

    for (const s of e.steps) {
        const count = work.split(s.find).length - 1;
        if (count !== 1) fail(`${e.file}: expected exactly one match for ${JSON.stringify(s.find)}, found ${count}`);
        if (s.replace !== undefined) {
            work = work.replace(s.find, () => s.replace);
        } else if (s.before) {
            work = work.replace(s.find, () => `${s.add.trimStart()}\n${s.find}`);
        } else {
            work = work.replace(s.find, () => s.find + s.add);
        }
    }

    const out = crlf ? work.replace(/\n/g, '\r\n') : work;
    if (dryRun) {
        console.log(`would patch ${e.file}`);
        continue;
    }
    fs.copyFileSync(p, bak);
    fs.writeFileSync(p, out);
    console.log(`patched ${e.file}`);
}
