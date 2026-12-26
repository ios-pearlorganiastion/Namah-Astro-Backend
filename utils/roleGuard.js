const PARTNER_KINDS = ['astrologer', 'guru'];

const KIND_LABELS = {
  astrologer: 'Astrologer',
  guru: 'Guru',
  pandit: 'Pandit Ji'
};

const normalizeKind = (value) => {
  const kind = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return PARTNER_KINDS.includes(kind) ? kind : null;
};

const sendRoleMismatch = (res, actualKind) =>
  res.status(403).json({
    success: false,
    code: 'ROLE_MISMATCH',
    actualKind,
    message: `This number is registered as a ${KIND_LABELS[actualKind] || 'different'} account. Please select ${KIND_LABELS[actualKind] || 'the correct role'} to sign in.`
  });

const findCompletedPandit = (Pandit, mobile) =>
  Pandit.findOne({ mobile, isProfileComplete: true }).select('_id').lean();

const findCompletedPartner = (Partner, mobile) =>
  Partner.findOne({ mobile, isProfileComplete: true }).select('kind').lean();

module.exports = {
  PARTNER_KINDS,
  normalizeKind,
  sendRoleMismatch,
  findCompletedPandit,
  findCompletedPartner
};
