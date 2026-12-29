const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const revert = args.includes('--revert');
const BACKUP = '.bak-ritualpaging';

const FILE = 'controllers/User/userRitualController.js';
const MARKER = 'listRituals';

const edits = [
  {
    find: "const getRituals = async (req, res) => {\n    try {\n        const rituals = await Ritual.find({ isLive: true });\n        return res.status(200).json({ success: true, data: rituals });\n    } catch (error) {\n        return res.status(500).json({ success: false, message: error.message });\n    }\n};\n",
    replace: "const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&');\n\nconst buildRitualFilter = (query) => {\n    const filter = { isLive: true };\n    const term = String(query.search || query.q || '').trim();\n    if (term) filter.title = { $regex: escapeRegex(term), $options: 'i' };\n    const category = String(query.category || '').trim();\n    if (category) filter.category = { $regex: `^${escapeRegex(category)}$`, $options: 'i' };\n    return filter;\n};\n\nconst listRituals = async (req, res) => {\n    try {\n        const filter = buildRitualFilter(req.query);\n        const paged = req.query.page !== undefined || req.query.limit !== undefined;\n        if (!paged) {\n            const rituals = await Ritual.find(filter);\n            return res.status(200).json({ success: true, data: rituals });\n        }\n        const page = Math.max(1, parseInt(req.query.page, 10) || 1);\n        const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 12));\n        const [totalItems, rituals] = await Promise.all([\n            Ritual.countDocuments(filter),\n            Ritual.find(filter).sort({ createdAt: 1, _id: 1 }).skip((page - 1) * limit).limit(limit)\n        ]);\n        const totalPages = Math.ceil(totalItems / limit);\n        return res.status(200).json({\n            success: true,\n            data: rituals,\n            pagination: { currentPage: page, totalPages, totalItems, limit, hasNextPage: page < totalPages }\n        });\n    } catch (error) {\n        return res.status(500).json({ success: false, message: error.message });\n    }\n};\n\nconst getRituals = listRituals;\n"
  },
  {
    find: "const searchRituals = async (req, res) => {\n    try {\n        const { search } = req.query;\n        let query = { isLive: true };\n        if (search) {\n            query.title = { $regex: search, $options: 'i' };\n        }\n        const rituals = await Ritual.find(query);\n        return res.status(200).json({ success: true, data: rituals });\n    } catch (error) {\n        return res.status(500).json({ success: false, message: error.message });\n    }\n};\n",
    replace: "const searchRituals = listRituals;\n"
  }
];

const count = (text, needle) => text.split(needle).length - 1;
const toEol = (text, eol) => (eol === '\r\n' ? text.replace(/\r?\n/g, '\r\n') : text);

const target = path.join(root, FILE);
const backup = target + BACKUP;

if (revert) {
  if (fs.existsSync(backup)) {
    if (!dryRun) {
      fs.copyFileSync(backup, target);
      fs.unlinkSync(backup);
    }
    console.log(`reverted   ${FILE}`);
  } else {
    console.log(`no backup  ${FILE}`);
  }
  process.exit(0);
}

const original = fs.readFileSync(target, 'utf8');
if (original.includes(MARKER)) {
  console.log(`already    ${FILE}`);
  process.exit(0);
}

const eol = original.includes('\r\n') ? '\r\n' : '\n';
let updated = original;
for (let i = 0; i < edits.length; i += 1) {
  const find = toEol(edits[i].find, eol);
  const found = count(updated, find);
  if (found !== 1) {
    console.error(`FAILED     ${FILE} (edit ${i + 1}: expected 1 match, found ${found}). Nothing was changed.`);
    process.exit(1);
  }
  updated = updated.replace(find, () => toEol(edits[i].replace, eol));
}

if (!dryRun) {
  if (!fs.existsSync(backup)) fs.copyFileSync(target, backup);
  fs.writeFileSync(target, updated, 'utf8');
}
console.log(`${dryRun ? 'would patch' : 'patched    '} ${FILE}`);
