const multer = require('multer');
const fs = require('fs');
const path = require('path');

const MAX_FILE_BYTES = 6 * 1024 * 1024;
const MAX_FILES_PER_REQUEST = 4;
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp']);

const uploadDir = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadDir),
    filename: (req, file, cb) => {
        const suffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
        const ext = path.extname(file.originalname || '').toLowerCase();
        cb(null, `gallery-${suffix}${ALLOWED_EXT.has(ext) ? ext : '.jpg'}`);
    }
});

const fileFilter = (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (ALLOWED_MIME.has(file.mimetype) && (ext === '' || ALLOWED_EXT.has(ext))) {
        cb(null, true);
        return;
    }
    const error = new Error('Only JPG, PNG or WEBP images are allowed');
    error.code = 'INVALID_IMAGE_TYPE';
    cb(error);
};

const uploader = multer({
    storage,
    fileFilter,
    limits: { fileSize: MAX_FILE_BYTES, files: MAX_FILES_PER_REQUEST }
});

const uploadGalleryPhotos = (req, res, next) => {
    uploader.array('photos', MAX_FILES_PER_REQUEST)(req, res, (error) => {
        if (!error) return next();

        if (error.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({ success: false, message: 'Each photo must be 6 MB or smaller' });
        }
        if (error.code === 'LIMIT_FILE_COUNT' || error.code === 'LIMIT_UNEXPECTED_FILE') {
            return res.status(400).json({ success: false, message: `You can upload up to ${MAX_FILES_PER_REQUEST} photos at a time` });
        }
        if (error.code === 'INVALID_IMAGE_TYPE') {
            return res.status(400).json({ success: false, message: error.message });
        }
        return res.status(400).json({ success: false, message: 'Could not read the uploaded photos' });
    });
};

module.exports = { uploadGalleryPhotos, MAX_FILE_BYTES, MAX_FILES_PER_REQUEST };
