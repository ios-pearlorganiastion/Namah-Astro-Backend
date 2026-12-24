require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');

const ROLES = ['super_admin', 'finance', 'support'];

const normalize = (value) => {
    const cleaned = String(value || '').replace(/[\s-]/g, '');
    return /^\d{10}$/.test(cleaned) ? `+91${cleaned}` : cleaned;
};

const main = async () => {
    const [mobileArg, nameArg, roleArg] = process.argv.slice(2);
    const mobile = normalize(mobileArg);
    const name = (nameArg || '').trim();
    const adminRole = roleArg || 'super_admin';

    if (!/^\+\d{10,15}$/.test(mobile) || !name || !ROLES.includes(adminRole)) {
        console.error('Usage: node scripts/create-admin.js <mobile> "<Name>" [super_admin|finance|support]');
        console.error('Example: node scripts/create-admin.js +919876543210 "Owner" super_admin');
        process.exit(1);
    }

    await mongoose.connect(process.env.MONGODB_URI);
    const existing = await User.findOne({ mobile });

    if (existing && existing.role !== 'admin') {
        console.error('This number already belongs to an app account. Use a different number.');
        await mongoose.disconnect();
        process.exit(1);
    }

    if (existing) {
        existing.name = name;
        existing.adminRole = adminRole;
        existing.isActive = true;
        await existing.save();
        console.log(`Updated admin ${mobile} as ${adminRole}.`);
    } else {
        await User.create({ mobile, name, role: 'admin', adminRole, isActive: true });
        console.log(`Created admin ${mobile} as ${adminRole}.`);
    }

    await mongoose.disconnect();
};

main().catch((error) => {
    console.error(error.message);
    process.exit(1);
});
