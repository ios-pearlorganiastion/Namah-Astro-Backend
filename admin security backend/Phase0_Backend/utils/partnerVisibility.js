const requireKyc = () => process.env.PARTNER_REQUIRE_KYC !== 'false';

const publicVisibleFilter = (extra = {}) => {
    const filter = {
        isActive: true,
        isVerified: true,
        isProfileComplete: true,
        profileApprovalStatus: 'Approved'
    };
    if (requireKyc()) filter.kycStatus = 'Approved';
    return { ...filter, ...extra };
};

const isPubliclyVisible = (partner) => {
    if (!partner) return false;
    if (partner.isActive === false) return false;
    if (partner.isVerified !== true) return false;
    if (partner.isProfileComplete !== true) return false;
    if (partner.profileApprovalStatus !== 'Approved') return false;
    if (requireKyc() && partner.kycStatus !== 'Approved') return false;
    return true;
};

const canGoOnline = (partner) =>
    !!partner && partner.isActive !== false && partner.profileApprovalStatus === 'Approved';

const PRIVATE_PARTNER_FIELDS = [
    'otp',
    'otpExpiry',
    'fcmToken',
    'firebaseUid',
    'walletBalance',
    'selfie',
    'nationalId',
    'astrologyCertificate',
    'addressProof',
    'expectedSalary',
    'approvedBy',
    'approvedAt',
    'rejectionReason',
    'approvalHistory',
    'pendingChanges',
    'ritualEarningsHistory',
    'deactivatedBy',
    'deactivatedAt',
    'reactivateAt',
    'deactivationReason',
    'deactivationReasonNote',
    'deactivationDuration'
].map((field) => `-${field}`).join(' ');

module.exports = {
    publicVisibleFilter,
    isPubliclyVisible,
    canGoOnline,
    PRIVATE_PARTNER_FIELDS
};
