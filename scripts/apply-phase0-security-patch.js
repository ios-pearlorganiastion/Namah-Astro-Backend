const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const revert = args.includes('--revert');
const BACKUP = '.bak-phase0';

const patches = [
  {
    file: 'middleware/auth.js',
    marker: "require('../config/security')",
    edits: [
      {
        find: "const getSecret = () => process.env.JWT_SECRET || 'SECRET_KEY_123';",
        replace: "const { getJwtSecret } = require('../config/security');\nconst User = require('../models/User');\n\nconst getSecret = () => getJwtSecret();"
      },
      {
        find: '        console.log("Token Decoded ID:", decoded.id);\n\n',
        replace: ''
      },
      {
        find: "const isAdmin = (req, res, next) => {\n    if (req.user && req.user.role === 'admin') {\n        next();\n    } else {\n        res.status(403).json({ message: 'Access denied. Admin role required.' });\n    }\n};",
        replace: "const isAdmin = async (req, res, next) => {\n    if (!req.user || req.user.role !== 'admin') {\n        return res.status(403).json({ message: 'Access denied. Admin role required.' });\n    }\n    try {\n        const adminUser = await User.findById(req.user.id).select('role isActive adminRole').lean();\n        if (!adminUser || adminUser.role !== 'admin' || adminUser.isActive === false) {\n            return res.status(403).json({ message: 'Access denied. Admin account is not active.' });\n        }\n        req.admin = { id: String(adminUser._id), adminRole: adminUser.adminRole || 'super_admin' };\n        return next();\n    } catch (error) {\n        if (error.name === 'CastError') {\n            return res.status(403).json({ message: 'Access denied. Admin account is not active.' });\n        }\n        return res.status(500).json({ message: 'Could not verify admin access.' });\n    }\n};\n\nconst requireAdminRole = (...allowed) => (req, res, next) => {\n    const current = req.admin && req.admin.adminRole;\n    if (current === 'super_admin' || allowed.includes(current)) return next();\n    return res.status(403).json({ message: 'Access denied. Your admin role does not allow this action.' });\n};"
      },
      {
        find: '    isAdmin,\n    isPartner,',
        replace: '    isAdmin,\n    requireAdminRole,\n    isPartner,'
      }
    ]
  },
  {
    file: 'server.js',
    marker: 'assertSecurityConfig',
    edits: [
      {
        find: 'require("dotenv").config();\n',
        replace: 'require("dotenv").config();\nrequire("./config/security").assertSecurityConfig();\n'
      }
    ]
  },
  {
    file: 'app.js',
    marker: 'adminTeamRoutes',
    edits: [
      {
        find: 'app.use("/api/admin/gurus", require("./routes/AdminRoutes/adminGuruRoutes"));',
        replace: 'app.use("/api/admin/gurus", require("./routes/AdminRoutes/adminGuruRoutes"));\napp.use("/api/admin/team", require("./routes/AdminRoutes/adminTeamRoutes"));\napp.use("/api/admin/partner-review", require("./routes/AdminRoutes/partnerReviewRoutes"));'
      }
    ]
  },
  {
    file: 'models/User.js',
    marker: 'adminRole',
    edits: [
      {
        find: "    role: { type: String, enum: ['user', 'partner', 'admin'], default: 'user' },",
        replace: "    role: { type: String, enum: ['user', 'partner', 'admin'], default: 'user' },\n    adminRole: { type: String, enum: ['super_admin', 'finance', 'support', null], default: null },"
      }
    ]
  },
  {
    file: 'models/Partner/Partner.js',
    marker: 'approvalHistory',
    edits: [
      {
        find: '    ritualEarningsHistory: [',
        replace: '    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },\n    approvedAt: { type: Date, default: null },\n    rejectionReason: { type: String, default: null },\n    approvalHistory: [\n      {\n        _id: false,\n        status: String,\n        by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },\n        at: { type: Date, default: Date.now },\n        note: String,\n      },\n    ],\n    pendingChanges: { type: mongoose.Schema.Types.Mixed, default: null },\n    ritualEarningsHistory: ['
      }
    ]
  },
  {
    file: 'controllers/admin/adminAuth.js',
    marker: 'getRefreshSecret',
    edits: [
      {
        find: 'const sendPushNotification = require("../../utils/notificationService");\n',
        replace: 'const sendPushNotification = require("../../utils/notificationService");\nconst { getJwtSecret, getRefreshSecret, getAdminTokenTtl, isDevLoginEnabled } = require("../../config/security");\nconst { logAdminAction } = require("../../services/auditService");\n'
      },
      {
        find: '    } else if (bodyMobile) {',
        replace: '    } else if (bodyMobile && isDevLoginEnabled()) {'
      },
      {
        find: '    if (!adminUser) {\n      const adminCount = await User.countDocuments({ role: "admin" });\n      if (adminCount >= 10) {\n        return res.status(400).json({\n          success: false,\n          message: "Admin registration limit reached. Max 10 admins allowed.",\n        });\n      }\n\n      const newAdminData = {\n        mobile,\n        role: "admin",\n        isActive: true,\n      };\n      if (firebaseUid) newAdminData.firebaseUid = firebaseUid;\n\n      adminUser = await User.create(newAdminData);\n    } else {',
        replace: '    if (!adminUser) {\n      return res.status(403).json({\n        success: false,\n        message: "This number is not registered as an admin. Ask a Super Admin to add you.",\n      });\n    } else {'
      },
      {
        find: '    // Access Token (1 Day)\n    const token = jwt.sign(\n      {\n        id: adminUser._id,\n        role: adminUser.role,\n      },\n      process.env.JWT_SECRET || "secretkey",\n      {\n        expiresIn: "1d",\n      }\n    );',
        replace: '    const token = jwt.sign(\n      {\n        id: adminUser._id,\n        role: adminUser.role,\n      },\n      getJwtSecret(),\n      {\n        expiresIn: getAdminTokenTtl(),\n      }\n    );'
      },
      {
        find: '      process.env.JWT_REFRESH_SECRET || "refreshsecretkey",\n      {\n        expiresIn: "7d",',
        replace: '      getRefreshSecret(),\n      {\n        expiresIn: "7d",'
      },
      {
        find: '    adminUser.refreshToken = refreshToken;\n    await adminUser.save();\n',
        replace: '    adminUser.refreshToken = refreshToken;\n    await adminUser.save();\n\n    await logAdminAction(\n      { user: { id: adminUser._id }, ip: req.ip },\n      { action: "admin_login", targetModel: "User", targetId: adminUser._id }\n    );\n'
      },
      {
        find: '        role: adminUser.role,\n        isProfileComplete: !!adminUser.name,',
        replace: '        role: adminUser.role,\n        adminRole: adminUser.adminRole || "super_admin",\n        isProfileComplete: !!adminUser.name,'
      },
      {
        find: '        process.env.JWT_REFRESH_SECRET || "refreshsecretkey"\n      );',
        replace: '        getRefreshSecret()\n      );'
      },
      {
        find: '    const newAccessToken = jwt.sign(\n      {\n        id: adminUser._id,\n        role: adminUser.role,\n      },\n      process.env.JWT_SECRET || "secretkey",\n      {\n        expiresIn: "1d",\n      }\n    );',
        replace: '    const newAccessToken = jwt.sign(\n      {\n        id: adminUser._id,\n        role: adminUser.role,\n      },\n      getJwtSecret(),\n      {\n        expiresIn: getAdminTokenTtl(),\n      }\n    );'
      },
      {
        find: '    partner.profileApprovalStatus = status;\n    await partner.save();\n',
        replace: '    const reviewNote = String((req.body && req.body.reason) || "").trim().slice(0, 300) || null;\n    partner.profileApprovalStatus = status;\n    partner.approvedBy = status === "Approved" ? req.user.id : null;\n    partner.approvedAt = status === "Approved" ? new Date() : null;\n    partner.rejectionReason = status === "Rejected" ? reviewNote : null;\n    partner.approvalHistory.push({ status, by: req.user.id, at: new Date(), note: reviewNote });\n    await partner.save();\n\n    await logAdminAction(req, {\n      action: "partner_approval",\n      targetModel: "Partner",\n      targetId: partner._id,\n      meta: { status, note: reviewNote },\n    });\n'
      },
      {
        find: '    await partner.save();\n\n    return res.status(200).json({\n      success: true,\n      message: `Partner has been ${nextStatus ? "Activated" : "Deactivated"} successfully`,',
        replace: '    await partner.save();\n\n    await logAdminAction(req, {\n      action: "partner_status_toggle",\n      targetModel: "Partner",\n      targetId: partner._id,\n      meta: { isActive: partner.isActive, reason: reason || null },\n    });\n\n    return res.status(200).json({\n      success: true,\n      message: `Partner has been ${nextStatus ? "Activated" : "Deactivated"} successfully`,'
      },
      {
        find: '      partner.kycStatus = "Pending";\n    }\n\n    await partner.save();\n',
        replace: '      partner.kycStatus = "Pending";\n    }\n\n    await partner.save();\n\n    await logAdminAction(req, {\n      action: "partner_document_review",\n      targetModel: "Partner",\n      targetId: partner._id,\n      meta: { document, status, kycStatus: partner.kycStatus },\n    });\n'
      }
    ]
  },
  {
    file: 'routes/AdminRoutes/adminAuth.js',
    marker: 'loginLimiter',
    edits: [
      {
        find: 'router.post("/verify-otp", verifyOtp);\n\nrouter.post("/refresh-token", refreshAccessToken);',
        replace: 'const { rateLimit } = require("../../middleware/rateLimit");\nconst loginLimiter = rateLimit({ name: "admin-login", limit: 10, windowMs: 60 * 1000 });\nconst refreshLimiter = rateLimit({ name: "admin-refresh", limit: 30, windowMs: 60 * 1000 });\n\nrouter.post("/verify-otp", loginLimiter, verifyOtp);\n\nrouter.post("/refresh-token", refreshLimiter, refreshAccessToken);'
      }
    ]
  },
  {
    file: 'controllers/Patner/partnerAuth.js',
    marker: 'partnerVisibility',
    edits: [
      {
        find: '} = require("../../utils/deactivationReasons");\n',
        replace: '} = require("../../utils/deactivationReasons");\nconst { getJwtSecret, isDevLoginEnabled } = require("../../config/security");\nconst { publicVisibleFilter, PRIVATE_PARTNER_FIELDS } = require("../../utils/partnerVisibility");\nconst { stageProfileChanges } = require("../../services/partnerReviewService");\n'
      },
      {
        find: '    } else if (bodyMobile) {',
        replace: '    } else if (bodyMobile && isDevLoginEnabled()) {'
      },
      {
        find: '    const assignedRole = role || (partner ? partner.role : "partner");',
        replace: '    const assignedRole = partner ? partner.role : "partner";'
      },
      {
        find: '      if (role) {\n        partner.role = role;\n      }\n',
        replace: ''
      },
      {
        find: '      { id: partner._id, role: partner.role },\n      process.env.JWT_SECRET || "SECRET_KEY_123",',
        replace: '      { id: partner._id, role: "partner" },\n      getJwtSecret(),'
      },
      {
        find: '    let query = {\n      kind: { $ne: "guru" },\n      isActive: true,\n      profileApprovalStatus: "Approved",\n      isVerified: true,\n      isProfileComplete: true,\n    };',
        replace: '    let query = publicVisibleFilter({ kind: { $ne: "guru" } });'
      },
      {
        find: '    const astrologer = await Partner.findById(id);\n    if (!astrologer) {',
        replace: '    const astrologer = await Partner.findOne({ _id: id, ...publicVisibleFilter() }).select(PRIVATE_PARTNER_FIELDS);\n    if (!astrologer) {'
      },
      {
        find: '    await partner.save();\n\n    return res.status(200).json({\n      success: true,\n      message: "Profile updated successfully",\n      data: partner,\n    });',
        replace: '    const original = await Partner.findById(partnerId)\n      .select("fullName experience bio specialties languages profilePic profileApprovalStatus")\n      .lean();\n    const staged = stageProfileChanges(partner, original);\n\n    await partner.save();\n\n    return res.status(200).json({\n      success: true,\n      message: staged.staged\n        ? "Changes sent for admin approval. They will go live once approved."\n        : "Profile updated successfully",\n      pendingReview: staged.staged,\n      data: partner,\n    });'
      }
    ]
  },
  {
    file: 'controllers/Patner/partnerDuty.js',
    marker: 'canGoOnline',
    edits: [
      {
        find: 'const Partner = require("../../models/Partner/Partner");\n',
        replace: 'const Partner = require("../../models/Partner/Partner");\nconst { canGoOnline } = require("../../utils/partnerVisibility");\n'
      },
      {
        find: 'const dutyOn = async (req, res) => {\n  try {\n    const partner = await Partner.findByIdAndUpdate(',
        replace: 'const dutyOn = async (req, res) => {\n  try {\n    const current = await Partner.findById(req.user.id).select("isActive profileApprovalStatus");\n    if (current && !canGoOnline(current)) {\n      return res.status(403).json({\n        success: false,\n        code: "PARTNER_NOT_APPROVED",\n        message: "Your profile is not approved yet. You can go on duty after admin approval.",\n      });\n    }\n\n    const partner = await Partner.findByIdAndUpdate('
      }
    ]
  },
  {
    file: 'controllers/User/userAuth.js',
    marker: 'isDevLoginEnabled',
    edits: [
      {
        find: 'const verifyOTP = async (req, res) => {',
        replace: "const { isDevLoginEnabled } = require('../../config/security');\n\nconst verifyOTP = async (req, res) => {"
      },
      {
        find: '        } else if (bodyMobile) {',
        replace: '        } else if (bodyMobile && isDevLoginEnabled()) {'
      }
    ]
  },
  {
    file: 'controllers/Pandit/panditAuthController.js',
    marker: 'isDevLoginEnabled',
    edits: [
      {
        find: 'const verifyOtp = async (req, res) => {',
        replace: "const { isDevLoginEnabled } = require('../../config/security');\n\nconst verifyOtp = async (req, res) => {"
      },
      {
        find: '        } else if (bodyMobile) {',
        replace: '        } else if (bodyMobile && isDevLoginEnabled()) {'
      }
    ]
  },
  {
    file: 'controllers/sessionController/sessionController.js',
    marker: 'isPubliclyVisible',
    edits: [
      {
        find: 'const Partner = require("../../models/Partner/Partner");\n',
        replace: 'const Partner = require("../../models/Partner/Partner");\nconst { isPubliclyVisible } = require("../../utils/partnerVisibility");\n'
      },
      {
        find: '    if (!partner || !partner.isOnline) {\n      return res\n        .status(400)\n        .json({ success: false, message: "Astrologer is currently offline" });\n    }\n',
        replace: '    if (!partner || !partner.isOnline) {\n      return res\n        .status(400)\n        .json({ success: false, message: "Astrologer is currently offline" });\n    }\n\n    if (!isPubliclyVisible(partner)) {\n      return res\n        .status(400)\n        .json({ success: false, message: "Astrologer is currently unavailable" });\n    }\n'
      }
    ]
  },
  {
    file: 'controllers/bookingController/bookingController.js',
    marker: 'isPubliclyVisible',
    edits: [
      {
        find: "const Partner = require('../../models/Partner/Partner');\n",
        replace: "const Partner = require('../../models/Partner/Partner');\nconst { isPubliclyVisible } = require('../../utils/partnerVisibility');\n"
      },
      {
        find: "        const partner = await Partner.findById(partnerId);\n        if (!partner) {\n            return res.status(404).json({\n                success: false,\n                message: 'Partner not found'\n            });\n        }\n\n        const user = await User.findById(rawUserId);",
        replace: "        const partner = await Partner.findById(partnerId);\n        if (!partner) {\n            return res.status(404).json({\n                success: false,\n                message: 'Partner not found'\n            });\n        }\n\n        if (!isPubliclyVisible(partner)) {\n            return res.status(400).json({\n                success: false,\n                message: 'Astrologer is currently unavailable'\n            });\n        }\n\n        const user = await User.findById(rawUserId);"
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

const run = () => {
  const results = [];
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
        results.push(`reverted   ${patch.file}`);
      } else {
        results.push(`no backup  ${patch.file}`);
      }
      continue;
    }

    if (!fs.existsSync(target)) {
      results.push(`MISSING    ${patch.file}`);
      failed = true;
      continue;
    }

    const original = fs.readFileSync(target, 'utf8');
    if (original.includes(patch.marker)) {
      results.push(`already    ${patch.file}`);
      continue;
    }

    const eol = original.includes('\r\n') ? '\r\n' : '\n';
    let updated = original;
    let ok = true;

    patch.edits.forEach((edit, i) => {
      const find = toEol(edit.find, eol);
      const found = countOccurrences(updated, find);
      if (found !== 1) {
        results.push(`FAILED     ${patch.file} (edit ${i + 1}: expected 1 match, found ${found})`);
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
    results.push(`${dryRun ? 'would patch' : 'patched    '} ${patch.file}`);
  }

  results.forEach((line) => console.log(line));
  if (failed) {
    console.error('\nSome files could not be patched. Nothing was changed for those files.');
    process.exit(1);
  }
};

run();
