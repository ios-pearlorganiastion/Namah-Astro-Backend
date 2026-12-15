const express = require('express');
const { verifyToken, isPartner } = require('../../middleware/auth');
const { rateLimit } = require('../../middleware/rateLimit');
const { uploadGalleryPhotos } = require('../../middleware/galleryUpload');
const { getGallery, addPhotos, removePhoto } = require('../../controllers/Patner/partnerGallery');

const router = express.Router();
const keyByUser = (req) => (req.user && req.user.id ? String(req.user.id) : req.ip);
const writeLimit = rateLimit({ name: 'partner-gallery-write', limit: 30, windowMs: 60 * 60 * 1000, keyFn: keyByUser });

router.use(verifyToken, isPartner);
router.get('/', getGallery);
router.post('/', writeLimit, uploadGalleryPhotos, addPhotos);
router.delete('/', writeLimit, removePhoto);

module.exports = router;
