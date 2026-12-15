const fs = require('fs');
const Partner = require('../../models/Partner/Partner');
const cloudinary = require('../../config/cloudinary');

const MAX_PHOTOS = 8;
const FOLDER = 'partners/gallery';

const removeTempFiles = (files) => {
    for (const file of files || []) {
        try {
            if (file && file.path && fs.existsSync(file.path)) fs.unlinkSync(file.path);
        } catch (error) {
            // best effort
        }
    }
};

const publicIdFromUrl = (url) => {
    try {
        const parsed = new URL(url);
        if (parsed.hostname !== 'res.cloudinary.com') return null;
        const match = parsed.pathname.match(/\/upload\/(?:v\d+\/)?(.+)\.[a-zA-Z0-9]+$/);
        if (!match || !match[1].startsWith('partners/')) return null;
        return match[1];
    } catch (error) {
        return null;
    }
};

const destroyQuietly = async (url) => {
    const publicId = publicIdFromUrl(url);
    if (!publicId) return;
    try {
        await cloudinary.uploader.destroy(publicId);
    } catch (error) {
        console.error('Gallery cleanup failed:', error.message);
    }
};

const uploadOne = async (file) => {
    const result = await cloudinary.uploader.upload(file.path, {
        folder: FOLDER,
        resource_type: 'image',
        transformation: [{ width: 1600, height: 1600, crop: 'limit', quality: 'auto', fetch_format: 'auto' }]
    });
    return result.secure_url;
};

exports.getGallery = async (req, res) => {
    try {
        const partner = await Partner.findById(req.user.id).select('additionalPhotos').lean();
        if (!partner) {
            return res.status(404).json({ success: false, message: 'Partner not found' });
        }
        res.status(200).json({
            success: true,
            max: MAX_PHOTOS,
            data: partner.additionalPhotos || []
        });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Could not load gallery' });
    }
};

exports.addPhotos = async (req, res) => {
    const files = Array.isArray(req.files) ? req.files : [];
    const uploaded = [];

    try {
        if (files.length === 0) {
            return res.status(400).json({ success: false, message: 'Select at least one photo' });
        }

        const partner = await Partner.findById(req.user.id).select('additionalPhotos').lean();
        if (!partner) {
            return res.status(404).json({ success: false, message: 'Partner not found' });
        }

        const current = (partner.additionalPhotos || []).length;
        if (current + files.length > MAX_PHOTOS) {
            return res.status(409).json({
                success: false,
                code: 'GALLERY_FULL',
                message: `Your gallery can hold ${MAX_PHOTOS} photos. You can add ${Math.max(0, MAX_PHOTOS - current)} more.`
            });
        }

        const results = await Promise.allSettled(files.map(uploadOne));
        for (const result of results) {
            if (result.status === 'fulfilled') uploaded.push(result.value);
        }
        if (uploaded.length !== files.length) {
            await Promise.all(uploaded.map(destroyQuietly));
            return res.status(502).json({ success: false, message: 'Photo upload failed. Please try again.' });
        }

        const updated = await Partner.findOneAndUpdate(
            {
                _id: req.user.id,
                $expr: { $lte: [{ $size: { $ifNull: ['$additionalPhotos', []] } }, MAX_PHOTOS - uploaded.length] }
            },
            { $push: { additionalPhotos: { $each: uploaded } } },
            { new: true }
        ).select('additionalPhotos').lean();

        if (!updated) {
            await Promise.all(uploaded.map(destroyQuietly));
            return res.status(409).json({ success: false, code: 'GALLERY_FULL', message: 'Your gallery is full' });
        }

        res.status(201).json({ success: true, max: MAX_PHOTOS, data: updated.additionalPhotos });
    } catch (error) {
        await Promise.all(uploaded.map(destroyQuietly));
        res.status(500).json({ success: false, message: 'Could not add photos' });
    } finally {
        removeTempFiles(files);
    }
};

exports.removePhoto = async (req, res) => {
    try {
        const url = req.body && req.body.url;
        if (typeof url !== 'string' || url.length === 0 || url.length > 1000) {
            return res.status(400).json({ success: false, message: 'Photo url is required' });
        }

        const updated = await Partner.findOneAndUpdate(
            { _id: req.user.id, additionalPhotos: url },
            { $pull: { additionalPhotos: url } },
            { new: true }
        ).select('additionalPhotos').lean();

        if (!updated) {
            return res.status(404).json({ success: false, message: 'Photo not found in your gallery' });
        }

        destroyQuietly(url);
        res.status(200).json({ success: true, max: MAX_PHOTOS, data: updated.additionalPhotos });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Could not remove photo' });
    }
};

exports.MAX_PHOTOS = MAX_PHOTOS;
exports.publicIdFromUrl = publicIdFromUrl;
