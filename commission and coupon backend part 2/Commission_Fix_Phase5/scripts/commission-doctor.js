const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
try { require('dotenv').config({ path: path.join(root, '.env') }); } catch (error) { /* dotenv is optional */ }

const CHECKS = [
  ['controllers/sessionController/sessionController.js', 'settleService', 'chat/call ended from the session API'],
  ['controllers/callController/callWebhookController.js', 'settleService', 'call webhook'],
  ['controllers/exotel/webHookController.js', 'settleService', 'Exotel call webhook'],
  ['controllers/agora/videoCallController.js', 'settleService', 'video call end'],
  ['controllers/agora/agoraController.js', 'settleService', 'Agora booking end'],
  ['controllers/bookingController/bookingController.js', 'settleService', 'booking completion'],
  ['controllers/gift/adminGiftController.js', 'settleService', 'live gifts'],
  ['controllers/User/walletController.js', 'settleService', 'wallet chat end (/api/wallet/end-chat)'],
  ['controllers/exotel/webHookController.js', 'creditAdmin', 'Exotel admin share not credited twice'],
  ['controllers/Patner/partnerEarningsController.js', 'hasNet', 'partner earnings show net chat amount']
];

const line = (ok, text) => console.log(`${ok ? 'OK     ' : 'PROBLEM'}  ${text}`);

const checkFiles = () => {
  console.log('\n1. Code check');
  let bad = 0;
  CHECKS.forEach(([file, marker, label]) => {
    const target = path.join(root, file);
    const ok = fs.existsSync(target) && fs.readFileSync(target, 'utf8').includes(marker);
    if (!ok) bad += 1;
    line(ok, `${label}  (${file})`);
  });
  if (bad) console.log('   -> run the matching apply-phase*-patch script; the PROBLEM lines are paths still paying 100% or not showing net.');
};

const checkDatabase = async () => {
  console.log('\n2. Database check');
  if (!process.env.MONGODB_URI) {
    line(false, 'MONGODB_URI is not set, skipping.');
    return;
  }
  const mongoose = require('mongoose');
  await mongoose.connect(process.env.MONGODB_URI);
  const CommissionRule = require('../models/Commission/CommissionRule');
  const CommissionSettings = require('../models/Commission/CommissionSettings');
  const EarningLedger = require('../models/Commission/EarningLedger');
  const User = require('../models/User');
  const { getEngineMode } = require('../services/commission/commissionService');

  const forced = process.env.COMMISSION_ENGINE_MODE;
  const settings = await CommissionSettings.findOne({ key: 'main' }).lean();
  const mode = await getEngineMode();
  line(mode === 'live', `engine mode in effect: ${mode}` + (forced ? ` (forced by COMMISSION_ENGINE_MODE=${forced} in the server environment)` : ` (saved in database: ${settings ? settings.engineMode : 'nothing saved, default shadow'})`));

  const rules = await CommissionRule.find({ active: true }).lean();
  line(rules.length > 0, `active commission rules: ${rules.length}`);
  rules.forEach((rule) => {
    const scope = rule.partnerId ? `partner ${rule.partnerId}` : rule.partnerKind || 'everyone';
    const future = rule.effectiveFrom && new Date(rule.effectiveFrom) > new Date();
    console.log(`          ${rule.percentage}%  service=${rule.serviceType || 'all'}  for=${scope}  from=${new Date(rule.effectiveFrom).toISOString()}${future ? '  (NOT STARTED YET)' : ''}`);
  });

  const admin = await User.findOne({ role: 'admin' }).sort({ createdAt: 1 }).select('walletBalance fullName').lean();
  line(!!admin, admin ? `admin wallet receiving the commission: balance ${admin.walletBalance}` : 'no user with role "admin" exists, so the admin share cannot be credited');

  const since = new Date(Date.now() - 7 * 86400000);
  const rows = await EarningLedger.aggregate([
    { $match: { settledAt: { $gte: since } } },
    { $group: { _id: { mode: '$mode', serviceType: '$serviceType', ruleMissing: '$ruleMissing' }, count: { $sum: 1 }, gross: { $sum: '$grossPaise' }, admin: { $sum: '$adminPaise' } } },
    { $sort: { '_id.mode': 1, '_id.serviceType': 1 } }
  ]);
  console.log('\n3. Last 7 days settled in the ledger');
  if (!rows.length) console.log('   no ledger rows: no session has gone through the commission engine yet.');
  rows.forEach((r) => console.log(`   mode=${r._id.mode} service=${r._id.serviceType} ruleMissing=${r._id.ruleMissing} sessions=${r.count} gross=${r.gross / 100} admin=${r.admin / 100}`));

  const recent = await EarningLedger.find().sort({ settledAt: -1 }).limit(5).lean();
  console.log('\n4. Latest 5 ledger rows');
  recent.forEach((r) => console.log(`   ${new Date(r.settledAt).toISOString()} ${r.sourceType} ${r.serviceType} mode=${r.mode} commission=${r.commissionPct}% gross=${r.grossPaise / 100} partner=${r.partnerPaise / 100} admin=${r.adminPaise / 100} adminCredited=${!!r.adminCredited} ruleMissing=${!!r.ruleMissing}`));

  console.log('\nHow to read this');
  console.log('   mode is not live            -> partners still get 100%. Switch to Live in Commission Settings (or remove COMMISSION_ENGINE_MODE).');
  console.log('   no active rule              -> the engine pays 100% by design. Add a rule (for example All services 50%).');
  console.log('   ruleMissing=true rows       -> a session settled while no rule matched it.');
  console.log('   no ledger rows after a call -> that call path is not patched (see the Code check above).');
  await mongoose.disconnect();
};

(async () => {
  checkFiles();
  try {
    await checkDatabase();
  } catch (error) {
    console.error('Database check failed:', error.message);
    process.exitCode = 1;
  }
})();
