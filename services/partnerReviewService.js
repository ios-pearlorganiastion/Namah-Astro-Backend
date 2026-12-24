const TRACKED_FIELDS = ['fullName', 'experience', 'bio', 'specialties', 'languages', 'profilePic'];

const isRereviewEnabled = () => process.env.PROFILE_REREVIEW_ENABLED !== 'false';

const sameValue = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

const stageProfileChanges = (partner, original) => {
    if (!isRereviewEnabled()) return { staged: false };
    if (!original || original.profileApprovalStatus !== 'Approved') return { staged: false };

    const data = {};
    for (const field of TRACKED_FIELDS) {
        const next = partner.get(field);
        const prev = original[field];
        if (!sameValue(next, prev)) {
            data[field] = next;
            partner.set(field, prev);
        }
    }

    if (!Object.keys(data).length) return { staged: false };

    partner.pendingChanges = { status: 'pending', data, submittedAt: new Date() };
    partner.markModified('pendingChanges');
    return { staged: true, fields: Object.keys(data) };
};

const applyPendingChanges = (partner) => {
    const pending = partner.pendingChanges;
    if (!pending || pending.status !== 'pending' || !pending.data) return [];
    const applied = [];
    for (const field of TRACKED_FIELDS) {
        if (Object.prototype.hasOwnProperty.call(pending.data, field)) {
            partner.set(field, pending.data[field]);
            applied.push(field);
        }
    }
    return applied;
};

module.exports = { TRACKED_FIELDS, stageProfileChanges, applyPendingChanges, isRereviewEnabled };
