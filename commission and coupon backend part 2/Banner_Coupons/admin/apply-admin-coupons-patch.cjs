const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const revert = args.includes('--revert');
const root = args.find((a) => !a.startsWith('--')) || path.join(process.cwd(), 'src');
const BACKUP = '.bak-coupons';

const NAV_BLOCK = `
          {/* Coupons */}
          <NavLink
            to="/coupons"
            className={({ isActive }) =>
              \`an-nav-item \${isActive ? "is-active" : ""}\`
            }
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9a2 2 0 0 0 0 6v3a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-3a2 2 0 0 1 0-6V6a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1z" /><path d="M13 5v2M13 17v2M13 11v2" /></svg>
            <span className="an-nav-text">Coupons</span>
          </NavLink>
`;

const patches = [
  {
    file: 'App.jsx',
    marker: 'pages/Coupons/Coupons.jsx',
    edits: [
      {
        find: 'import BankAccountManagement from "./pages/Bankaccount/Bankaccountmanagement.jsx";\n',
        replace: 'import BankAccountManagement from "./pages/Bankaccount/Bankaccountmanagement.jsx";\nimport Coupons from "./pages/Coupons/Coupons.jsx";\n'
      },
      {
        find: '              <Route path="/keywords" element={<RestrictionKeywords />} />\n',
        replace: '              <Route path="/keywords" element={<RestrictionKeywords />} />\n              <Route path="/coupons" element={<Coupons />} />\n'
      }
    ]
  },
  {
    file: 'components/Sidebar/Sidebar.jsx',
    marker: '{/* Coupons */}',
    edits: [
      {
        find: '        </nav>\n\n        {/* Logout Button */}',
        replace: NAV_BLOCK + '        </nav>\n\n        {/* Logout Button */}'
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
      console.log(`reverted    ${patch.file}`);
    } else {
      console.log(`no backup   ${patch.file}`);
    }
    continue;
  }

  if (!fs.existsSync(target)) {
    console.log(`MISSING     ${patch.file}`);
    failed = true;
    continue;
  }

  const original = fs.readFileSync(target, 'utf8');
  if (original.includes(patch.marker)) {
    console.log(`already     ${patch.file}`);
    continue;
  }

  const eol = original.includes('\r\n') ? '\r\n' : '\n';
  let updated = original;
  let ok = true;
  patch.edits.forEach((edit, i) => {
    const find = toEol(edit.find, eol);
    const found = countOccurrences(updated, find);
    if (found !== 1) {
      console.log(`FAILED      ${patch.file} (edit ${i + 1}: expected 1 match, found ${found})`);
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
  console.log(`${dryRun ? 'would patch ' : 'patched     '}${patch.file}`);
}

if (failed) {
  console.error('\nSome files could not be patched. Nothing was changed for those files.');
  process.exit(1);
}
