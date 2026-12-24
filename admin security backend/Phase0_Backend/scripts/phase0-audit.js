require('dotenv').config();
const mongoose = require('mongoose');
const Partner = require('../models/Partner/Partner');
const User = require('../models/User');
const { publicVisibleFilter } = require('../utils/partnerVisibility');

const fixRoles = process.argv.includes('--fix-roles');
const show = (rows) => rows.forEach((r) => console.log(`  - ${r.fullName || '(no name)'}  ${r.mobile}  ${JSON.stringify(r.info || {})}`));

const main = async () => {
    await mongoose.connect(process.env.MONGODB_URI);

    const admins = await User.find({ role: 'admin' }).select('name mobile isActive adminRole createdAt').lean();
    console.log(`\nAdmin accounts (${admins.length}). Review every one of these:`);
    admins.forEach((a) =>
        console.log(`  - ${a.name || '(no name)'}  ${a.mobile}  active=${a.isActive !== false}  role=${a.adminRole || 'super_admin'}  created=${a.createdAt?.toISOString?.()}`)
    );

    const badRoles = await Partner.find({ role: { $ne: 'partner' } }).select('fullName mobile role').lean();
    console.log(`\nPartners whose role is not "partner" (${badRoles.length}):`);
    show(badRoles.map((p) => ({ ...p, info: { role: p.role } })));
    if (fixRoles && badRoles.length) {
        const result = await Partner.updateMany({ role: { $ne: 'partner' } }, { $set: { role: 'partner' } });
        console.log(`  Fixed ${result.modifiedCount} partner role(s).`);
    }

    const onlineUnapproved = await Partner.find({ isOnline: true, profileApprovalStatus: { $ne: 'Approved' } })
        .select('fullName mobile profileApprovalStatus kycStatus').lean();
    console.log(`\nOnline partners who are NOT approved (${onlineUnapproved.length}):`);
    show(onlineUnapproved.map((p) => ({ ...p, info: { approval: p.profileApprovalStatus, kyc: p.kycStatus } })));

    const approvedNoKyc = await Partner.find({ profileApprovalStatus: 'Approved', kycStatus: { $ne: 'Approved' }, isActive: true })
        .select('fullName mobile kycStatus').lean();
    console.log(`\nApproved profiles without approved KYC, now hidden from lists (${approvedNoKyc.length}):`);
    show(approvedNoKyc.map((p) => ({ ...p, info: { kyc: p.kycStatus } })));

    const visible = await Partner.countDocuments(publicVisibleFilter());
    console.log(`\nPartners publicly visible under the new rule: ${visible}\n`);

    await mongoose.disconnect();
};

main().catch((error) => {
    console.error(error.message);
    process.exit(1);
});
