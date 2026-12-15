const mongoose = require('mongoose');
const Partner = require('../../models/Partner/Partner');

const GURU_TITLE = 'Spiritual Guru';
const MAX_RESULTS = 100;

const PUBLIC_FIELDS = [
    'fullName',
    'profilePic',
    'city',
    'specialties',
    'languages',
    'experience',
    'qualification',
    'minRate',
    'bio',
    'additionalPhotos',
    'averageRating',
    'totalReviews',
    'isOnline',
    'isBusy',
    'firebaseUid',
    'allowChat',
    'allowAudioCalls',
    'allowVideoCalls'
].join(' ');

const visibleGuruFilter = () => ({
    kind: 'guru',
    isVerified: true,
    isProfileComplete: true,
    profileApprovalStatus: 'Approved',
    isActive: true
});

const toPublicGuru = (partner) => ({
    ...partner,
    title: GURU_TITLE,
    isVerified: true,
    status: partner.isBusy ? 'BUSY' : partner.isOnline ? 'ONLINE' : 'OFFLINE'
});

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const getGurus = async (req, res) => {
    try {
        const query = visibleGuruFilter();
        const { search, specialty } = req.query;

        if (typeof search === 'string' && search.trim()) {
            query.fullName = { $regex: escapeRegex(search.trim()), $options: 'i' };
        }
        if (typeof specialty === 'string' && specialty.trim()) {
            query.specialties = specialty.trim();
        }

        const gurus = await Partner.find(query)
            .select(PUBLIC_FIELDS)
            .sort({ isOnline: -1, averageRating: -1, totalReviews: -1 })
            .limit(MAX_RESULTS)
            .lean();

        return res.status(200).json({ success: true, count: gurus.length, data: gurus.map(toPublicGuru) });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

const getGuruById = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, message: 'Invalid guru id.' });
        }

        const guru = await Partner.findOne({ _id: req.params.id, ...visibleGuruFilter() })
            .select(PUBLIC_FIELDS)
            .lean();

        if (!guru) {
            return res.status(404).json({ success: false, message: 'Guru not found.' });
        }

        return res.status(200).json({ success: true, data: toPublicGuru(guru) });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

module.exports = { getGurus, getGuruById, toPublicGuru, visibleGuruFilter };
